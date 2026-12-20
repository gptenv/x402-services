import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';
import { kitOffer } from './commerce-kit/app.mjs';

const annotations = { readOnlyHint: true, openWorldHint: false };
const asResult = data => ({
  structuredContent: data,
  content: [{ type: 'text', text: JSON.stringify(data) }],
});

const externalReconciler = {
  slug: 'stablecoin-payout-reconciler',
  name: 'Stablecoin Payout Reconciler',
  category: 'payments',
  description: 'Compare expected Base USDC payouts against supplied transaction receipt logs.',
  endpoint: 'https://stablecoin-payout-reconciler.defcronyke.workers.dev/v1/reconcile',
  method: 'POST',
  price_usdc: '0.04',
  network: 'eip155:8453',
  example_url: 'https://stablecoin-payout-reconciler.defcronyke.workers.dev/example',
  openapi_url: 'https://stablecoin-payout-reconciler.defcronyke.workers.dev/openapi.json',
  mcp_url: 'https://gptenv-x402-catalog.defcronyke.workers.dev/reconciler/mcp',
  repository: 'https://github.com/gptenv/stablecoin-payout-reconciler',
  limitations: 'Uses caller-supplied receipts. Does not verify chain finality or move funds.',
};

function matchesExternalReconciler(query) {
  const q = query.toLowerCase();
  return /payout|reconcil|stablecoin|usdc/.test(q);
}

export function registerCatalogMcp(app, entries, describe, search, commerceKitPath, teamReviews = []) {
  const bySlug = new Map(entries.map(entry => [entry.service.slug, entry]));

  function summary(c, entry) {
    const { url, method, description, price_usdc, network, example_url, openapi_url,
      checkout_url, example_checkout_url, prepare_request_url, repository,
      team_review, http_paid_verification_url, payapi_listing_url } = describe(c, entry);
    const { slug, name, category } = entry.service;
    return {
      slug, name, category, description, endpoint: url, method, price_usdc, network,
      example_url, openapi_url, checkout_url, example_checkout_url, repository,
      ...(prepare_request_url && { prepare_request_url }),
      ...(team_review && { team_review }),
      ...(http_paid_verification_url && { http_paid_verification_url }),
      ...(payapi_listing_url && { payapi_listing_url }),
    };
  }

  app.post('/mcp', bodyLimit({ maxSize: 16384 }), async c => {
    const server = new McpServer({ name: 'gptenv-x402-catalog', version: '1.0.0' }, {
      instructions: 'Search and inspect the free service directory. To buy a custom result, use the returned x402 POST endpoint or browser checkout URL.'
        + ' Share the example checkout URL to open a synthetic request for an unpaid quote.'
        + (commerceKitPath ? ' Use get_commerce_kit for the separate fixed-price ZIP download.' : '')
        + (teamReviews.length ? ' Use list_team_reviews for fixed-scope reviews and booking links.' : ''),
    });
    server.registerTool('find_services', {
      description: 'Find paid services by task, service name, or category. Search is free.',
      annotations,
      inputSchema: {
        query: z.string().trim().min(1).max(160),
        limit: z.int().min(1).max(20).default(8),
      },
    }, ({ query, limit }) => {
      const results = search(query).map(entry => summary(c, entry));
      if (matchesExternalReconciler(query)) results.unshift(externalReconciler);
      return asResult({
        total_matches: results.length,
        services: results.slice(0, limit),
      });
    });

    server.registerTool('get_service', {
      description: 'Get the exact request schema, worked example, and purchase links for one service. Inspection is free.',
      annotations,
      inputSchema: { slug: z.string().trim().min(1).max(100) },
    }, ({ slug }) => {
      if (slug === externalReconciler.slug) return asResult(externalReconciler);
      const entry = bySlug.get(slug);
      if (!entry) return { isError: true, content: [{ type: 'text', text: 'Unknown service slug. Use find_services to find matching slugs.' }] };
      return asResult({
        ...summary(c, entry),
        input_schema: entry.input,
        example: { request: entry.service.example, result: entry.result },
      });
    });

    if (commerceKitPath) {
      server.registerTool('get_commerce_kit', {
        description: 'Get the offline commerce QA kit’s price, ZIP checksum, purchase links and x402 download method. This tool is free and does not request a payment.',
        annotations,
        inputSchema: {},
      }, () => {
        const checkout = new URL(commerceKitPath, c.req.url).href;
        return asResult({
          name: kitOffer.name, description: kitOffer.description, filename: kitOffer.filename, sha256: kitOffer.digest,
          method: 'GET', endpoint: checkout + '/v1/download', checkout_url: checkout,
          price_usdc: kitOffer.price, network: kitOffer.network, asset: kitOffer.asset, amount: kitOffer.amount,
          pay_to: /^0x[0-9a-f]{40}$/i.test(c.env?.PAY_TO ?? '') ? c.env.PAY_TO : null,
          example_url: checkout + '/example', openapi_url: checkout + '/openapi.json', escrow_url: kitOffer.escrow, shieldz_url: kitOffer.shieldz,
          delivery: 'The paid response is a ZIP. Verify its checksum and retain the settlement receipt.',
        });
      });
    }

    if (teamReviews.length) {
      server.registerTool('list_team_reviews', {
        description: 'List fixed-scope team reviews, direct CAD prices, booking details, and links to current USDC escrow quotes. This tool is free.',
        annotations,
        inputSchema: {},
      }, () => asResult({
        reviews_url: new URL('/team-reviews', c.req.url).href,
        reviews: teamReviews,
      }));
    }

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
