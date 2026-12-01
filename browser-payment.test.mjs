import assert from 'node:assert/strict';
import test from 'node:test';
import { decodePaymentSignatureHeader, encodePaymentRequiredHeader, encodePaymentResponseHeader } from '@x402/core/http';
import { declareDiscoveryExtension } from '@x402/extensions/bazaar';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { settlementReceipt, signBrowserPayment, verifyBrowserQuote } from './browser-payment.mjs';

const merchant = '0x' + '1'.repeat(40);
const endpoint = 'https://unit.test/v1/reconcile';
const offer = { endpoint, recipient: merchant, amount: '20000' };
const terms = {
  scheme: 'exact', network: 'eip155:8453', amount: offer.amount, payTo: merchant, maxTimeoutSeconds: 60,
  asset: '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913', extra: { name: 'USD Coin', version: '2' },
};
const bazaar = declareDiscoveryExtension({
  bodyType: 'json',
  inputSchema: { type: 'object', properties: { isBalanced: { type: 'boolean' } } },
  input: { isBalanced: true },
}).bazaar;

function unpaid(overrides = {}, extensions) {
  const quote = { x402Version: 2, resource: { url: endpoint }, accepts: [{ ...terms, ...overrides }], extensions };
  return new Response(null, { status: 402, headers: { 'Payment-Required': encodePaymentRequiredHeader(quote) } });
}

test('the browser verifies the quoted charge before interacting with a wallet', () => {
  assert.deepEqual(verifyBrowserQuote(unpaid(), offer).accepts, [terms]);
  for (const changed of [
    { amount: '21000' }, { payTo: '0x' + '2'.repeat(40) }, { network: 'eip155:1' },
    { extra: { ...terms.extra, assetTransferMethod: 'permit2' } }, { maxTimeoutSeconds: 3600 },
  ]) assert.throws(() => verifyBrowserQuote(unpaid(changed), offer), /quote terms changed/);
});

test('a browser wallet signs a single exact USDC authorization without broadcasting', async () => {
  const account = privateKeyToAccount(generatePrivateKey());
  const methods = [];
  const provider = { async request({ method, params }) {
    methods.push(method);
    if (method === 'eth_requestAccounts') return [account.address];
    if (method === 'eth_chainId') return '0x2105';
    assert.equal(method, 'eth_signTypedData_v4');
    assert.equal(params[0].toLowerCase(), account.address.toLowerCase());
    const data = JSON.parse(params[1]);
    assert.equal(data.domain.chainId, 8453);
    assert.equal(data.domain.verifyingContract.toLowerCase(), terms.asset);
    assert.equal(data.message.to, merchant);
    assert.equal(data.message.value, '20000');
    return account.signTypedData(data);
  }};
  const quote = verifyBrowserQuote(unpaid({}, { bazaar, ignoredExtension: { info: true } }), offer);
  const signed = decodePaymentSignatureHeader(await signBrowserPayment(quote, provider));
  assert.deepEqual(methods, ['eth_requestAccounts', 'eth_chainId', 'eth_signTypedData_v4']);
  assert.equal(signed.payload.authorization.value, terms.amount);
  assert.equal(signed.resource.url, endpoint);
  assert.deepEqual(signed.extensions, { bazaar });
  assert.match(signed.payload.signature, /^0x[0-9a-f]{130}$/i);

  let walletCalls = 0;
  await assert.rejects(signBrowserPayment(quote, { request({ method }) {
    walletCalls++;
    return method === 'eth_requestAccounts' ? [account.address] : '0x1';
  }}), /Switch the wallet to Base/);
  assert.equal(walletCalls, 2);
});

test('only a successful Base transaction is shown as settled', () => {
  const success = { success: true, network: terms.network, transaction: '0x' + 'f'.repeat(64) };
  const response = receipt => new Response('{}', {
    headers: { 'Payment-Response': encodePaymentResponseHeader(receipt) },
  });
  assert.deepEqual(settlementReceipt(response(success)), success);
  assert.throws(() => settlementReceipt(response({ ...success, success: false })), /valid settlement receipt/);
  assert.throws(() => settlementReceipt(new Response(null, { status: 402 })), /did not confirm/);
});
