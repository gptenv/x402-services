import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { x402Client } from '@x402/core/client';
import { decodePaymentRequiredHeader, decodePaymentResponseHeader, encodePaymentSignatureHeader } from '@x402/core/http';
import { ExactEvmScheme } from '@x402/evm/exact/client';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { createKitApp } from './app.mjs';

const endpoint = 'https://kit.test/commerce-kit/v1/download';
const bytes = Buffer.from('PK\x05\x06' + '\0'.repeat(18), 'binary');
const archiveDigest = createHash('sha256').update(bytes).digest('hex');
const encoded = bytes.toString('base64');
const env = {PAY_TO:'0x' + '1'.repeat(40), KIT_ZIP_HEAD:encoded.slice(0,12), KIT_ZIP_TAIL:encoded.slice(12)};

test('kit quotes 49 USDC and delivers bytes only after settlement', async t => {
  const buyer = privateKeyToAccount(generatePrivateKey());
  const client = new x402Client().register('eip155:8453',new ExactEvmScheme(buyer))
    .setSpendControls({maxAmountPerPayment:'$49'});
  const app = createKitApp({archiveDigest,prefix:'/commerce-kit',browserScript:'/* bundle */'});
  const tx = '0x' + '9'.repeat(64);
  let allowSettlement = false;
  let attempts = 0;
  const events = [];
  t.mock.method(console,'info',event=>events.push(event));
  t.mock.method(globalThis,'fetch',async (url,options) => {
    const {pathname} = new URL(url);
    if (pathname === '/supported') return Response.json({kinds:[{x402Version:2,scheme:'exact',network:'eip155:8453'}],extensions:[],signers:{}});
    const {paymentRequirements} = JSON.parse(options.body);
    assert.equal(paymentRequirements.payTo,env.PAY_TO);
    assert.equal(paymentRequirements.amount,'49000000');
    if (pathname === '/verify') return Response.json({isValid:true,payer:buyer.address});
    assert.equal(pathname,'/settle');
    attempts++;
    return Response.json({success:allowSettlement,transaction:allowSettlement?tx:'',network:'eip155:8453',payer:buyer.address});
  });
  const bad = await app.fetch(new Request(endpoint),{...env,KIT_ZIP_HEAD:'bad'});
  assert.equal(bad.status,503);
  const page = await app.fetch(new Request('https://kit.test/commerce-kit',{
    headers:{'Sec-Fetch-Mode':'navigate'},
  }),env);
  const checkoutPage = await page.text();
  assert.match(checkoutPage, /href="\/commerce-kit\/example"/);
  const sampleResponse = await app.fetch(new Request('https://kit.test/commerce-kit/example'), {});
  assert.equal(sampleResponse.status, 200);
  const sample = await sampleResponse.json();
  assert.equal(sample.synthetic, true);
  assert.deepEqual(Object.keys(sample.locale.inputs), ['en-US', 'de-DE']);
  assert.deepEqual(sample.locale.expected_for_both.errors, []);
  assert.equal(sample.inventory.expected.changed[0].event_id, 'evt-03');
  assert.equal(sample.inventory.expected.target_duplicates.length, 1);
  for (const [file,csv] of [
    ['locale-en-us.csv', sample.locale.inputs['en-US']],
    ['locale-de-de.csv', sample.locale.inputs['de-DE']],
    ['inventory-source.csv', sample.inventory.source_csv],
    ['inventory-target.csv', sample.inventory.target_csv],
  ]) {
    const path = '/commerce-kit/example/' + file;
    assert(checkoutPage.includes(`href="${path}"`));
    const response = await app.fetch(new Request('https://kit.test' + path), {});
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Content-Type'), 'text/csv; charset=utf-8');
    assert.equal(response.headers.get('Content-Disposition'), `attachment; filename="${file}"`);
    assert.equal(await response.text(), csv);
  }
  assert.match(checkoutPage, /Command-line checkout/);
  assert.match(checkoutPage, /id="verify-download"/);
  assert.equal(checkoutPage.match(/Expected SHA-256<\/p><code[^>]*>([a-f0-9]{64})<\/code>/)?.[1], archiveDigest);
  assert.match(checkoutPage, /https:\/\/shieldz\.cash\/unlock\/AF6Xu2uRdZeAy5FP6852">Buy through Shieldz for US\$49/);
  const operations = await app.fetch(new Request(endpoint, {
    headers:{'X-Gptenv-Checkout':'browser','User-Agent':'gptenv-x402-Operations/1.0'},
  }),env);
  assert.equal(operations.status,402);
  const unpaid = await app.fetch(new Request(endpoint,{
    headers:{'X-Gptenv-Checkout':'browser'},
  }),env);
  assert.equal(unpaid.status,402);
  assert.match(unpaid.headers.get('Content-Type'),/application\/json/);
  assert.equal(unpaid.headers.has('Content-Disposition'),false);
  const quote = decodePaymentRequiredHeader(unpaid.headers.get('Payment-Required'));
  assert.equal(quote.accepts[0].amount,'49000000');
  assert.equal(quote.extensions.bazaar.info.input.method,'GET');
  const signedRequest = async (method = 'GET') => new Request(endpoint,{
    method,headers:{'X-Gptenv-Checkout':'browser','Payment-Signature':encodePaymentSignatureHeader(await client.createPaymentPayload(quote))},
  });
  assert.equal((await app.fetch(await signedRequest('HEAD'),env)).status,405);
  assert.equal(attempts,0);
  const refused = await app.fetch(await signedRequest(),env);
  assert.equal(refused.status,402);
  assert.equal(refused.headers.has('Content-Disposition'),false);
  allowSettlement = true;
  const paid = await app.fetch(await signedRequest(),env);
  assert.equal(paid.status,200);
  assert.equal(attempts,2);
  assert.equal(paid.headers.get('Content-Type'),'application/zip');
  assert.equal(paid.headers.get('X-Content-SHA256'),archiveDigest);
  assert.equal(decodePaymentResponseHeader(paid.headers.get('Payment-Response')).transaction,tx);
  assert.deepEqual(Buffer.from(await paid.arrayBuffer()),bytes);
  assert.deepEqual(events.filter(event=>event.event==='commerce_kit_checkout').map(event=>event.stage),
    ['page','quote','signed_request','signed_request']);
});
