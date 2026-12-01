// Load the gateway's Zod classic schemas before the MCP SDK in the Workers bundle.
import { createApp } from './gateway.mjs';
import { services } from './catalog.mjs';
import { registerCatalogMcp } from './catalog-mcp.mjs';
import { teamReviews } from './team-reviews.mjs';
import browserCheckoutScript from './generated/browser-buyer.js';
import kitCheckoutScript from './generated/commerce-kit-buyer.js';
import { createKitApp } from './commerce-kit/app.mjs';
import server from './server.json';

const kitPath = '/commerce-kit';
const kit = createKitApp({browserScript:kitCheckoutScript,prefix:kitPath});
const app = createApp(services, { browserCheckoutScript, registerCatalogMcp, teamReviews,
  commerceKitPath: kitPath, describeCommerceKit: kit.describe });
app.get('/.well-known/mcp.json', c => c.json(server));

export default {
  fetch(request, env, context) {
    const path = new URL(request.url).pathname;
    return path === kitPath || path.startsWith(kitPath + '/')
      ? kit.fetch(request,env,context)
      : app.fetch(request,env,context);
  },
};
