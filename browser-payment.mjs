import { x402Client } from '@x402/core/client';
import { decodePaymentRequiredHeader, decodePaymentResponseHeader, encodePaymentSignatureHeader } from '@x402/core/http';
import { ExactEvmScheme } from '@x402/evm/exact/client';
import { createWalletClient, custom } from 'viem';

const network = 'eip155:8453';
const token = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';
const addressPattern = /^0x[0-9a-f]{40}$/i;

export function verifyBrowserQuote(response, offer) {
  if (response.status !== 402) throw new Error('The service could not return an unpaid quote.');
  const header = response.headers.get('Payment-Required');
  const quote = header ? decodePaymentRequiredHeader(header) : undefined;
  if (quote?.x402Version !== 2 || quote.resource?.url !== offer.endpoint ||
      !Array.isArray(quote.accepts) || quote.accepts.length !== 1) {
    throw new Error('The quote does not match this comparison.');
  }
  const [terms] = quote.accepts;
  if (terms?.scheme !== 'exact' || terms.network !== network || terms.asset?.toLowerCase() !== token ||
      terms.payTo?.toLowerCase() !== offer.recipient.toLowerCase() || terms.amount !== offer.amount ||
      terms.extra?.name !== 'USD Coin' || terms.extra.version !== '2' ||
      ![undefined, 'eip3009'].includes(terms.extra.assetTransferMethod) ||
      !Number.isInteger(terms.maxTimeoutSeconds) || terms.maxTimeoutSeconds < 1 || terms.maxTimeoutSeconds > 300) {
    throw new Error('The quote terms changed. No payment was requested.');
  }
  const bazaar = quote.extensions?.bazaar;
  return {
    x402Version: 2,
    resource: { url: offer.endpoint },
    accepts: [terms],
    ...(bazaar?.info && bazaar?.schema ? { extensions: { bazaar } } : {}),
  };
}

export async function signBrowserPayment(quote, provider, spendCap) {
  if (typeof provider?.request !== 'function') throw new Error('Open this page in a browser with an Ethereum wallet extension.');
  const addresses = await provider.request({ method: 'eth_requestAccounts' });
  const [address] = Array.isArray(addresses) ? addresses : [];
  if (!addressPattern.test(address ?? '')) throw new Error('The wallet did not share a valid account.');
  if (await provider.request({ method: 'eth_chainId' }) !== '0x2105') {
    throw new Error('Switch the wallet to Base mainnet, then try again.');
  }
  const client = createWalletClient({ account: address, transport: custom(provider, { retryCount: 0 }) });
  const scheme = new ExactEvmScheme({ address, signTypedData: args => client.signTypedData(args) });
  const payment = new x402Client().register(network, scheme);
  if (spendCap !== undefined) payment.setSpendControls({maxAmountPerPayment:spendCap});
  const payload = await payment.createPaymentPayload(quote);
  const expires = Number(payload.payload.authorization?.validBefore);
  if (!Number.isSafeInteger(expires) || expires <= Math.floor(Date.now() / 1000)) {
    throw new Error('The authorization expired before it could be sent. Request a fresh quote.');
  }
  return encodePaymentSignatureHeader(payload);
}

export function settlementReceipt(response) {
  if (!response.ok) throw new Error('The service did not confirm settlement.');
  const header = response.headers.get('Payment-Response');
  const receipt = header ? decodePaymentResponseHeader(header) : undefined;
  if (receipt?.success !== true || receipt.network !== network || !/^0x[0-9a-f]{64}$/i.test(receipt.transaction ?? '')) {
    throw new Error('The service did not return a valid settlement receipt.');
  }
  return receipt;
}
