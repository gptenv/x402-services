import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

const annotations = { readOnlyHint: true, openWorldHint: false };
const tokenize = text => text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
const asResult = data => ({
  structuredContent: data,
  content: [{ type: 'text', text: JSON.stringify(data) }],
});

export function registerCatalogMcp(app, entries, describe) {
  const bySlug = new Map(entries.map(entry => [entry.service.slug, entry]));
  const index = entries.map(entry => ({
    entry,
    name: new Set(tokenize(entry.service.name)),
    category: new Set(tokenize(entry.service.category)),
    description: new Set(tokenize(entry.service.description)),
  }));

  function summary(c, entry) {
    const { url, method, description, price_usdc, network, example_url, openapi_url, checkout_url, repository } = describe(c, entry);
    const { slug, name, category } = entry.service;
    return {
      slug, name, category, description, endpoint: url, method, price_usdc, network,
      example_url, openapi_url, checkout_url, repository,
    };
  }

  app.post('/mcp', bodyLimit({ maxSize: 16384 }), async c => {
    const server = new McpServer({ name: 'gptenv-x402-catalog', version: '1.0.0' }, {
      instructions: 'Search and inspect the free service directory. To buy a custom result, use the returned x402 POST endpoint or browser checkout URL.',
    });
    server.registerTool('find_services', {
      description: 'Find paid services by task, service name, or category. Search is free.',
      annotations,
      inputSchema: {
        query: z.string().trim().min(1).max(160),
        limit: z.int().min(1).max(20).default(8),
      },
    }, ({ query, limit }) => {
      const terms = [...new Set(tokenize(query))];
      const results = index.map(({ entry, name, category, description }) => {
        const weights = terms.map(term => name.has(term) ? 4 : category.has(term) ? 2 : description.has(term) ? 1 : 0);
        return {
          entry,
          matches: weights.filter(Boolean).length,
          score: weights.reduce((sum, weight) => sum + weight, 0),
        };
      }).filter(({ matches }) => matches > 0)
        .sort((a, b) => b.matches - a.matches || b.score - a.score || a.entry.service.slug.localeCompare(b.entry.service.slug));
      return asResult({
        total_matches: results.length,
        services: results.slice(0, limit).map(({ entry }) => summary(c, entry)),
      });
    });

    server.registerTool('get_service', {
      description: 'Get the exact request schema, worked example, and purchase links for one service. Inspection is free.',
      annotations,
      inputSchema: { slug: z.string().trim().min(1).max(100) },
    }, ({ slug }) => {
      const entry = bySlug.get(slug);
      if (!entry) return { isError: true, content: [{ type: 'text', text: 'Unknown service slug. Use find_services to find matching slugs.' }] };
      return asResult({
        ...summary(c, entry),
        input_schema: entry.input,
        example: { request: entry.service.example, result: entry.result },
      });
    });

    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    try {
      await server.connect(transport);
      return await transport.handleRequest(c.req.raw);
    } finally {
      await server.close();
    }
  });
  app.get('/mcp', c => c.text('Use POST with an MCP Streamable HTTP client.', 405, { Allow: 'POST' }));
}
