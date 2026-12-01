// Load the gateway's Zod classic schemas before the MCP SDK in the Workers bundle.
import { createApp } from './gateway.mjs';
import { services } from './catalog.mjs';
import { registerCatalogMcp } from './catalog-mcp.mjs';
import { teamReviews } from './team-reviews.mjs';
import browserCheckoutScript from './generated/browser-buyer.js';
import server from './server.json';

const app = createApp(services, { browserCheckoutScript, registerCatalogMcp, teamReviews });
app.get('/.well-known/mcp.json', c => c.json(server));

export default app;
