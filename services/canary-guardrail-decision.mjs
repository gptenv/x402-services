import { z } from 'zod';

const count = z.int().min(0).max(1e8);
const sample = z.object({ requests: count, errors: count }).strict();

export default {
  slug: "canary-guardrail-decision",
  name: "Canary Guardrail Decision",
  category: "Software delivery",
  description: "Compare paired canary and control observation windows against exposure and error-rate guardrails using exact basis-point thresholds.",
  schema: z.object({ minimum_requests: count, max_increase_bps: z.int().min(0).max(10000),
    windows: z.array(z.object({ id: z.string().min(1).max(60), control: sample, canary: sample }).strict()).min(1).max(120) }).strict(),
  example: {"minimum_requests":100,"max_increase_bps":50,"windows":[{"id":"search","control":{"requests":1000,"errors":10},"canary":{"requests":1000,"errors":20}},{"id":"checkout","control":{"requests":1000,"errors":10},"canary":{"requests":99,"errors":0}},{"id":"results","control":{"requests":1000,"errors":10},"canary":{"requests":1000,"errors":15}}]},
  expected: {"decision":"hold","windows":[{"id":"search","status":"breach","increase_bps":100},{"id":"checkout","status":"insufficient_exposure","increase_bps":null},{"id":"results","status":"pass","increase_bps":50}]},
  run({ minimum_requests, max_increase_bps, windows }) {
    if (!minimum_requests) throw new Error('Minimum requests must be positive.');
    if (new Set(windows.map(window => window.id)).size !== windows.length) throw new Error('Duplicate window ID.');
    const checks = windows.map(({ id, control, canary }) => {
      if (control.errors > control.requests || canary.errors > canary.requests) throw new Error('Errors exceed requests.');
      if (Math.min(control.requests, canary.requests) < minimum_requests) {
        return { id, status: 'insufficient_exposure', increase_bps: null };
      }
      const denominator = BigInt(control.requests) * BigInt(canary.requests);
      const difference = 10000n * (BigInt(canary.errors) * BigInt(control.requests) -
        BigInt(control.errors) * BigInt(canary.requests));
      const status = difference > BigInt(max_increase_bps) * denominator ? 'breach' : 'pass';
      return { id, status, increase_bps: Math.round(100 * Number(difference) / Number(denominator)) / 100 || 0 };
    });
    const decision = checks.some(check => check.status === 'breach') ? 'hold' :
      checks.some(check => check.status === 'insufficient_exposure') ? 'collect_more' : 'continue';
    return { decision, windows: checks };
  },
};
