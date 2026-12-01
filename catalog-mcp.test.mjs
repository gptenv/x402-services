import assert from 'node:assert/strict';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { services } from './catalog.mjs';
import { registerCatalogMcp } from './catalog-mcp.mjs';
import { createApp } from './gateway.mjs';

const origin = 'https://catalog.test';
const slug = 'invoice-three-way-match';
const env = { PAY_TO: '0x' + '1'.repeat(40) };

test('MCP clients can discover services and inspect the canonical example without payment', async () => {
  const app = createApp(services, { browserCheckoutScript: '/* test */', registerCatalogMcp });
  const client = new Client({ name: 'catalog-test', version: '1.0.0' });
  const transport = new StreamableHTTPClientTransport(new URL('/mcp', origin), {
    fetch: (input, init) => app.fetch(new Request(input, init), env),
  });

  await client.connect(transport);
  try {
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map(tool => tool.name), ['find_services', 'get_service']);
    assert(tools.every(tool => tool.annotations.readOnlyHint));

    const search = await client.callTool({ name: 'find_services', arguments: { query: 'invoice purchase order', limit: 3 } });
    assert.equal(search.structuredContent.services[0].slug, slug);
    assert(search.structuredContent.services.length <= 3);
    const empty = await client.callTool({ name: 'find_services', arguments: { query: 'zzzznomatch' } });
    assert.deepEqual(empty.structuredContent.services, []);

    const details = await client.callTool({ name: 'get_service', arguments: { slug } });
    const service = details.structuredContent;
    const expected = services.find(entry => entry.slug === slug);
    assert.equal(service.method, 'POST');
    assert.equal(service.endpoint, origin + '/' + slug + '/v1/check');
    assert.equal(service.checkout_url, origin + '/' + slug + '/buy');
    assert.equal(service.price_usdc, '0.04');
    assert.equal(service.network, 'eip155:8453');
    assert.deepEqual(service.example.request, expected.example);
    assert.deepEqual(service.example.result, expected.expected);

    const missing = await client.callTool({ name: 'get_service', arguments: { slug: 'missing' } });
    assert.equal(missing.isError, true);
    assert.equal((await app.request(origin + '/mcp')).status, 405);
  } finally {
    await client.close();
  }
});
