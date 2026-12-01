import { createApp } from './gateway.mjs';
import { services } from './catalog.mjs';
import browserCheckoutScript from './generated/browser-buyer.js';

export default createApp(services, { browserCheckoutScript });
