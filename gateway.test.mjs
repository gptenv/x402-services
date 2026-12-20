import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { decodePaymentRequiredHeader } from '@x402/core/http';
import { createApp } from './gateway.mjs';
import { services } from './catalog.mjs';
import { teamReviews } from './team-reviews.mjs';

const origin = 'https://catalog.test';
const recipient = '0x' + '1'.repeat(40);
const env = {PAY_TO:recipient};

test('production Worker config has a valid payout address', async () => {
  const config = JSON.parse(await readFile(new URL('./wrangler.jsonc', import.meta.url), 'utf8'));
  assert.match(config.vars?.PAY_TO ?? '', /^0x[0-9a-f]{40}$/i);
});

test('team review escrow links redirect to fixed listings and count browser handoffs', async t => {
  const app = createApp(services, { teamReviews });
  const records = [];
  t.mock.method(console, 'info', event => records.push(event));
  const index = await (await app.request(origin + '/team-reviews', {}, env)).text();
  const invoice = await (await app.request(origin + '/invoice-three-way-match/team-review', {}, env)).text();
  const slug = 'invoice-three-way-match';
  const path = '/team-reviews/' + slug + '/escrow';
  for (const review of teamReviews) {
    const escrowPath = '/team-reviews/' + review.slug + '/escrow';
    assert(index.includes('href="' + escrowPath + '"'));
    const link = await app.request(origin + escrowPath, {}, env);
    assert.equal(link.headers.get('Location'), review.escrow);
    if (review.catalogSlug) {
      const page = await (await app.request(origin + '/' + review.catalogSlug, {}, env)).text();
      assert(page.includes('href="' + escrowPath + '"'), review.catalogSlug);
    }
  }
  assert(invoice.includes('href="' + path + '"'));
  const destination = 'https://wurk.fun/store/358b55d0-f9ea-4bf3-b771-d9cbe928c481';
  const headers = { 'Sec-Fetch-Mode':'navigate', Referer:'https://the402.dev/e/sample?private=1' };
  const redirect = await app.request(origin + path + '?next=https://example.invalid/', {headers}, env);
  assert.equal(redirect.status, 302);
  assert.equal(redirect.headers.get('Location'), destination);
  assert.equal(redirect.headers.get('Cache-Control'), 'no-store');
  assert.equal((await app.request(origin + path, {headers:{...headers, 'Sec-Purpose':'prefetch'}}, env)).status, 302);
  assert.equal((await app.request(origin + path, {headers:{...headers, 'User-Agent':'gptenv-x402-Operations/1.0'}}, env)).status, 302);
  assert.equal((await app.request(origin + '/team-reviews/unknown/escrow', {headers}, env)).status, 404);
  assert.deepEqual(records, [{event:'gptenv_x402_storefront', stage:'team_review_escrow', source:'the402', service:slug}]);
});

test('the existing MCP release review has a public booking page and escrow route', async () => {
  const app = createApp(services, { teamReviews });
  const review = teamReviews.find(offer => offer.slug === 'mcp-release-review');
  assert.equal(review.escrow, 'https://wurk.fun/store/8a53e254-199f-482a-852e-6859adc88f5c');
  const path = new URL(review.details).pathname;
  const page = await app.request(origin + path, {}, env);
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /C\$1,000/);
  assert.match(html, /mailto:jeremy@jeremycarter\.ca/);
  assert.match(html, /href="\/team-reviews\/mcp-release-review\/escrow"/);
  assert.match(html, /https:\/\/agentlancer\.io\/services\/413/);
  const sitemap = await (await app.request(origin + '/sitemap.txt', {}, env)).text();
  assert(sitemap.includes(origin + path + '\n'));
});

test('storefront records bounded referral labels and excludes operations probes', async t => {
  const app = createApp([services[0]], {browserCheckoutScript:'/* bundled checkout */'});
  const records = [];
  t.mock.method(console, 'info', event => records.push(event));
  const source = { 'Sec-Fetch-Mode':'navigate', Referer:'https://www.x402scan.com/server/private-id?query=private' };
  const slug = services[0].slug;

  assert.equal((await app.request(origin + '/?q=private', {headers:source}, env)).status, 200);
  for (const referral of ['https://allmcps.com/mcp/private?ignored=1', 'https://www.stunlist.com/listing/private?ignored=2']) {
    assert.equal((await app.request(origin + '/', {
      headers:{ ...source, Referer:referral },
    }, env)).status, 200);
  }
  assert.equal((await app.request(origin + '/' + slug + '/example', {
    headers:{ ...source, Referer:origin + '/' + slug },
  }, env)).status, 200);
  const checkout = origin + '/' + slug + '/buy';
  assert.equal((await app.request(checkout, { headers:{ Referer:'not a URL' } }, env)).status, 200);
  for (const header of ['Sec-Purpose', 'Purpose']) {
    assert.equal((await app.request(checkout, {
      headers:{ ...source, [header]:'prefetch' },
    }, env)).status, 200);
  }
  assert.equal((await app.request(checkout, {
    headers:{ 'Sec-Fetch-Mode':'navigate', Referer:'not a URL' },
  }, env)).status, 200);
  assert.equal((await app.request(origin + '/', {headers:{...source, 'User-Agent':'gptenv-x402-Operations/1.0'}}, env)).status, 200);
  assert.equal((await app.request(origin + '/', {headers:{Referer:source.Referer}}, env)).status, 200);

  assert.equal((await app.request(origin + '/' + slug + '/v1/check', {
    method:'POST', headers:{'Content-Type':'application/json', 'X-Gptenv-Checkout':'browser'},
    body:'{}',
  }, env)).status, 400);

  assert.deepEqual(records, [
    {event:'gptenv_x402_storefront', stage:'search', source:'x402scan'},
    {event:'gptenv_x402_storefront', stage:'home', source:'allmcps'},
    {event:'gptenv_x402_storefront', stage:'home', source:'stunlist'},
    {event:'gptenv_x402_storefront', stage:'example', source:'internal', service:slug},
    {event:'gptenv_x402_browser_checkout', stage:'browser_page', source:'unknown', service:slug},
    {event:'gptenv_x402_browser_checkout', stage:'quote_request_invalid', source:'unknown', service:slug},
  ]);
});

test('hosted checkout binds the exact example, price and paid route', async () => {
  const service = services[0];
  const path = '/' + service.slug;
  const app = createApp([service], {browserCheckoutScript:'/* bundled checkout */'});
  const landing = await app.request(origin + path, {}, env);
  const page = await landing.text();
  assert.match(page, /Pay with a browser wallet/);
  assert(page.indexOf('Try the free example') < page.indexOf('Download example JSON'));
  assert.match(page, /<h3>Request<\/h3><pre>/);
  assert(page.includes('href="' + path + '/buy?sample=1"'));
  const checkout = await app.request(origin + path + '/buy', {}, env);
  assert.equal(checkout.status, 200);
  assert.equal(checkout.headers.get('Cache-Control'), 'no-store');
  assert.match(checkout.headers.get('Content-Security-Policy'), /connect-src 'self'/);
  const html = await checkout.text();
  assert.ok(html.includes('Browser payment requires an Ethereum wallet with USDC on Base.'));
  assert.ok(html.includes('href="https://github.com/gptenv/x402-services#agentcash-cli">Command-line payment guide</a>'));
  assert(html.includes('data-endpoint="' + origin + path + '/v1/check"'));
  assert(html.includes('data-example="' + origin + path + '/example"'));
  assert(html.includes('data-amount="40000"'));
  assert.match(html, /><\/textarea>/);
  assert(html.indexOf('id="check-quote"') < html.indexOf('id="comparison-request"'));
  const sample = await app.request(origin + path + '/buy?sample=1', {}, env);
  assert.equal(sample.status, 200);
  const sampleHTML = await sample.text();
  assert.match(sampleHTML, /&#39;|&quot;/);
  assert.match(sampleHTML, /The free example is loaded/);
  assert.match(sampleHTML, /id="check-quote" type="button" disabled/);
  assert.match(sampleHTML, /id="pay-for-comparison" type="button" disabled/);
  assert.equal((await app.request(origin + path + '/buy')).status, 503);
  const example = await (await app.request(origin + path + '/.well-known/x402', {}, env)).json();
  assert.equal(example.resources[0].checkout_url, origin + path + '/buy');
  assert.equal(example.resources[0].example_checkout_url, origin + path + '/buy?sample=1');
  const browser = await app.request(origin + path + '/v1/check', {headers:{Accept:'text/html'}}, env);
  assert.equal(browser.status,405);
  assert.equal(browser.headers.get('Allow'),'POST');
  assert.match(await browser.text(), /Pay with a browser wallet/);
  const api = await app.request(origin + path + '/v1/check', {headers:{Accept:'application/json'}}, env);
  assert.equal(api.status,405);
  const recovery = await api.json();
  assert.equal(recovery.checkout_url,origin + path + '/buy');
  assert.equal(recovery.example_checkout_url,origin + path + '/buy?sample=1');
});

for (const service of services) {
  test(service.slug + ' produces its independently specified example result', () => {
    assert.deepEqual(service.run(service.schema.parse(service.example)), service.expected);
  });
}

test('each operating route publishes and quotes the correct canonical payment', async t => {
  t.mock.method(globalThis, 'fetch', async url => {
    const target = new URL(url);
    assert.equal(target.pathname, '/supported');
    return Response.json({kinds:[{x402Version:2,scheme:'exact',network:'eip155:8453'}],extensions:[],signers:{}});
  });
  const app = createApp(services);
  const catalog = await (await app.request(origin+'/.well-known/x402',{},env)).json();
  assert.equal(catalog.resources.length,services.length);
  assert.equal(new Set(catalog.resources.map(entry=>entry.url)).size,services.length);
  for (const [i, service] of services.entries()) {
    const entry = catalog.resources[i];
    const example = await (await app.request(entry.example_url,{},env)).json();
    assert.deepEqual(example,{request:service.example,result:service.expected});
    const response = await app.request(entry.url,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(entry.probe_body)},env);
    assert.equal(response.status,402,service.slug);
    const quote = decodePaymentRequiredHeader(response.headers.get('payment-required'));
    assert.equal(quote.resource.url,entry.url);
    assert.deepEqual((await response.json()).extensions.bazaar.info.input.body, service.example, service.slug);
    assert.equal(quote.accepts[0].payTo,recipient);
    assert.equal(quote.accepts[0].network,'eip155:8453');
    assert.equal(quote.accepts[0].amount,'40000');
    assert.equal(entry.accepts[0].asset.toLowerCase(),quote.accepts[0].asset.toLowerCase());
    const invalid = await app.request(entry.url,{method:'POST',
      headers:{'Content-Type':'application/json','Payment-Signature':'malformed'},
      body:'{}'},env);
    assert.equal(invalid.status,400,service.slug);
  }
  assert.equal((await app.request(catalog.resources[0].url,{method:'POST'},{})).status,503);
});

test('valid signed work is returned only after a successful simulated settlement', async t => {
  const {x402Client} = await import('@x402/core/client');
  const {encodePaymentSignatureHeader,decodePaymentResponseHeader} = await import('@x402/core/http');
  const {ExactEvmScheme} = await import('@x402/evm/exact/client');
  const {generatePrivateKey,privateKeyToAccount} = await import('viem/accounts');
  const buyer = privateKeyToAccount(generatePrivateKey());
  const client = new x402Client().register('eip155:8453',new ExactEvmScheme(buyer));
  const app = createApp(services);
  const service = services[0];
  const endpoint = origin+'/'+service.slug+'/v1/check';
  const tx = '0x'+'2'.repeat(64);
  let settled = false;
  t.mock.method(console,'info',()=>{});
  t.mock.method(globalThis,'fetch',async (url,options) => {
    const path = new URL(url).pathname;
    if(path==='/supported') return Response.json({kinds:[{x402Version:2,scheme:'exact',network:'eip155:8453'}],extensions:[],signers:{}});
    const {paymentRequirements} = JSON.parse(options.body);
    assert.equal(paymentRequirements.payTo,recipient);
    assert.equal(paymentRequirements.amount,'40000');
    if(path==='/verify') return Response.json({isValid:true,payer:buyer.address});
    assert.equal(path,'/settle');
    settled = true;
    return Response.json({success:true,transaction:tx,network:'eip155:8453',payer:buyer.address});
  });
  const headers = {'Content-Type':'application/json'};
  const body = JSON.stringify(service.example);
  const quoteResponse = await app.request(endpoint,{method:'POST',headers,body},env);
  const quote = decodePaymentRequiredHeader(quoteResponse.headers.get('Payment-Required'));
  const payload = await client.createPaymentPayload(quote);
  const response = await app.request(endpoint,{method:'POST',
    headers:{...headers,'Payment-Signature':encodePaymentSignatureHeader(payload)},body},env);
  assert.equal(response.status,200);
  assert(settled);
  assert.equal(decodePaymentResponseHeader(response.headers.get('Payment-Response')).transaction,tx);
  assert.deepEqual(await response.json(),service.expected);
});

test('one facilitator initialization serves all routes on the same payout address', async t => {
  let supportRequests = 0;
  t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(new URL(url).pathname, '/supported');
    supportRequests++;
    return Response.json({kinds:[{x402Version:2,scheme:'exact',network:'eip155:8453'}],extensions:[],signers:{}});
  });
  const app = createApp(services.slice(0,3));
  for (const service of services.slice(0,3)) {
    const response = await app.request(origin+'/'+service.slug+'/v1/check',
      {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(service.example)},env);
    assert.equal(response.status,402);
  }
  assert.equal(supportRequests,1);
});

test('browser checkout rejects a schema mismatch before asking for a payment', async t => {
  t.mock.method(console, 'info', () => {});
  let facilitatorCalls = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    facilitatorCalls++;
    return Response.json({kinds:[{x402Version:2,scheme:'exact',network:'eip155:8453'}],extensions:[],signers:{}});
  });
  const service = services[0];
  const app = createApp([service], {browserCheckoutScript:'/* bundled checkout */'});
  const endpoint = origin + '/' + service.slug + '/v1/check';
  const plain = {'Content-Type':'application/json'};
  const checkout = {...plain, 'X-Gptenv-Checkout':'browser'};
  for (const body of ['{}', '{']) {
    const invalid = await app.request(endpoint,{method:'POST',headers:checkout,body},env);
    assert.equal(invalid.status,400);
    assert.equal(invalid.headers.has('Payment-Required'),false);
    assert.equal((await invalid.json()).error,'Request does not match the OpenAPI input schema.');
  }
  assert.equal(facilitatorCalls,0);

  const quote = await app.request(endpoint,{method:'POST',headers:checkout,body:JSON.stringify(service.example)},env);
  assert.equal(quote.status,402);
  assert.equal(decodePaymentRequiredHeader(quote.headers.get('Payment-Required')).accepts[0].payTo,recipient);

  const page = await app.request(origin + '/' + service.slug + '/buy', {}, env);
  const scriptURL = (await page.text()).match(/src="(\/assets\/browser-buyer\.js\?v=[0-9a-f]{16})"/)?.[1];
  assert.ok(scriptURL);
  const script = await app.request(origin + scriptURL, {}, env);
  assert.equal(script.headers.get('Cache-Control'),'no-cache');
  assert.equal(await script.text(),'/* bundled checkout */');

  const discovery = await app.request(endpoint,{method:'POST',headers:plain,body:'{}'},env);
  assert.equal(discovery.status,402);
  assert.equal(facilitatorCalls,1);
});

test('cross-origin buyers can read public discovery, examples and OpenAPI', async () => {
  const app = createApp([services[0]]);
  const slug = services[0].slug;
  const buyer = 'https://buyer.test';
  for (const path of ['/.well-known/x402', '/openapi.json', '/llms.txt',
    '/' + slug + '/example', '/' + slug + '/openapi.json', '/' + slug + '/.well-known/x402']) {
    const response = await app.request(origin + path, {headers:{Origin:buyer}}, env);
    assert.equal(response.status,200,path);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'),'*',path);
  }
  const preflight = await app.request(origin + '/' + slug + '/v1/check', {method:'OPTIONS',headers:{
    Origin:buyer, 'Access-Control-Request-Method':'POST',
    'Access-Control-Request-Headers':'content-type,payment-signature',
  }}, env);
  assert.equal(preflight.status,204);
  assert.match(preflight.headers.get('Access-Control-Allow-Methods'), /POST/);
});

test('storefront search ranks the matching service and preserves escaped queries', async () => {
  const app = createApp(services);
  const root = await app.request(origin + '/');
  assert.match(await root.text(), /name="q"/);
  const search = await app.request(origin + '/?q=invoice%20purchase%20order');
  assert.equal(search.status,200);
  const html = await search.text();
  const first = html.match(/<ul><li><a href="([^"]+)"/)?.[1];
  assert.equal(first,'/invoice-three-way-match');
  assert.equal(html.includes('/animation-exposure-sheet'),false);

  const query = '<img src=x onerror=alert(1)>';
  const empty = await app.request(origin + '/?q=' + encodeURIComponent(query));
  const safe = await empty.text();
  assert.equal(safe.includes(query),false);
  assert.match(safe,/value="&lt;img src=x onerror=alert\(1\)&gt;"/);
  const missing = await app.request(origin + '/?q=zzzznomatch');
  assert.match(await missing.text(),/No matching services/);
});


test('CSV preflight buyers can reach the offline kit and managed audit from the field-count service', async () => {
  const browserCheckoutScript = '/* test */';
  const app = createApp(services, {browserCheckoutScript, commerceKitPath:'/commerce-kit'});
  const search = await app.request(origin + '/?q=csv+preflight');
  assert.match(await search.text(), /<li><a href="\/delimited-record-shape">/);

  for (const path of ['/delimited-record-shape', '/delimited-record-shape/buy?sample=1']) {
    const response = await app.request(origin + path, {}, env);
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /<a href="\/commerce-kit">Offline commerce QA kit<\/a>/);
    assert.match(html, /49 USDC on Base/);
    assert.ok(html.includes("https://github.com/gptenv/delimited-record-shape/releases/tag/n8n-preview-v1"));
    assert.match(html, /href="https:\/\/github\.com\/gptenv\/delimited-record-shape#prepare-a-file-from-a-terminal-or-ci"/);
    assert.match(html, /local checks for CSV date and price formats and inventory exports/);
    assert.match(html, /href="https:\/\/wurk\.fun\/store\/ec381eb0-c8d7-43b6-9eed-144c51f22782">Order a managed CSV import audit<\/a>/);
    assert.match(html, /required fields, data types, and duplicate keys/);
    if (path.includes('/buy')) {
      assert.match(html, /<details id="delimited-import">/);
      assert.match(html, /<label for="delimited-content">/);
      assert.match(html, /<label for="delimited-separator">/);
      assert.match(html, /<label for="delimited-columns">/);
    } else {
      assert.match(html, /href="\/delimited-record-shape\/buy#delimited-import"/);
    }
  }

  const other = await app.request(origin + '/animation-exposure-sheet', {}, env);
  assert.doesNotMatch(await other.text(), /Offline commerce QA kit|Order a managed CSV import audit/);
  const noKit = createApp(services, {browserCheckoutScript});
  const page = await noKit.request(origin + '/delimited-record-shape', {}, env);
  const html = await page.text();
  assert.doesNotMatch(html, /Offline commerce QA kit/);
  assert.match(html, /Order a managed CSV import audit/);
});

test('links the GitHub Actions importer from the CI budget service and checkout', async () => {
  const app = createApp(services, { browserCheckoutScript: '/* test */' });
  const guide = /href="https:\/\/github\.com\/gptenv\/ci-critical-path-budget#import-timings-from-github-actions"/;
  for (const path of ['/ci-critical-path-budget', '/ci-critical-path-budget/buy']) {
    const response = await app.request(origin + path, {}, env);
    assert.equal(response.status, 200);
    assert.match(await response.text(), guide);
  }
  const unrelated = await app.request(origin + '/animation-exposure-sheet/buy', {}, env);
  assert.doesNotMatch(await unrelated.text(), guide);
});

test('links each n8n workflow from its service and checkout', async () => {
  const app = createApp(services, { browserCheckoutScript: '/* test */' });
  const tags = new Map([
    ['invoice-three-way-match', 'n8n-invoice-preview-v1'],
    ['delimited-record-shape', 'n8n-preview-v1'],
  ]);
  for (const [slug, tag] of tags) {
    const link = `href="https://github.com/gptenv/${slug}/releases/tag/${tag}"`;
    for (const suffix of ['', '/buy']) {
      const response = await app.request(origin + '/' + slug + suffix, {}, env);
      assert.equal(response.status, 200);
      assert.ok((await response.text()).includes(link), slug + suffix);
    }
  }
  const other = await app.request(origin + '/animation-exposure-sheet/buy', {}, env);
  assert.doesNotMatch(await other.text(), /n8n-(?:invoice-)?preview-v1/);
});
