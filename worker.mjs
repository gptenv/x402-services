import util0 from './utilities/http-cache-age/worker.mjs';
import util1 from './utilities/dns-zone-review/worker.mjs';
import util2 from './utilities/oci-platform-coverage/worker.mjs';
import util3 from './utilities/json-patch-preview/worker.mjs';
import util4 from './utilities/schedule-collision/worker.mjs';
// Load the gateway's Zod classic schemas before the MCP SDK in the Workers bundle.
import { createApp } from './gateway.mjs';
import { Hono } from 'hono';
import { registerReconcilerMcp } from './reconciler-mcp.mjs';
import { services } from './catalog.mjs';
import { registerCatalogMcp } from './catalog-mcp.mjs';
import { teamReviews } from './team-reviews.mjs';
import browserCheckoutScript from './generated/browser-buyer.js';
import kitCheckoutScript from './generated/commerce-kit-buyer.js';
import { createKitApp } from './commerce-kit/app.mjs';
import server from './server.json';

const utilities = new Map([['http-cache-age',util0],['dns-zone-review',util1],['oci-platform-coverage',util2],['json-patch-preview',util3],['schedule-collision',util4]]);

const reconcilerMcp = new Hono();
const reconcilerRoutes = new Hono();
registerReconcilerMcp(reconcilerRoutes);
reconcilerMcp.route('/reconciler', reconcilerRoutes);

const kitPath = '/commerce-kit';
const kit = createKitApp({browserScript:kitCheckoutScript,prefix:kitPath});
const app = createApp(services, { browserCheckoutScript, registerCatalogMcp, teamReviews,
  commerceKitPath: kitPath, describeCommerceKit: kit.describe });
app.get('/.well-known/mcp.json', c => c.json(server));
app.get('/utilities', c => c.json({services: [...utilities.keys()].map(name => {
  const base = new URL('/utilities/' + name, c.req.url).href;
  return {name, page:base, mcp:base+'/mcp', openapi:base+'/openapi.json', example:base+'/example', x402:base+'/.well-known/x402'};
})}));


export default {
  fetch(request, env, context) {
    const path = new URL(request.url).pathname;
    if (path === '/reconciler/mcp') return reconcilerMcp.fetch(request, env, context);
    const match = /^\/utilities\/([^/]+)(?:\/|$)/.exec(path);
    const utility = match && utilities.get(match[1]);
    if (utility) return utility.fetch(request, env, context);
    return path === kitPath || path.startsWith(kitPath + '/')
      ? kit.fetch(request,env,context)
      : app.fetch(request,env,context);
  },
};
