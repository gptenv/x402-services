import assert from 'node:assert/strict';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { services } from './catalog.mjs';
import { registerCatalogMcp } from './catalog-mcp.mjs';
import { createApp } from './gateway.mjs';
import { teamReviews } from './team-reviews.mjs';

const origin = 'https://gptenv-x402-catalog.defcronyke.workers.dev';
const slug = 'invoice-three-way-match';
const env = { PAY_TO: '0x' + '1'.repeat(40) };

test('MCP clients can discover services and inspect the canonical example without payment', async () => {
  const app = createApp(services, { browserCheckoutScript: '/* test */', registerCatalogMcp, teamReviews,
    commerceKitPath: '/commerce-kit' });
  const client = new Client({ name: 'catalog-test', version: '1.0.0' });
  const transport = new StreamableHTTPClientTransport(new URL('/mcp', origin), {
    fetch: (input, init) => app.fetch(new Request(input, init), env),
  });

  await client.connect(transport);
  try {
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map(tool => tool.name), ['find_services', 'get_service', 'get_commerce_kit', 'list_team_reviews']);
    assert(tools.every(tool => tool.annotations.readOnlyHint));
    const kit = await client.callTool({name:'get_commerce_kit',arguments:{}});
    assert.equal(kit.structuredContent.price_usdc,'49.00');
    assert.equal(new URL(kit.structuredContent.example_url).pathname, '/commerce-kit/example');
    assert.equal(kit.structuredContent.shieldz_url,'https://shieldz.cash/unlock/AF6Xu2uRdZeAy5FP6852');
    assert.equal(kit.structuredContent.method,'GET');
    assert.equal(kit.structuredContent.endpoint,origin + '/commerce-kit/v1/download');
    assert.equal(kit.structuredContent.pay_to,env.PAY_TO);
    assert.match(kit.structuredContent.sha256,/^[a-f0-9]{64}$/);

    const reviews = await client.callTool({ name: 'list_team_reviews', arguments: {} });
    assert.equal(reviews.structuredContent.reviews_url, origin + '/team-reviews');
    assert.deepEqual(reviews.structuredContent.reviews, teamReviews.map(review => ({
      ...(review.catalogSlug && { catalog_slug: review.catalogSlug }), title: review.title, scope: review.scope,
      url: review.details, price_cad: 1000, escrow_url: review.escrow,
    })));

    const parityReview = reviews.structuredContent.reviews.find(review => review.title === 'Storefront and agent catalogue QA');
    assert.equal(parityReview.url, 'https://extension-release-review.defcronyke.workers.dev/#storefront-catalogue-qa');
    assert.equal(parityReview.escrow_url, 'https://wurk.fun/store/875a92cf-3e07-4266-a8cb-b4cb0e88ae97');

    const search = await client.callTool({ name: 'find_services', arguments: { query: 'invoice purchase order', limit: 3 } });
    assert.equal(search.structuredContent.services[0].slug, slug);
    assert.equal(search.structuredContent.services[0].example_checkout_url, origin + '/' + slug + '/buy?sample=1');
    assert(search.structuredContent.services.length <= 3);
    const empty = await client.callTool({ name: 'find_services', arguments: { query: 'zzzznomatch' } });
    assert.deepEqual(empty.structuredContent.services, []);

    const details = await client.callTool({ name: 'get_service', arguments: { slug } });
    const service = details.structuredContent;
    const expected = services.find(entry => entry.slug === slug);
    assert.equal(service.method, 'POST');
    assert.equal(service.endpoint, origin + '/' + slug + '/v1/check');
    assert.equal(service.checkout_url, origin + '/' + slug + '/buy');
    assert.equal(service.example_checkout_url, service.checkout_url + '?sample=1');
    assert.equal(service.price_usdc, '0.04');
    assert.equal(service.network, 'eip155:8453');
    const receipt = new URL(service.http_paid_verification_url);
    assert.equal(receipt.origin + receipt.pathname, 'https://lumierepaycheck.org/v1/test-receipts');
    assert.equal(receipt.searchParams.get('id'), 'rcpt_ba7517b34d544ed6a20c');
    assert.equal(receipt.searchParams.get('url'), service.endpoint);
    const discovery = await (await app.request(origin + '/.well-known/x402', {}, env)).json();
    const resource = discovery.resources.find(item => item.url === service.endpoint);
    const payapiListing = 'https://payapi.market/api/invoice-three-way-match';
    assert.equal(service.payapi_listing_url, payapiListing);
    assert.equal(resource.payapi_listing_url, payapiListing);
    assert.equal(discovery.resources.find(item => item.url.includes('/animation-exposure-sheet/')).payapi_listing_url, undefined);
    assert.equal(resource.example_checkout_url, service.example_checkout_url);
    assert.equal(resource.http_paid_verification_url, receipt.href);
    assert.equal(discovery.resources.find(item => item.url.includes('/animation-exposure-sheet/')).http_paid_verification_url, undefined);
    const delimitedSlug = 'delimited-record-shape';
    const delimited = (await client.callTool({ name: 'get_service', arguments: { slug: delimitedSlug } })).structuredContent;
    const prepareRequestUrl = 'https://github.com/gptenv/delimited-record-shape#prepare-a-file-from-a-terminal-or-ci';
    assert.equal(delimited.prepare_request_url, prepareRequestUrl);
    assert.equal(discovery.resources.find(item => item.url === delimited.endpoint).prepare_request_url, prepareRequestUrl);
    assert.equal(service.prepare_request_url, undefined);
    const delimitedReceipt = new URL(receipt.origin + receipt.pathname);
    delimitedReceipt.searchParams.set('id', 'rcpt_d112fe6dd6b54f1b99b2');
    delimitedReceipt.searchParams.set('url', origin + '/' + delimitedSlug + '/v1/check');
    assert.equal(delimited.http_paid_verification_url, delimitedReceipt.href);
    assert.equal(discovery.resources.find(item => item.url === delimited.endpoint).http_paid_verification_url,
      delimitedReceipt.href);
    assert.deepEqual(service.example.request, expected.example);
    assert.deepEqual(service.example.result, expected.expected);
    assert.equal(service.team_review.price_cad, 1000);
    assert.equal(service.team_review.escrow_url, 'https://wurk.fun/store/358b55d0-f9ea-4bf3-b771-d9cbe928c481');
    assert.equal(discovery.resources.find(item => item.url === service.endpoint).team_review.escrow_url,
      service.team_review.escrow_url);
    assert(service.team_review.url.endsWith('/invoice-three-way-match/team-review'));
    const sampleReport = new URL(service.team_review.url).pathname + '/example';
    const sample = await app.request(origin + sampleReport, {}, env);
    assert.equal(sample.status, 200);
    const report = await sample.text();
    assert.match(report, /Reconciliation findings by invoice line/);
    assert.match(report, /<td>10<\/td><td>Billed before receipt, Unit price differs/);
    assert.match(report, /Missing order line, Billed before receipt/);
    const pilotLink = 'href="' + service.team_review.url + '"';
    const reportLink = 'href="' + sampleReport + '"';
    const escrowLink = 'href="/team-reviews/invoice-three-way-match/escrow"';
    for (const path of ['/invoice-three-way-match', '/invoice-three-way-match/buy?sample=1']) {
      const page = await app.request(origin + path, {}, env);
      assert.equal(page.status, 200);
      const html = await page.text();
      assert.ok(html.includes(pilotLink));
      assert.ok(html.includes(reportLink));
      assert.ok(html.includes(escrowLink));
      assert.ok(html.includes(payapiListing));
      assert.ok(html.includes(receipt.href.replaceAll('&', '&amp;')));
      const request = html.search(/<h2>Worked example|id="comparison-request"/);
      assert.ok(request > html.indexOf(pilotLink));
      assert.ok(request > html.indexOf(reportLink));
    }

    for (const review of teamReviews.filter(entry => entry.catalogSlug)) {
      const match = await client.callTool({ name: 'get_service', arguments: { slug: review.catalogSlug } });
      assert.deepEqual(match.structuredContent.team_review, {
        title: review.title, scope: review.scope, url: review.details, price_cad: 1000, escrow_url: review.escrow,
      });
      for (const suffix of ['', '/buy?sample=1']) {
        const page = await app.request(origin + '/' + review.catalogSlug + suffix, {}, env);
        assert.equal(page.status, 200);
        const html = await page.text();
        const request = html.search(/<h2>Worked example|id="comparison-request"/);
        const escrowPath = '/team-reviews/' + review.slug + '/escrow';
        for (const url of [review.details, escrowPath]) {
          const button = html.indexOf('href="' + url + '"');
          assert.ok(button >= 0 && button < request, review.title + ' ' + suffix + ' ' + url);
        }
      }
    }

    const payoutSearch = await client.callTool({ name: 'find_services', arguments: { query: 'Base USDC payout reconciliation', limit: 3 } });
    assert.equal(payoutSearch.structuredContent.services[0].slug, 'stablecoin-payout-reconciler');
    const payout = await client.callTool({ name: 'get_service', arguments: { slug: 'stablecoin-payout-reconciler' } });
    assert.equal(payout.structuredContent.endpoint, 'https://stablecoin-payout-reconciler.defcronyke.workers.dev/v1/reconcile');
    assert.equal(payout.structuredContent.price_usdc, '0.04');
    assert.equal(payout.structuredContent.mcp_url, origin + '/reconciler/mcp');

    const missing = await client.callTool({ name: 'get_service', arguments: { slug: 'missing' } });
    assert.equal(missing.isError, true);
    const archive = await client.callTool({ name: 'get_service', arguments: { slug: 'archive-custody-replay' } });
    const archiveReview = archive.structuredContent.team_review;
    assert.equal(archiveReview?.url, 'https://extension-release-review.defcronyke.workers.dev/#archive-replay-qa');
    assert.equal(archiveReview.escrow_url, 'https://wurk.fun/store/2ed0c9cb-261e-48c4-a0df-1864b4f5c93e');
    assert.equal(archiveReview.price_cad, 1000);
    assert.deepEqual(discovery.resources.find(item => item.url === archive.structuredContent.endpoint).team_review,
      archiveReview);
    const unrelated = await client.callTool({ name: 'get_service', arguments: { slug: 'animation-exposure-sheet' } });
    assert.equal(unrelated.structuredContent.team_review, undefined);
    assert.equal((await app.request(origin + '/mcp')).status, 405);
  } finally {
    await client.close();
  }
});
