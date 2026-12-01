import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { access, link, lstat, mkdtemp, rmdir, unlink, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { x402Client } from '@x402/core/client';
import { encodePaymentSignatureHeader } from '@x402/core/http';
import { ExactEvmScheme } from '@x402/evm/exact/client';
import { privateKeyToAccount } from 'viem/accounts';
import { kitOffer } from './app.mjs';
import { settlementReceipt, verifyBrowserQuote } from '../browser-payment.mjs';

const endpoint = 'https://gptenv-x402-catalog.defcronyke.workers.dev/commerce-kit/v1/download';
const recipient = '0x8cdcbcac0453b1e94aff0ddb552d409fea6b7f9f';

export async function buyKit(args, { request = fetch, key = process.env.X402_BUYER_KEY } = {}) {
  const [mode, file, ...extra] = args;
  if (extra.length || !((mode === '--quote' && !file) || (mode === '--pay' && file))) {
    throw new Error('Usage: node commerce-kit/buy.mjs --quote | --pay OUTPUT.zip');
  }
  const get = (headers = {}) => request(endpoint, {
    headers, redirect: 'error', signal: AbortSignal.timeout(20000),
  });
  const quote = verifyBrowserQuote(await get(), { endpoint, recipient, amount: kitOffer.amount });
  if (mode === '--quote') return { endpoint, ...quote.accepts[0], sha256: kitOffer.digest };

  if (!/^0x[0-9a-f]{64}$/i.test(key ?? '')) throw new Error('Set X402_BUYER_KEY locally for --pay.');
  const destination = resolve(file);
  await access(dirname(destination), constants.W_OK);
  const exists = await lstat(destination).catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  });
  if (exists) throw new Error('The output path already exists. Choose a new ZIP filename.');

  const payment = new x402Client().register(kitOffer.network, new ExactEvmScheme(privateKeyToAccount(key)));
  payment.setSpendControls({ maxAmountPerPayment: '$49' });
  const payload = await payment.createPaymentPayload(quote);
  let receipt;
  try {
    const response = await get({ 'Payment-Signature': encodePaymentSignatureHeader(payload) });
    receipt = settlementReceipt(response);
    if (response.headers.get('Content-Type') !== 'application/zip' ||
        response.headers.get('X-Content-SHA256') !== kitOffer.digest) {
      throw new Error('Unexpected ZIP response headers.');
    }
    const bytes = Buffer.from(await response.arrayBuffer());
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    if (sha256 !== kitOffer.digest) throw new Error('The downloaded ZIP checksum differs.');
    const staging = await mkdtemp(join(dirname(destination), '.commerce-kit-'));
    const temporary = join(staging, kitOffer.filename);
    try {
      await writeFile(temporary, bytes, { flag: 'wx', mode: 0o600 });
      await link(temporary, destination);
    } finally {
      await unlink(temporary).catch(() => {});
      await rmdir(staging).catch(() => {});
    }
    return { file: destination, sha256, receipt };
  } catch (error) {
    const detail = receipt ? `Base settlement ${receipt.transaction}. ${error.message}` : 'Settlement could not be confirmed.';
    throw new Error(`${detail} Check the buyer wallet and contact support before paying again.`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(JSON.stringify(await buyKit(process.argv.slice(2)), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
