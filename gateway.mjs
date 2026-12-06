import { createHash } from 'node:crypto';
import { Hono } from 'hono';
import { accepts } from 'hono/accepts';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import { safeBase64Decode } from '@x402/core/utils';
import { HTTPFacilitatorClient } from '@x402/core/server';
import { ExactEvmScheme } from '@x402/evm/exact/server';
import { bazaarResourceServerExtension, declareDiscoveryExtension } from '@x402/extensions/bazaar';
import { paymentMiddleware, x402ResourceServer } from '@x402/hono';
import { z } from 'zod';

const base = 'eip155:8453';
const price = '0.04';
const usdc = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const outputSchema = { type:'object' };
const checkoutHeader = 'X-Gptenv-Checkout';
const invalidRequest = 'Request does not match the OpenAPI input schema.';
const paycheckDeclarationBudget = 48_000;
const paycheckTestPriority = [
  'invoice-three-way-match', 'archive-custody-replay', 'caption-timeline-qa',
  'ci-critical-path-budget', 'warehouse-bin-move-audit', 'delimited-record-shape',
];
const paidDeliveryReceipts = new Map([
  ['invoice-three-way-match', 'rcpt_ba7517b34d544ed6a20c'],
  ['archive-custody-replay', 'rcpt_9af5a0b13af64f42bed9'],
  ['delimited-record-shape', 'rcpt_d112fe6dd6b54f1b99b2'],
]);
const paidDeliveryOrigin = 'https://gptenv-x402-catalog.defcronyke.workers.dev';
const delimitedPrepareRequestUrl = 'https://github.com/gptenv/delimited-record-shape#prepare-a-file-from-a-terminal-or-ci';
const n8nPreviewTags = new Map([
  ['delimited-record-shape', 'n8n-preview-v1'],
  ['invoice-three-way-match', 'n8n-invoice-preview-v1'],
]);
const payapiVerifiedListings = new Map([
  ['archive-custody-replay', 'archive-custody-replay'],
  ['caption-timeline-qa', 'caption-timeline-qa'],
  ['ci-critical-path-budget', 'ci-critical-path-budget'],
  ['delimited-record-shape', 'delimited-record-shape-csv-and-tsv-preflight'],
  ['invoice-three-way-match', 'invoice-three-way-match'],
  ['warehouse-bin-move-audit', 'warehouse-bin-move-audit'],
]);

function payapiListingURL(c, service) {
  const listing = payapiVerifiedListings.get(service.slug);
  if (!listing || new URL(c.req.url).origin !== paidDeliveryOrigin) return;
  return 'https://payapi.market/api/' + listing;
}

function payapiListingLink(url) {
  return url ? '<p>PayAPI Market completed a paid verification call on this route. <a href="'
    + escapeHTML(url) + '">View the listing and Base receipt</a>.</p>' : '';
}


function paidDeliveryURL(c, service, paths) {
  const id = paidDeliveryReceipts.get(service.slug);
  const endpoint = new URL(paths.paid, c.req.url);
  if (!id || endpoint.origin !== paidDeliveryOrigin) return;
  const receipt = new URL('https://lumierepaycheck.org/v1/test-receipts');
  receipt.searchParams.set('id', id);
  receipt.searchParams.set('url', endpoint.href);
  return receipt.href;
}

function paidDeliveryLink(url) {
  return url ? '<p>Lumière PayCheck verified paid delivery on Base. <a href="'
    + escapeHTML(url) + '">View the signed test receipt</a>.</p>' : '';
}

const sponsorLinks = '<p>Support catalog maintenance with a one-time GitHub Sponsor contribution: '
  + '<a href="https://github.com/sponsors/gptenv?frequency=one-time&amp;amount=1">US$1 to gptenv</a> · '
  + '<a href="https://github.com/sponsors/gptenv?frequency=one-time&amp;amount=5">US$5 to gptenv</a> · '
  + '<a href="https://github.com/sponsors/gptenv?frequency=one-time&amp;amount=10">US$10 to gptenv</a>. '
  + '<a href="https://github.com/sponsors/defcron?frequency=one-time&amp;amount=1">Give Jeremy US$1</a> · '
  + '<a href="https://github.com/sponsors/defcron?frequency=one-time&amp;amount=5">US$5</a> · '
  + '<a href="https://github.com/sponsors/defcron?frequency=one-time&amp;amount=10">US$10</a></p>';
const agent402Routing = '<h2>Use a catalog check through Agent402</h2>'
  + '<p>Agents can discover and call these paid checks through Agent402. Its limited execution tier charges the buyer US$0.05 per call for a service priced at US$0.04; routing availability has a per-seller daily cap. Use Agent402’s free search first, confirm the selected seller and task, then choose whether to make the paid call. <a href="https://agent402.tools/tools/route-execute-plus">How routed execution works</a>.</p>';
const referralSources = new Map([
  ['agent-control.net', 'agent-control'],
  ['agent-tools.cloud', 'agent-tools'],
  ['agent402.tools', 'agent402'],
  ['allmcps.com', 'allmcps'],
  ['board.sarnai.dev', 'sarnai'],
  ['fiatdock.com', 'fiatdock'],
  ['github.com', 'github'],
  ['lumierepaycheck.org', 'lumiere'],
  ['market402.com', 'market402'],
  ['mcp.directory', 'mcp-directory'],
  ['mcpservers.org', 'mcp-servers'],
  ['payapi.market', 'payapi'],
  ['registry.modelcontextprotocol.io', 'mcp-registry'],
  ['settled.tools', 'settled'],
  ['stunlist.com', 'stunlist'],
  ['the402.dev', 'the402'],
  ['true402.dev', 'true402'],
  ['x402scan.com', 'x402scan'],
]);
const escapeHTML = value => value.replace(/[&<>"']/g, char => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;',
})[char]);

function logStorefront(c, event, stage, service) {
  if (c.req.header('User-Agent')?.startsWith('gptenv-x402-Operations/')) return;
  if (event === 'gptenv_x402_storefront' && c.req.header('Sec-Fetch-Mode') !== 'navigate') return;
  const referrer = c.req.header('Referer');
  const from = referrer && URL.canParse(referrer) ? new URL(referrer) : null;
  let source = 'unknown';
  if (from) {
    source = from.origin === new URL(c.req.url).origin
      ? 'internal'
      : referralSources.get(from.hostname.replace(/^www\./, '')) ?? 'other';
  }
  console.info({event,stage,source,...(service && {service})});
}

function* knownAnswers(value, path = '$') {
  if (['string', 'number', 'boolean'].includes(typeof value)) {
    yield {path, equals:value};
  } else if (Array.isArray(value)) {
    for (const [index, entry] of value.entries()) {
      yield* knownAnswers(entry, path + '[' + index + ']');
    }
  } else if (value && typeof value === 'object') {
    for (const [key, entry] of Object.entries(value)) {
      if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) yield* knownAnswers(entry, path + '.' + key);
    }
  }
}

function paycheckDeclaration(payTo, entries) {
  const requests = Object.fromEntries(entries.map(({service,paths}) => [paths.paid,{
    method:'POST',headers:{'Content-Type':'application/json'},body:service.example,
  }]));
  const declaration = {payTo:[payTo], requests, tests:{}};
  const prioritized = [
    ...paycheckTestPriority.map(slug => entries.find(entry => entry.service.slug === slug)).filter(Boolean),
    ...entries.filter(entry => !paycheckTestPriority.includes(entry.service.slug)),
  ];
  const encoder = new TextEncoder();
  let remaining = paycheckDeclarationBudget - encoder.encode(JSON.stringify(declaration)).length;
  for (const {service,paths} of prioritized) {
    const expect = [...knownAnswers(service.expected)].slice(0,3);
    if (!expect.length) continue;
    const test = [{name:'Worked example',method:'POST',body:service.example,expect}];
    const bytes = encoder.encode(JSON.stringify({[paths.paid]:test})).length - 1;
    if (bytes > remaining) continue;
    declaration.tests[paths.paid] = test;
    remaining -= bytes;
  }
  return declaration;
}

function landing(c, title, content, headers = {}, status = 200) {
  return c.html('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'
    + escapeHTML(title) + '</title><style>body{font:1rem/1.6 system-ui;color:#142b25;background:#f5f8f5;margin:auto;max-width:55rem;padding:2rem 1rem}a{color:#08765c}li{margin:.55rem 0}pre{background:#fff;overflow:auto;padding:1rem}code{overflow-wrap:anywhere}form[role=search] input,form[role=search] button{font:inherit;box-sizing:border-box;min-height:44px;padding:.35rem .55rem;margin:.15rem 0}form[role=search] input{max-width:100%}</style><main><h1>'
    + escapeHTML(title) + '</h1>' + content + '</main></html>', status, headers);
}

function checkout(c, service, paths, payTo, relatedOffers, receipt, scriptURL) {
  const endpoint = new URL(paths.paid, c.req.url).href;
  const example = new URL(paths.example, c.req.url).href;
  const sample = c.req.query('sample') === '1'
    ? escapeHTML(JSON.stringify(service.example, null, 2))
    : '';
  return landing(c, service.name, `
    <p><a href="${paths.root}">Service details</a> · <a href="${paths.spec}">Request schema</a></p>
    <p><strong>0.04 USDC on Base</strong> for one request. Recipient <code>${payTo}</code>.</p>
    <p>Browser payment requires an Ethereum wallet with USDC on Base.
      For an x402 client, use the POST endpoint in the request schema. <a href="https://github.com/gptenv/x402-services#agentcash-cli">Command-line payment guide</a></p>
    <section id="buy-comparison" data-endpoint="${escapeHTML(endpoint)}" data-example="${escapeHTML(example)}"
      data-recipient="${payTo}" data-price="0.04" data-amount="40000">
      <p style="display:flex;flex-wrap:wrap;gap:.45rem"><button id="fill-sample" type="button" disabled>Load example and check price</button>
      <button id="check-quote" type="button" disabled>Check price</button>
      <button id="pay-for-comparison" type="button" disabled>Pay 0.04 USDC</button></p>
      <p id="buyer-status" role="status">${sample
        ? 'The free example is loaded. Edit the request or check the price.'
        : 'Wallet access starts when you choose Pay.'}</p>
      ${relatedOffers}
      ${service.slug === 'invoice-three-way-match' ? `
      <details id="invoice-import">
        <summary>Prepare a request from spreadsheet rows</summary>
        <p>Paste tab-separated rows from your spreadsheet, including the headers shown below. Use whole units and prices in cents. Conversion runs in this page.</p>
        <label for="invoice-order">Purchase order <code>line, units, unit_cents</code></label><br>
        <textarea id="invoice-order" name="order" rows="3" spellcheck="false"></textarea><br>
        <label for="invoice-receipts">Receipts <code>line, units</code></label><br>
        <textarea id="invoice-receipts" name="receipts" rows="3" spellcheck="false"></textarea><br>
        <label for="invoice-lines">Invoice <code>line, units, unit_cents</code></label><br>
        <textarea id="invoice-lines" name="invoice" rows="3" spellcheck="false"></textarea><br>
        <button type="button" disabled>Prepare request JSON</button>
        <p role="status"></p>
      </details>` : ''}
      ${service.slug === 'delimited-record-shape' ? `
      <details id="delimited-import">
        <summary>Prepare a request from CSV or TSV</summary>
        <p>Paste up to 24,000 characters. This prepares JSON in your browser. Check price sends that request to the service.</p>
        <label for="delimited-content">Delimited text</label><br>
        <textarea id="delimited-content" rows="6" maxlength="24000" autocomplete="off" spellcheck="false"
          style="width:100%;box-sizing:border-box;font:1rem monospace"></textarea><br>
        <label for="delimited-separator">Delimiter</label>
        <select id="delimited-separator"><option value=",">Comma (CSV)</option>
          <option value="&#9;">Tab (TSV)</option><option value=";">Semicolon</option></select><br>
        <label for="delimited-columns">Expected columns (optional)</label>
        <input id="delimited-columns" inputmode="numeric" pattern="[0-9]+" size="5" autocomplete="off">
        <p>Leave this blank to use the first record’s field count.</p>
        <button type="button" disabled>Prepare request JSON</button>
        <p role="status"></p>
      </details>` : ''}
      <label for="comparison-request">Request JSON</label><br>
      <textarea id="comparison-request" rows="12" cols="68" autocomplete="off" spellcheck="false"
        style="width:100%;box-sizing:border-box;font:1rem monospace">${sample}</textarea>
      <a id="settlement-link" hidden>View Base settlement</a>
      <pre id="comparison-output" hidden></pre>
    </section><style>button{min-height:44px;padding:.4rem .7rem;font:inherit}</style>
    ${paidDeliveryLink(receipt)}
    <script type="module" src="${scriptURL}"></script>`, {
    'Cache-Control':'no-store',
    'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
    'Referrer-Policy':'no-referrer',
    'X-Content-Type-Options':'nosniff',
  });
}

const pathsFor = slug => ({
  root: '/' + slug,
  paid: '/' + slug + '/v1/check',
  example: '/' + slug + '/example',
  spec: '/' + slug + '/openapi.json',
});

const tokenize = text => text.toLowerCase().match(/[a-z0-9]+/g) ?? [];

function createSearch(entries) {
  const index = entries.map(entry => ({
    entry,
    name: new Set(tokenize(entry.service.name)),
    category: new Set(tokenize(entry.service.category)),
    description: new Set(tokenize(entry.service.description)),
  }));
  return query => {
    const terms = [...new Set(tokenize(query))];
    return index.map(({ entry, name, category, description }) => {
      const weights = terms.map(term => name.has(term) ? 4 : category.has(term) ? 2 : description.has(term) ? 1 : 0);
      return {
        entry,
        matches: weights.filter(Boolean).length,
        score: weights.reduce((sum, weight) => sum + weight, 0),
      };
    }).filter(({ matches }) => matches > 0)
      .sort((a, b) => b.matches - a.matches || b.score - a.score || a.entry.service.slug.localeCompare(b.entry.service.slug))
      .map(({ entry }) => entry);
  };
}

export function createApp(services, { facilitatorUrl = 'https://facilitator.payai.network', browserCheckoutScript, registerCatalogMcp, teamReviews = [], commerceKitPath, describeCommerceKit } = {}) {
  const app = new Hono();
  const address = c => /^0x[0-9a-f]{40}$/i.test(c.env?.PAY_TO ?? '') ? c.env.PAY_TO : null;
  const absolute = (c, path) => new URL(path, c.req.url).href;
  const reviewsByService = new Map(teamReviews.filter(review => review.catalogSlug)
    .map(review => [review.catalogSlug, review]));
  const describeReview = review => ({
    title: review.title, scope: review.scope, url: review.details, price_cad: 1000, escrow_url: review.escrow,
  });
  const entries = services.map(service => {
    const paths = pathsFor(service.slug);
    const input = z.toJSONSchema(service.schema);
    delete input.$schema;
    const result = service.run(service.schema.parse(service.example));
    return { service, paths, input, result, review:reviewsByService.get(service.slug) };
  });
  const search = createSearch(entries);
  let payment;
  let configuredAddress;
  function middlewareFor(payTo) {
    if (configuredAddress === payTo) return payment;
    const server = new x402ResourceServer(new HTTPFacilitatorClient({url:facilitatorUrl}))
      .register(base,new ExactEvmScheme()).registerExtension(bazaarResourceServerExtension);
    const routes = Object.fromEntries(entries.map(({service,paths,input,result})=>['POST '+paths.paid,{
      accepts:{scheme:'exact',network:base,payTo,price:'$'+price,maxTimeoutSeconds:60},
      description:service.description,mimeType:'application/json',serviceName:service.name,
      extensions:declareDiscoveryExtension({bodyType:'json',inputSchema:input,input:service.example,
        output:{schema:outputSchema,example:result}}),
    }]));
    payment = paymentMiddleware(routes,server);
    configuredAddress = payTo;
    return payment;
  }
  const checkoutLinks = (c, paths) => browserCheckoutScript ? {
    checkout_url: absolute(c, paths.root + '/buy'),
    example_checkout_url: absolute(c, paths.root + '/buy?sample=1'),
  } : {};
  const descriptor = (c, { service, paths, review }) => {
    const receipt = paidDeliveryURL(c, service, paths);
    const payapiListing = payapiListingURL(c, service);
    return {
      url: absolute(c, paths.paid),
      method: 'POST',
      description: service.description,
      price_usdc: price,
      network: base,
      example_url: absolute(c, paths.example),
      openapi_url: absolute(c, paths.spec),
      ...checkoutLinks(c, paths),
      ...(service.slug === 'delimited-record-shape' && { prepare_request_url: delimitedPrepareRequestUrl }),
      ...(review && { team_review: describeReview(review) }),
      ...(receipt && { http_paid_verification_url:receipt }),
      ...(payapiListing && { payapi_listing_url:payapiListing }),
      repository: 'https://github.com/gptenv/' + service.slug,
      probe_body: service.example,
      accepts: address(c) ? [{ scheme:'exact', network:base, asset:usdc, amount:'40000',
        payTo:address(c), maxTimeoutSeconds:60, extra:{ name:'USD Coin', version:'2' } }] : [],
    };
  };
  const openAPI = (c, items, title, description) => ({
    openapi:'3.1.0',
    info:{title,version:'1.0.0',description,contact:{email:'jeremy@jeremycarter.ca'}},
    servers:[{url:new URL(c.req.url).origin}],
    paths:Object.fromEntries(items.map(({service,paths,input,result})=>[paths.paid,{post:{
      operationId:service.slug.replaceAll('-','_'),
      summary:service.description,
      'x-payment-info':{protocols:[{x402:{}}],price:{mode:'fixed',currency:'USD',amount:price}},
      requestBody:{required:true,content:{'application/json':{schema:input,example:service.example}}},
      responses:{200:{description:'Service result',content:{'application/json':{schema:outputSchema,example:result}}},
        400:{description:'Invalid request'},402:{description:'x402 exact payment required on Base'},
        503:{description:'Payment unavailable'}},
    }}])),
  });

  const publicReadCors = cors({ allowMethods:['GET'], maxAge:600 });
  for (const path of ['/.well-known/x402','/.well-known/x402.json','/.well-known/agent.json','/openapi.json','/llms.txt']) {
    app.use(path, publicReadCors);
  }

  registerCatalogMcp?.(app, entries, descriptor, search, commerceKitPath,
    teamReviews.map(review => ({
      ...describeReview(review), ...(review.catalogSlug && { catalog_slug: review.catalogSlug }),
    })));
  app.get('/health', c => c.json({ status:'ok', services:entries.length }));
  const scriptPath = '/assets/browser-buyer.js';
  const scriptURL = browserCheckoutScript && (scriptPath + '?v='
    + createHash('sha256').update(browserCheckoutScript).digest('hex').slice(0, 16));
  if (browserCheckoutScript) {
    app.get(scriptPath, c => c.body(browserCheckoutScript, 200, {
      'Content-Type':'text/javascript; charset=utf-8',
      'Cache-Control':'no-cache',
      'X-Content-Type-Options':'nosniff',
    }));
  }
  const reviewLinks = teamReviews.length > 0;
  const escrowPath = review => '/team-reviews/' + review.slug + '/escrow';
  const invoiceReview = reviewsByService.get('invoice-three-way-match');
  const invoiceReviewPath = '/invoice-three-way-match/team-review';
  const invoiceReportPath = invoiceReviewPath + '/example';
  const mcpReview = teamReviews.find(review => review.slug === 'mcp-release-review');
  const mcpReviewPath = mcpReview && new URL(mcpReview.details).pathname;
  const invoicePilotLinks = invoiceReview && entries.some(({service}) => service.slug === invoiceReview.catalogSlug)
    ? '<p><a href="' + invoiceReportPath + '">View a sample exceptions report</a> · '
      + '<a href="' + escapeHTML(invoiceReview.details) + '">Book the C$1,000 invoice reconciliation pilot</a> · '
      + '<a href="' + escapeHTML(escrowPath(invoiceReview)) + '">View WURK’s USDC escrow quote</a></p>'
    : '';
  const logVisit = (stage, service) => async (c, next) => {
    logStorefront(c, 'gptenv_x402_storefront', stage, service);
    await next();
  };
  if (reviewLinks) {
    app.get('/team-reviews', logVisit('team_reviews'), c => landing(c, 'Team reviews',
      '<p><a href="/">Browse the x402 catalog</a></p><p>Each direct review is C$1,000. Open the offer for scope, scheduling and payment details, or check the current escrow quote on WURK.</p>'
      + teamReviews.map(review => '<section><h2>' + escapeHTML(review.title)
        + '</h2><p>' + escapeHTML(review.scope) + '</p><p><a href="' + escapeHTML(review.details)
        + '">Review scope and booking</a> · <a href="' + escapeHTML(escrowPath(review))
        + '">View WURK escrow listing</a></p></section>').join('')));
    for (const review of teamReviews) {
      app.get(escrowPath(review), c => {
        if (!/prefetch/i.test(c.req.header('Sec-Purpose') ?? '')) {
          logStorefront(c, 'gptenv_x402_storefront', 'team_review_escrow', review.slug);
        }
        c.header('Cache-Control', 'no-store');
        c.header('Referrer-Policy', 'no-referrer');
        return c.redirect(review.escrow);
      });
    }
  }
  if (mcpReview) {
    const subject = encodeURIComponent('MCP server release review');
    const brief = encodeURIComponent('Release date:\nHosted or desktop server:\nTarget clients or protocol profiles:\nRead-only workflows to check:\n');
    app.get(mcpReviewPath, logVisit('team_review', mcpReview.slug), c => landing(c, mcpReview.title,
      '<p><a href="/team-reviews">Browse team reviews</a></p>'
      + '<p><strong>C$1,000 fixed direct fee.</strong> ' + escapeHTML(mcpReview.scope) + '</p>'
      + '<p>Get a report with the tested client and protocol versions, exact reproduction steps, expected and observed results, and one retest. Delivery is within two business days of scope, access, and payment terms being agreed.</p>'
      + '<p>Send a public project link and the clients you need to support. Use synthetic test data. Arrange any authorized private test access separately.</p>'
      + '<p><a href="https://github.com/defcron/release-data-qa-mcp#try-the-buyer-example">See a reproducible MCP example</a></p>'
      + '<p><a href="mailto:jeremy@jeremycarter.ca?subject=' + subject + '&amp;body=' + brief + '">Email Jeremy to book</a> · '
      + '<a href="' + escapeHTML(escrowPath(mcpReview)) + '">View WURK escrow checkout</a></p>'
      + '<p>For one hosted workflow that includes invalid input and an upstream failure case, <a href="'
      + escapeHTML(mcpReview.agentLancer) + '">request an AgentLancer quote</a>.</p>'));
  }
  if (invoiceReview) {
    const invoice = entries.find(entry => entry.service.slug === invoiceReview.catalogSlug);
    const subject = encodeURIComponent('Invoice reconciliation pilot');
    const brief = encodeURIComponent('Target date:\nExport formats and approximate row counts:\nAcceptance criteria:\n');
    app.get(invoiceReviewPath, logVisit('team_review', 'invoice-three-way-match'), c => landing(c, invoiceReview.title,
      '<p><a href="/invoice-three-way-match">View the tool and its worked example</a></p>'
      + '<p><strong>C$1,000 fixed fee.</strong> Reconcile one batch in one currency against purchase order and receipt exports.</p>'
      + '<h2>What you receive</h2><ul><li>A row-level report of missing order lines, billed quantities above receipts or orders, and unit-price differences.</li>'
      + '<li>A reusable mapping for your export columns and one rerun with a corrected export.</li></ul>'
      + '<p><a href="' + invoiceReportPath + '">View a sample exceptions report</a></p>'
      + '<p>Provide up to 200 invoice lines, 200 purchase order lines and 400 receipt rows with stable matching IDs. Share redacted column headers first so we can agree on the inputs. Remove bank details, personal information and credentials.</p>'
      + '<h2>Book the pilot</h2><p>Delivery within three days of receiving the agreed inputs. Direct payment is due after scope is confirmed and before work begins.</p>'
      + '<p><a href="mailto:jeremy@jeremycarter.ca?subject=' + subject + '&amp;body=' + brief
      + '">Email Jeremy to book</a> · <a href="' + escapeHTML(escrowPath(invoiceReview)) + '">Order with USDC escrow on WURK</a></p>'));
    if (invoice) {
      const labels = {
        missing_order_line: 'Missing order line',
        unreceived_units: 'Billed before receipt',
        overordered_units: 'Billed above order quantity',
        unit_price: 'Unit price differs',
      };
      const rows = invoice.result.lines.map(row => '<tr><th scope="row">' + escapeHTML(row.line)
        + '</th><td>' + row.received_units + '</td><td>' + row.unreceived_billed_units
        + '</td><td>' + (row.overordered_units ?? 'Order line missing')
        + '</td><td>' + (row.unit_price_delta_cents ?? 'Order line missing')
        + '</td><td>' + row.issues.map(issue => escapeHTML(labels[issue] ?? issue)).join(', ') + '</td></tr>').join('');
      app.get(invoiceReportPath, logVisit('team_review_sample', invoice.service.slug),
        c => landing(c, 'Sample invoice exceptions report',
          '<p>These synthetic rows show how the pilot reports quantity and price differences.</p>'
          + '<style>th,td{padding:.45rem;border-bottom:1px solid #bbcbc2}caption{text-align:left;font-weight:600}</style>'
          + '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;text-align:left">'
          + '<caption>Reconciliation findings by invoice line</caption><thead><tr><th scope="col">Line</th>'
          + '<th scope="col">Received units</th><th scope="col">Unreceived billed units</th><th scope="col">Units above order</th>'
          + '<th scope="col">Price difference (cents)</th><th scope="col">Findings</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
          + '<h2>Follow-up</h2><ul><li>Check receipt timing for billed units that lack a receipt and confirm the agreed price for flagged lines.</li>'
          + '<li>For an unmatched line, check its ID or request the missing purchase order.</li></ul>'
          + '<h2>Export mapping</h2><p>Use the same stable line ID in each export. Map ordered, received, and invoiced quantities to <code>units</code>. Map purchase order and invoice unit prices to <code>unit_cents</code>.</p>'
          + '<p><a href="/invoice-three-way-match/example">Download the synthetic request and result</a> · <a href="'
          + invoiceReviewPath + '">Book the pilot</a></p>'));
    }
  }

  app.get('/payments', c => landing(c, 'Payment methods · gptenv x402 services',
    '<p>Automated API calls use the exact x402 USDC quote returned by each endpoint. The catalog itself does not take a separate payment.</p>'
    + agent402Routing
    + sponsorLinks
    + '<h2>Other payment methods</h2>'
    + '<p>For an agreed quote or manual payment, contact <a href="mailto:jeremy@jeremycarter.ca">jeremy@jeremycarter.ca</a> before sending. Manual transfers are reviewed by a person and are not automatically verified or credited to an API request.</p>'
    + '<ul><li>ETH or another EVM coin: <code>0x8CDcbCAC0453b1e94aFf0DDB552d409fea6b7F9F</code>. Confirm the chain, asset, and amount first.</li>'
    + '<li>Bitcoin: <code>bc1q7x4n86m5u8lkekzlqjwqnx2fdjdzm0elgwuud5</code>. Confirm the amount first.</li>'
    + '<li>Interac e-Transfer or PayPal: <a href="mailto:jeremy@jeremycarter.ca">jeremy@jeremycarter.ca</a>.</li></ul>'
    + '<p>Stripe API checkout is not enabled on this catalog. Contact support for a manual quote. <a href="/">Return to the catalog</a>.</p>'));
  app.get('/', c => {
    const query = (c.req.query('q') ?? '').trim().slice(0, 160);
    logStorefront(c, 'gptenv_x402_storefront', query ? 'search' : 'home');
    const matches = query ? search(query) : entries;
    const mcpEndpoint = absolute(c, '/mcp');
    const vscodeInstall = 'vscode:mcp/install?' + encodeURIComponent(JSON.stringify({
      name: 'gptenvX402Catalog', type: 'http', url: mcpEndpoint,
    }));
    const form = '<form action="/" method="get" role="search"><label for="catalog-query">Find a service</label><br>'
      + '<input type="search" id="catalog-query" name="q" maxlength="160" size="26" value="'
      + escapeHTML(query) + '"> <button type="submit">Search</button></form>';
    const results = query
      ? '<p>' + (matches.length ? matches.length + (matches.length === 1 ? ' matching service.' : ' matching services.') : 'No matching services.')
        + ' <a href="/">Show all services</a></p>'
      : '';
    return landing(c, 'gptenv x402 services',
      '<p>Use a free worked example to check the input and output. A custom request costs 0.04 USDC on Base.</p>'
      + agent402Routing
      + form + results
      + '<p><a href="/.well-known/x402">x402 catalog</a> · <a href="mailto:jeremy@jeremycarter.ca">Support</a>'
      + (commerceKitPath ? ' · <a href="' + escapeHTML(commerceKitPath) + '">Offline commerce QA kit</a>' : '')
      + (reviewLinks ? ' · <a href="/team-reviews">Team reviews</a>' : '') + '</p>'
      + (registerCatalogMcp ? '<p>Connect to free MCP search and examples. <a href="' + escapeHTML(vscodeInstall)
        + '">Install in VS Code</a> · <a href="https://github.com/gptenv/x402-services#find-services-over-mcp">MCP setup for other clients</a></p>'
        + '<p>MCP endpoint <code>' + escapeHTML(mcpEndpoint) + '</code></p>' : '')
      + sponsorLinks + '<ul>'
      + matches.map(({ service, paths }) => '<li><a href="' + paths.root + '">' + escapeHTML(service.name)
        + '</a> — ' + escapeHTML(service.description) + '</li>').join('') + '</ul>'
      + (query ? '' : '<footer><a href="https://stunlist.com" rel="noopener">'
        + '<img src="https://stunlist.com/badge.svg" alt="StunList" width="220" height="56" loading="lazy" referrerpolicy="no-referrer">'
        + '</a></footer>'),
      query ? {'X-Robots-Tag':'noindex, follow'} : {});
  });
  const publishCatalog = async c => {
    const kit = await describeCommerceKit?.(c.req.url,c.env);
    const resources = entries.map(entry => descriptor(c, entry));
    if (kit) resources.push(kit.resource);
    return c.json({x402Version:2,name:'gptenv x402 services',resources}, address(c) ? 200 : 503);
  };
  app.get('/.well-known/x402', publishCatalog);
  app.get('/.well-known/x402.json', publishCatalog);
  app.get('/.well-known/agent.json', async c => {
    const payTo = address(c);
    if (!payTo) return c.json({error:'Payment configuration unavailable.'}, 503);
    const origin = new URL(c.req.url);
    const intents = entries.map(({service, paths}) => ({
      name: service.slug.replaceAll('-', '_'),
      description: service.description,
      endpoint: paths.paid,
      method: 'POST',
      price: {amount:Number(price), currency:'USDC', model:'per_call', network:'base'},
    }));
    const kit = await describeCommerceKit?.(c.req.url, c.env);
    if (kit) intents.push({
      name: 'commerce_kit_download',
      description: kit.resource.description,
      endpoint: kit.path,
      method: kit.resource.method,
      price: {amount:Number(kit.resource.price_usdc), currency:'USDC', model:'per_call', network:'base'},
    });
    return c.json({
      version: '1.3',
      origin: origin.hostname,
      display_name: 'gptenv x402 service catalog',
      description: 'Pay-per-call checks for data reconciliation, software releases, commerce, research and media.',
      payout_address: payTo,
      payments: {x402:{networks:[{network:'base', asset:'USDC', contract:usdc}]}},
      intents,
      extensions: {gptenv:{openapi_url:absolute(c, '/openapi.json'), x402_url:absolute(c, '/.well-known/x402')}},
    });
  });
  app.get('/openapi.json', async c => {
    const spec = openAPI(c, entries, 'gptenv x402 services',
      'Independent pay-per-call tools for operations, software, research, data and media workflows.');
    const kit = await describeCommerceKit?.(c.req.url,c.env);
    if (kit) spec.paths[kit.path] = kit.operation;
    return c.json(spec);
  });
  app.get('/.well-known/paycheck.json', c => address(c)
    ? c.json(paycheckDeclaration(address(c), entries))
    : c.json({error:'Payment configuration unavailable.'},503));
  app.get('/.well-known/agent-tools-verify.txt', c => {
    const proof = c.env?.AGENT_TOOLS_HOST_PROOF;
    return proof ? c.text(proof, 200, {'Cache-Control':'no-store'}) : c.notFound();
  });
  app.get('/.well-known/x402-trust.txt', c => {
    const proof = c.env?.X402_TRUST_PUBLIC_KEY;
    return proof ? c.text('x402-trust-verification=v1:' + proof + '\n', 200,
      {'Cache-Control':'no-store'}) : c.notFound();
  });
  app.get('/robots.txt', c => c.text('Sitemap: ' + absolute(c,'/sitemap.txt') + '\n'));
  app.get('/sitemap.txt', c => c.text(['/',...(reviewLinks ? ['/team-reviews'] : []),
    ...(mcpReviewPath ? [mcpReviewPath] : []),
    ...(invoiceReview ? [invoiceReviewPath,invoiceReportPath] : []),...(commerceKitPath ? [commerceKitPath] : []),
    ...entries.map(entry=>entry.paths.root)].map(path=>absolute(c,path)).join('\n')+'\n'));
  app.get('/:proof{[a-f0-9]+\\.txt}', c => {
    const key=c.env?.INDEXNOW_KEY;
    if (!/^[a-f0-9]{32}$/.test(key??'') || c.req.param('proof')!==key+'.txt') return c.notFound();
    return c.text(key+'\n',200,{'Cache-Control':'no-store'});
  });
  app.get('/llms.txt', c => c.text([
    '# gptenv x402 services',
    '',
    '> Each custom call costs 0.04 USDC on Base. Use the worked example to check the request and result before approving payment.',
    '',
    '- [Full x402 catalog](' + absolute(c,'/.well-known/x402') + ')',
    ...(registerCatalogMcp ? ['- [Free MCP directory](' + absolute(c, '/mcp') + ')'] : []),
    ...(reviewLinks ? ['- [Team reviews and escrow listings](' + absolute(c, '/team-reviews') + ')'] : []),
    ...(commerceKitPath ? ['- [Offline commerce QA kit](' + absolute(c,commerceKitPath) + '): ZIP download for 49 USDC on Base.'] : []),
    '- [Full OpenAPI document](' + absolute(c,'/openapi.json') + ')',
    '',
    ...entries.map(({service,paths})=>'- ['+service.name+']('+absolute(c,paths.root)+'): '+service.description),
    '',
  ].join('\n')));

  for (const entry of entries) {
    const { service, paths, result, review } = entry;
    const teamPilotLinks = service.slug === 'invoice-three-way-match' ? invoicePilotLinks
      : review ? '<section><h2>Related team review</h2><p>' + escapeHTML(review.scope)
        + '</p><p><a href="' + escapeHTML(review.details) + '">' + escapeHTML(review.title)
        + '</a> (C$1,000 direct) · <a href="' + escapeHTML(escrowPath(review))
        + '">View WURK’s USDC escrow quote</a></p></section>' : '';
    const offlineKitLink = service.slug === 'delimited-record-shape' && commerceKitPath
      ? '<p>The '
        + '<a href="' + escapeHTML(commerceKitPath) + '">Offline commerce QA kit</a> includes local checks for CSV date and price formats and inventory exports. The ZIP costs 49 USDC on Base.</p>'
      : '';
    const managedCsvLink = service.slug === 'delimited-record-shape'
      ? '<p><a href="https://wurk.fun/store/ec381eb0-c8d7-43b6-9eed-144c51f22782">Order a managed CSV import audit</a> for required fields, data types, and duplicate keys. The WURK listing gives the current price and scope.</p>'
      : '';
    const prepareRequestLink = service.slug === 'delimited-record-shape'
      ? '<p><a href="' + delimitedPrepareRequestUrl + '">Prepare a CSV or TSV file from a terminal or CI</a>. The adapter builds request JSON locally.</p>'
      : '';
    const n8nPreviewTag = n8nPreviewTags.get(service.slug);
    const workflowLink = n8nPreviewTag
      ? '<p>Using n8n? <a href="https://github.com/gptenv/' + service.slug + '/releases/tag/' + n8nPreviewTag
        + '">Download the free workflow</a> to preview a quote with the worked example.</p>'
      : service.slug === 'ci-critical-path-budget'
        ? '<p><a href="https://github.com/gptenv/ci-critical-path-budget#import-timings-from-github-actions">Import timings from GitHub Actions</a>. Prepare a request locally from a completed run.</p>'
        : '';
    function logCheckout(c, stage) {
      logStorefront(c, 'gptenv_x402_browser_checkout', stage, service.slug);
    }

    for (const path of [paths.example, paths.spec, paths.root+'/.well-known/x402']) {
      app.use(path, publicReadCors);
    }
    app.use(paths.paid, cors({ allowMethods:['POST'], allowHeaders:['Content-Type','Payment-Signature',checkoutHeader],
      exposeHeaders:['Payment-Required','Payment-Response'] }));
    app.use(paths.paid, bodyLimit({ maxSize:131072 }));
    app.get(paths.root, logVisit('service', service.slug), c => landing(c, service.name,
      '<p>' + escapeHTML(service.description) + '</p><p>Custom requests cost 0.04 USDC on Base.</p>'
      + (browserCheckoutScript ? '<p style="display:flex;flex-wrap:wrap;align-items:center;gap:.6rem 1rem">'
        + '<a style="display:inline-block;background:#07614a;color:white;padding:.55rem .85rem;border-radius:.35rem;font-weight:650" href="'
        + paths.root + '/buy?sample=1">Try the free example</a>'
        + (service.slug === 'invoice-three-way-match' ? '<a href="' + paths.root
          + '/buy#invoice-import">Prepare from spreadsheet rows</a>' : '')
        + (service.slug === 'delimited-record-shape' ? '<a href="' + paths.root
          + '/buy#delimited-import">Prepare from CSV or TSV</a>' : '')
        + '<a href="' + paths.root + '/buy">Pay with a browser wallet</a></p>' : '')
      + '<p><a href="' + paths.example + '">Download example JSON</a> · <a href="' + paths.spec
      + '">OpenAPI</a> · <a href="https://github.com/gptenv/' + service.slug + '">Source and usage</a></p>'
      + paidDeliveryLink(paidDeliveryURL(c, service, paths))
      + payapiListingLink(payapiListingURL(c, service))
      + teamPilotLinks + prepareRequestLink + workflowLink + offlineKitLink + managedCsvLink
      + '<p>POST a JSON request to <code>' + paths.paid + '</code> with an x402 V2 client.</p>'
      + '<h2>Worked example</h2><h3>Request</h3><pre>'
      + escapeHTML(JSON.stringify(service.example, null, 2)) + '</pre><h3>Result</h3><pre>'
      + escapeHTML(JSON.stringify(result, null, 2)) + '</pre>' + sponsorLinks));
    app.get(paths.example, logVisit('example', service.slug), c => c.json({ request:service.example, result }));
    if (browserCheckoutScript) {
      app.get(paths.root+'/buy', c => {
        const payTo = address(c);
        if (!payTo) return c.text('Payment configuration unavailable.',503);
        const mode = c.req.header('Sec-Fetch-Mode');
        const purpose = [c.req.header('Sec-Purpose'), c.req.header('Purpose')].join(' ');
        if (mode === 'navigate' && !/prefetch/i.test(purpose)) {
          logCheckout(c, 'browser_page');
        }
        return checkout(c,service,paths,payTo,teamPilotLinks + prepareRequestLink + workflowLink + offlineKitLink + managedCsvLink
          + payapiListingLink(payapiListingURL(c, service)), paidDeliveryURL(c, service, paths),scriptURL);
      });
    }
    app.get(paths.root + '/.well-known/x402', c => c.json({ x402Version:2,
      name:service.name, resources:[descriptor(c, entry)] }, address(c) ? 200 : 503));
    app.get(paths.spec, c => c.json(openAPI(c,[entry],service.name,service.description)));
    app.get(paths.paid, c => {
      const headers = {Allow:'POST',Vary:'Accept'};
      const preferred = accepts(c,{header:'Accept',supports:['application/json','text/html'],default:'application/json'});
      if (browserCheckoutScript && preferred==='text/html') {
        return landing(c, service.name, '<p>Use a JSON POST to get an x402 quote.</p><p><a href="'
          + paths.root + '/buy">Pay with a browser wallet</a> · <a href="' + paths.example
          + '">Worked example</a> · <a href="' + paths.spec + '">OpenAPI</a></p>', headers, 405);
      }
      return c.json({error:'Use POST with a JSON request.',
        example_url:absolute(c,paths.example),openapi_url:absolute(c,paths.spec),
        ...checkoutLinks(c, paths)},405,headers);
    });
    app.post(paths.paid, async (c, next) => {
      const payTo = address(c);
      if (!payTo) return c.json({error:'Payment configuration unavailable.'},503);
      const browser = browserCheckoutScript && c.req.header(checkoutHeader) === 'browser';
      const signed = Boolean(c.req.header('Payment-Signature'));
      if (browser || signed) {
        let request;
        try {
          request = service.schema.parse(await c.req.json());
        } catch {
          if (browser) logCheckout(c, signed ? 'signed_request_invalid' : 'quote_request_invalid');
          return c.json({error:invalidRequest},400);
        }
        if (signed) {
          try {
            c.set('result', service.run(request));
          } catch (error) {
            if (browser) logCheckout(c, 'signed_request_invalid');
            return c.json({error:error.message},400);
          }
        }
        if (browser && signed) logCheckout(c, 'signed_request_validated');
      }
      const response = await middlewareFor(payTo)(c, next);
      if (response?.status === 402 && response.headers.has('payment-required')) {
        if (browser && !signed) logCheckout(c, 'quote');
        const headers = new Headers(response.headers);
        headers.set('Content-Type','application/json; charset=utf-8');
        headers.set('Cache-Control','no-store');
        return new Response(safeBase64Decode(headers.get('payment-required')), {status:402,headers});
      }
      if (response) return response;
      if (c.res.ok && c.res.headers.has('Payment-Response')) {
        try {
          const receipt = JSON.parse(atob(c.res.headers.get('Payment-Response')));
          if (receipt.success && /^0x[a-f0-9]{64}$/i.test(receipt.transaction)) {
            console.info({event:'gptenv_x402_settlement',service:service.slug,gross_usdc:price,tx:receipt.transaction});
          }
        } catch {}
      }
    }, c => c.get('result') === undefined
      ? c.json({error:'Expected an x402 payment signature.'},400)
      : c.json(c.get('result')));
  }
  return app;
}
