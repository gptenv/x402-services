import { settlementReceipt, signBrowserPayment, verifyBrowserQuote } from './browser-payment.mjs';
import { invoiceRequestFromSpreadsheet } from './invoice-spreadsheet.mjs';

const form = document.querySelector('#buy-comparison');
const { endpoint, example, recipient, amount, price } = form.dataset;
const input = form.querySelector('#comparison-request');
const fill = form.querySelector('#fill-sample');
const preview = form.querySelector('#check-quote');
const pay = form.querySelector('#pay-for-comparison');
const status = form.querySelector('#buyer-status');
const result = form.querySelector('#comparison-output');
const receiptLink = form.querySelector('#settlement-link');
const invoiceImport = form.querySelector('#invoice-import');
const buildInvoice = invoiceImport?.querySelector('button');
const delimitedImport = form.querySelector('#delimited-import');
const buildDelimited = delimitedImport?.querySelector('button');
let quoted;
let busy = false;
let priorPayment = false;

function refreshButtons() {
  input.disabled = fill.disabled = preview.disabled = busy || priorPayment;
  pay.disabled = busy || priorPayment || !quoted;
  if (buildInvoice) buildInvoice.disabled = busy || priorPayment;
  if (buildDelimited) buildDelimited.disabled = busy || priorPayment;
}

function update(message) {
  status.textContent = message;
  refreshButtons();
}

function post(body, signature) {
  const headers = { 'Content-Type': 'application/json', 'X-Gptenv-Checkout': 'browser' };
  if (signature) headers['Payment-Signature'] = signature;
  return fetch(endpoint, {
    method: 'POST', headers, body,
    credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(20000),
  });
}

input.addEventListener('input', () => {
  quoted = undefined;
  update('Check the price after editing your request.');
});

if (invoiceImport) {
  if (location.hash === '#invoice-import') invoiceImport.open = true;
  const fields = Array.from(invoiceImport.querySelectorAll('textarea'));
  const message = invoiceImport.querySelector('[role="status"]');
  buildInvoice.addEventListener('click', () => {
    quoted = undefined;
    refreshButtons();
    try {
      const tables = Object.fromEntries(fields.map(field => [field.name, field.value]));
      input.value = JSON.stringify(invoiceRequestFromSpreadsheet(tables), null, 2);
      message.textContent = 'Request JSON is ready to review.';
      update('Check the price when you are ready.');
      input.focus();
    } catch (error) {
      message.textContent = error.message;
    }
  });
}

if (delimitedImport) {
  if (location.hash === '#delimited-import') delimitedImport.open = true;
  const contentField = delimitedImport.querySelector('#delimited-content');
  const separatorField = delimitedImport.querySelector('#delimited-separator');
  const columnsField = delimitedImport.querySelector('#delimited-columns');
  const message = delimitedImport.querySelector('[role="status"]');
  buildDelimited.addEventListener('click', () => {
    quoted = undefined;
    update('Check the price after preparing your request.');
    const content = contentField.value;
    const columns = columnsField.value.trim();
    const expectedColumns = Number(columns);
    if (content.length < 1 || content.length > 24000) {
      message.textContent = 'Enter between 1 and 24,000 characters of delimited text.';
      return;
    }
    if (columns && (!/^\d+$/.test(columns) || expectedColumns < 1 || expectedColumns > 300)) {
      message.textContent = 'Enter a whole column count from 1 to 300, or leave it blank.';
      return;
    }
    input.value = JSON.stringify({
      content,
      delimiter: separatorField.value,
      ...(columns && { expected_columns: expectedColumns }),
    }, null, 2);
    message.textContent = 'Request JSON is ready to review.';
    input.focus();
  });
}

async function checkQuote({ useSample = false } = {}) {
  if (busy || priorPayment) return;
  busy = true;
  quoted = undefined;
  update(useSample ? 'Loading the free example…' : 'Checking the live price…');
  try {
    if (useSample) {
      try {
        const response = await fetch(example, { redirect: 'error', signal: AbortSignal.timeout(12000) });
        if (!response.ok) throw new Error();
        const sample = await response.json();
        input.value = JSON.stringify(sample.request, null, 2);
      } catch {
        throw new Error('The example could not be loaded. You can still paste your own request.');
      }
      update('Checking the live price…');
    }
    let parsed;
    try { parsed = JSON.parse(input.value); }
    catch { throw new Error('Enter a valid JSON request.'); }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Enter a JSON object.');
    const body = JSON.stringify(parsed);
    if (new TextEncoder().encode(body).length > 131072) throw new Error('The request exceeds 128 KiB.');
    const response = await post(body);
    if (response.status === 400) {
      throw new Error('This JSON does not match the service request schema. Open Request schema or load the worked example.');
    }
    const quote = verifyBrowserQuote(response, { endpoint, recipient, amount });
    quoted = { body, quote };
    status.textContent = `Quote verified. Your wallet will ask you to authorize one payment of ${price} USDC on Base.`;
  } catch (error) {
    status.textContent = error.message;
  } finally {
    busy = false;
    refreshButtons();
  }
}

fill.addEventListener('click', () => checkQuote({ useSample: true }));
preview.addEventListener('click', () => checkQuote());

pay.addEventListener('click', async () => {
  if (!quoted || busy || priorPayment) return;
  const wallet = window.ethereum;
  if (typeof wallet?.request !== 'function') {
    update('Open this page in a compatible browser wallet or use the command-line payment guide above.');
    return;
  }
  busy = true;
  update('Confirm the account and payment in your wallet.');
  try {
    const signature = await signBrowserPayment(quoted.quote, wallet);
    priorPayment = true;
    update('Payment request sent. Waiting for a Base receipt…');
    const response = await post(quoted.body, signature);
    const receipt = settlementReceipt(response);
    receiptLink.href = 'https://basescan.org/tx/' + receipt.transaction;
    receiptLink.hidden = false;
    result.textContent = JSON.stringify(await response.json(), null, 2);
    result.hidden = false;
    status.textContent = 'Payment settled. Your result is ready.';
  } catch (error) {
    status.textContent = priorPayment
      ? 'The full result could not be confirmed. Check your wallet or the receipt above before trying again.'
      : error.code === 4001 || error.cause?.code === 4001 ? 'Payment declined in your wallet.' : error.shortMessage ?? error.message;
  } finally {
    busy = false;
    refreshButtons();
  }
});

refreshButtons();
