import { settlementReceipt, signBrowserPayment, verifyBrowserQuote } from '../browser-payment.mjs';

const checkout = document.querySelector('#kit-checkout');
const {recipient, amount, sha256} = checkout.dataset;
const endpoint = new URL(checkout.dataset.endpoint, location.origin).href;
const checkPrice = checkout.querySelector('#quote');
const purchase = checkout.querySelector('#purchase');
const status = checkout.querySelector('#status');
const receiptLink = checkout.querySelector('#receipt');
const fileLink = checkout.querySelector('#file');
let quote;
let busy = false;
let paymentSent = false;

function update(message) {
  status.textContent = message;
  checkPrice.disabled = busy || paymentSent;
  purchase.disabled = busy || paymentSent || !quote;
}

function request(signature) {
  const headers = {'X-Gptenv-Checkout':'browser'};
  if (signature) headers['Payment-Signature'] = signature;
  return fetch(endpoint, {
    headers,
    credentials:'omit', redirect:'error', cache:'no-store', signal:AbortSignal.timeout(30000),
  });
}

checkPrice.addEventListener('click', async () => {
  busy = true;
  quote = undefined;
  update('Checking the live price.');
  let message;
  try {
    quote = verifyBrowserQuote(await request(), {endpoint,recipient,amount});
    message = 'Price verified. Your wallet will ask you to authorize one 49 USDC payment on Base.';
  } catch (error) {
    message = error.message;
  }
  busy = false;
  update(message);
});

purchase.addEventListener('click', async () => {
  if (busy || paymentSent || !quote) return;
  busy = true;
  update('Confirm the payment in your wallet.');
  let message;
  try {
    const signature = await signBrowserPayment(quote, window.ethereum, '$49');
    paymentSent = true;
    update('Waiting for settlement and the ZIP.');
    const response = await request(signature);
    const receipt = settlementReceipt(response);
    receiptLink.href = 'https://basescan.org/tx/' + receipt.transaction;
    receiptLink.hidden = false;
    if (response.headers.get('Content-Type') !== 'application/zip') throw new Error('Unexpected download type.');
    const file = await response.arrayBuffer();
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', file))]
      .map(byte => byte.toString(16).padStart(2,'0')).join('');
    if (hash !== sha256) throw new Error('The download checksum did not match.');
    fileLink.href = URL.createObjectURL(new Blob([file], {type:'application/zip'}));
    fileLink.download = 'commerce-cutover-qa-kit.zip';
    fileLink.hidden = false;
    fileLink.click();
    message = 'Payment settled. Use Download ZIP if the browser did not save it.';
  } catch (error) {
    message = paymentSent
      ? 'The download could not be confirmed. Check your settlement receipt and contact support before paying again.'
      : error.shortMessage ?? error.message;
  }
  busy = false;
  update(message);
});

update(status.textContent);
