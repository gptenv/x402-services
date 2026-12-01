import assert from 'node:assert/strict';

const catalog = new URL('https://gptenv-x402-catalog.defcronyke.workers.dev');
const discoveryUrl = new URL('/.well-known/x402', catalog);
const marketplaceUrl = new URL('https://the402.dev/api/listings');
marketplaceUrl.searchParams.set('q', catalog.hostname);
marketplaceUrl.searchParams.set('limit', '100');

async function readJson(url) {
  const response = await fetch(url, {signal: AbortSignal.timeout(15000)});
  assert.equal(response.status, 200, url.href);
  return response.json();
}

const [discovery, firstPage] = await Promise.all([
  readJson(discoveryUrl), readJson(marketplaceUrl),
]);
assert(Array.isArray(discovery.resources) && discovery.resources.length > 0);
assert(Number.isSafeInteger(firstPage.total) && firstPage.total >= 0);
assert(Number.isSafeInteger(firstPage.limit) && firstPage.limit > 0);

const pages = [firstPage];
for (let offset = firstPage.limit; offset < firstPage.total; offset += firstPage.limit) {
  const next = new URL(marketplaceUrl);
  next.searchParams.set('offset', String(offset));
  const page = await readJson(next);
  assert.equal(page.total, firstPage.total, 'Marketplace index changed during pagination');
  assert.equal(page.offset, offset, 'Marketplace returned an unexpected page');
  pages.push(page);
}
const indexed = pages.flatMap(page => page.items);
assert.equal(indexed.length, firstPage.total, 'Incomplete marketplace index');

const byResource = Map.groupBy(indexed, item => item.resource);
const expected = new Set(discovery.resources.map(resource => resource.url));
assert.equal(expected.size, discovery.resources.length, 'Catalog contains duplicate URLs');
const payable = [];
const missing = [];
const mismatched = [];
for (const resource of discovery.resources) {
  const base = resource.accepts.find(option => option.network === 'eip155:8453');
  assert.ok(base, 'Missing Base quote for ' + resource.url);
  const rows = byResource.get(resource.url) ?? [];
  if (rows.some(row => row.method_used === resource.method
    && row.verdict === 'payable' && row.network === 'base'
    && String(row.price_atomic) === String(base.amount)
    && row.pay_to?.toLowerCase() === base.payTo.toLowerCase())) {
    payable.push(resource);
  } else if (rows.length) {
    mismatched.push(resource.url);
  } else {
    missing.push(resource.url);
  }
}

console.log(JSON.stringify({
  checked_at: new Date().toISOString(),
  catalog_resources: expected.size,
  exact_payable_checks: payable.filter(resource => resource.method === 'POST').length,
  exact_payable_downloads: payable.filter(resource => resource.method === 'GET').length,
  missing,
  mismatched,
  additional: [...byResource.keys()].filter(url => !expected.has(url)),
}, null, 2));
