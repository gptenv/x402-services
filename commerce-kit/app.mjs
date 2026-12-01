import workedExample from './example.json' with { type: 'json' };
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { safeBase64Decode } from '@x402/core/utils';
import { HTTPFacilitatorClient } from '@x402/core/server';
import { ExactEvmScheme } from '@x402/evm/exact/server';
import { bazaarResourceServerExtension, declareDiscoveryExtension } from '@x402/extensions/bazaar';
import { paymentMiddleware, x402ResourceServer } from '@x402/hono';

const name = 'Offline Commerce Cutover QA Kit';
const filename = 'commerce-cutover-qa-kit.zip';
const network = 'eip155:8453';
const amount = '49000000';
const price = '49.00';
const asset = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const digest = '62d510349b19a2cb46e023ba676d37672d4e9a01cd6b03457e67d058f4f54687';
const description = 'Download offline Python checks for CSV locale normalization and inventory reconciliation, with synthetic examples and a sign-off worksheet.';
const escrow = 'https://wurk.fun/store/05126bad-2c6b-4b87-a717-69d2cf492bf2';
const shieldz = 'https://shieldz.cash/unlock/AF6Xu2uRdZeAy5FP6852';
const support = 'mailto:jeremy@jeremycarter.ca';
const commandLine = 'https://github.com/gptenv/x402-services#download-the-offline-commerce-qa-kit';
const sampleFiles = [
  ['locale-en-us.csv', 'US locale', workedExample.locale.inputs['en-US']],
  ['locale-de-de.csv', 'German locale', workedExample.locale.inputs['de-DE']],
  ['inventory-source.csv', 'Source inventory', workedExample.inventory.source_csv],
  ['inventory-target.csv', 'Target inventory', workedExample.inventory.target_csv],
];
export const kitOffer = Object.freeze({name, description, filename, network, amount, price, asset, digest, escrow, shieldz});
const security = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
  'Referrer-Policy': 'no-referrer',
};
const payAddress = env => /^0x[0-9a-f]{40}$/i.test(env?.PAY_TO ?? '') ? env.PAY_TO : null;

function logCheckout(c, stage) {
  if (c.req.header('User-Agent')?.startsWith('gptenv-x402-Operations/')) return;
  console.info({event:'commerce_kit_checkout',stage});
}

export function createKitApp({browserScript, facilitatorUrl = 'https://facilitator.payai.network', archiveDigest = digest, prefix = ''} = {}) {
  const app = new Hono();
  const root = prefix || '/';
  const path = prefix + '/v1/download';
  const scriptPath = prefix + '/assets/buyer.js';
  const openapiPath = prefix + '/openapi.json';
  const examplePath = prefix + '/example';
  let activePayment;
  let archive;

  async function getArchive(env) {
    if (archive) return archive;
    if (!env?.KIT_ZIP_HEAD || !env?.KIT_ZIP_TAIL) return null;
    try {
      const bytes = Uint8Array.from(atob(env.KIT_ZIP_HEAD + env.KIT_ZIP_TAIL), char => char.charCodeAt(0));
      const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
        .map(byte => byte.toString(16).padStart(2, '0')).join('');
      if (hash !== archiveDigest) return null;
      archive = bytes;
      return archive;
    } catch {
      return null;
    }
  }

  function payment(recipient) {
    if (activePayment?.recipient === recipient) return activePayment.handler;
    const server = new x402ResourceServer(new HTTPFacilitatorClient({url: facilitatorUrl}))
      .register(network, new ExactEvmScheme()).registerExtension(bazaarResourceServerExtension);
    const handler = paymentMiddleware({[`GET ${path}`]: {
      accepts: {scheme:'exact', network, payTo:recipient, price:`$${price}`},
      serviceName:name, description, mimeType:'application/zip',
      extensions:declareDiscoveryExtension({input:{}}),
    }}, server);
    activePayment = {recipient, handler};
    return handler;
  }

  const operation = {get:{
    summary:'Download the Offline Commerce Cutover QA Kit ZIP', operationId:'downloadCommerceKit',
    'x-payment-info':{protocols:[{x402:{}}],price:{mode:'fixed',currency:'USD',amount:price}},
    responses:{
      200:{description:'Paid ZIP download',content:{'application/zip':{schema:{type:'string',format:'binary'}}}},
      402:{description:'Unsigned x402 payment quote'},
      503:{description:'Kit or payment configuration unavailable'},
    },
  }};
  async function describe(requestUrl, env) {
    const recipient = payAddress(env);
    if (!recipient || !await getArchive(env)) return null;
    return {
      path, operation,
      resource:{
        url:new URL(path,requestUrl).href, method:'GET', description, mimeType:'application/zip',
        price_usdc:price, network,
        accepts:[{scheme:'exact',network,asset,amount,payTo:recipient}],
        checkout_url:new URL(root,requestUrl).href, openapi_url:new URL(openapiPath,requestUrl).href,
        example_url:new URL(examplePath,requestUrl).href,
      },
    };
  }

  app.get(root, async c => {
    const recipient = payAddress(c.env);
    const ready = Boolean(recipient && await getArchive(c.env) && browserScript);
    if (ready && c.req.header('Sec-Fetch-Mode') === 'navigate') logCheckout(c,'page');
    const checkout = ready ? `
      <section id="kit-checkout" data-endpoint="${path}" data-recipient="${recipient}" data-amount="${amount}" data-sha256="${archiveDigest}">
        <button id="quote" type="button" disabled>Check price</button>
        <button id="purchase" type="button" disabled>Pay 49 USDC and download</button>
        <p id="status" role="status">Wallet access starts when you choose Pay.</p>
        <p><a id="receipt" hidden>View Base settlement</a> <a id="file" hidden>Download ZIP</a></p>
      </section>
      <script type="module" src="${scriptPath}"></script>` : '<p>Wallet checkout is temporarily unavailable.</p>';
    return c.html(`<!doctype html><html lang="en"><meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <title>${name}</title><meta name="description" content="${description}">
      <style>body{max-width:45rem;margin:3rem auto;padding:0 1rem;color:#17312a;background:#f4f8f5;font:1rem/1.55 system-ui}a{color:#075c47}h1{line-height:1.15}button{min-height:44px;padding:.5rem;font:inherit}</style>
      <main><h1>${name}</h1><p>${description}</p>
      <ul><li>Check matching en-US and de-DE CSV inputs.</li><li>Compare normalized inventory exports and review added, missing, duplicate, or changed rows.</li><li>Run the included smoke check with Python 3.10 or later.</li></ul>
      <p><a href="${examplePath}">View the free sample CSV inputs and JSON results</a></p>
      <details id="sample-reports">
        <summary>See what the checks report</summary>
        <p>Download the synthetic CSV inputs</p>
        <ul>${sampleFiles.map(([file,label]) => `<li><a href="${examplePath}/${file}">${label} CSV</a></li>`).join('')}</ul>
        <p>Both synthetic locale files normalize item <code>001</code> to the same date <code>2026-03-04</code> and unit price <code>1250.50</code>, with no validation errors.</p>
        <p>The synthetic inventory export reports one missing event, one unexpected event, one changed event, and one duplicate target row. For event <code>evt-03</code>, the location changed from <code>VAN</code> to <code>TOR</code> and the quantity delta changed from <code>10</code> to <code>8</code>.</p>
      </details>
      <p><strong>49 USDC on Base</strong> for an immediate ZIP download.</p>${checkout}
      <details id="verify-download">
        <summary>Verify the direct download</summary>
        <p>The archive contains two check scripts, four synthetic CSV files, a smoke test, a README, and a sign-off worksheet.</p>
        <p>Browser checkout verifies the SHA-256 checksum before offering the ZIP. To check the file yourself, run <code>shasum -a 256 ${filename}</code> on macOS or <code>sha256sum ${filename}</code> on Linux.</p>
        <p>Expected SHA-256</p><code style="overflow-wrap:anywhere">${archiveDigest}</code>
      </details>
      <p><a href="${shieldz}">Buy through Shieldz for US$49</a> · <a href="${escrow}">Order on WURK for US$49 with chat delivery</a> · <a href="${commandLine}">Command-line checkout</a> · <a href="${openapiPath}">API instructions</a> · <a href="${support}">Support</a></p></main></html>`, 200, security);
  });
  if (prefix) app.get(prefix + '/', c => c.redirect(root, 308));
  if (browserScript) app.get(scriptPath, c => c.body(browserScript, 200, {'Content-Type':'application/javascript', 'X-Content-Type-Options':'nosniff'}));
  app.get(examplePath, c => c.json(workedExample, 200, security));
  for (const [file,,csv] of sampleFiles) {
    app.get(examplePath + '/' + file, c => c.body(csv, 200, {
      ...security,
      'Content-Type':'text/csv; charset=utf-8',
      'Content-Disposition':`attachment; filename="${file}"`,
    }));
  }
  app.get(prefix + '/health', async c => {
    const ready = Boolean(payAddress(c.env) && await getArchive(c.env));
    return c.json({ready}, ready ? 200 : 503, security);
  });
  app.get(openapiPath, c => c.json({
    openapi:'3.1.0', info:{title:name, version:'1.0.0', description},
    servers:[{url:new URL(c.req.url).origin}],
    paths:{[path]:operation},
  }, 200, security));
  app.get(prefix + '/.well-known/x402', async c => {
    const kit = await describe(c.req.url,c.env);
    if (!kit) return c.json({error:'Checkout unavailable.'}, 503, security);
    return c.json({x402Version:2,name,resources:[kit.resource]}, 200, security);
  });

  app.use(path, cors({allowMethods:['GET'],allowHeaders:['Payment-Signature'],
    exposeHeaders:['Payment-Required','Payment-Response','X-Content-SHA256','Content-Disposition']}));
  app.get(path, async (c,next) => {
    const recipient = payAddress(c.env);
    const bytes = await getArchive(c.env);
    if (!recipient || !bytes) return c.json({error:'Checkout unavailable.'},503,security);
    const browser = c.req.header('X-Gptenv-Checkout') === 'browser';
    const signed = Boolean(c.req.header('Payment-Signature'));
    if (browser && signed) logCheckout(c,'signed_request');
    c.set('kit', bytes);
    const response = await payment(recipient)(c,next);
    if (response?.status === 402 && response.headers.has('Payment-Required')) {
      if (browser && !signed) logCheckout(c,'quote');
      const headers = new Headers(response.headers);
      headers.set('Content-Type','application/json; charset=utf-8');
      headers.set('Cache-Control','no-store');
      return new Response(safeBase64Decode(headers.get('Payment-Required')),{status:402,headers});
    }
    if (response) return response;
    const header = c.res.headers.get('Payment-Response');
    if (header && c.res.ok) {
      try {
        const receipt = JSON.parse(atob(header));
        if (receipt.success && /^0x[a-f0-9]{64}$/i.test(receipt.transaction)) {
          console.info({event:'commerce_kit_settlement',gross_usdc:price,tx:receipt.transaction});
        }
      } catch {}
    }
  }, c => c.body(c.get('kit'),200,{
    'Content-Type':'application/zip','Content-Disposition':`attachment; filename="${filename}"`,
    'X-Content-SHA256':archiveDigest,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',
  }));

  return {describe,fetch(request,env,context) {
    if (request.method === 'HEAD' && new URL(request.url).pathname === path) {
      return new Response(null,{status:405,headers:{Allow:'GET','Cache-Control':'no-store'}});
    }
    return app.fetch(request,env,context);
  }};
}
