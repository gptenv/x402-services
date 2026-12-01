import { z } from 'zod';

const count = z.int().min(0).max(1e8);

export default {
  slug: "slo-error-budget-forecast",
  name: "SLO Error Budget Forecast",
  category: "Reliability engineering",
  description: "Convert request-weighted error counts to an allowed budget, remaining errors and projected budget use at a chosen future traffic level.",
  schema: z.object({ objective_bps: z.int().min(0).max(10000), future_requests: count,
    intervals: z.array(z.object({ requests: count, failed: count }).strict()).min(1).max(200),
  }).strict(),
  example: {"objective_bps":9900,"future_requests":1000,"intervals":[{"requests":1000,"failed":7},{"requests":3000,"failed":13}]},
  expected: {"observed_requests":4000,"observed_errors":20,"observed_allowed_errors":40,"observed_remaining_errors":20,"projected_requests":5000,"projected_errors":25,"projected_allowed_errors":50,"projected_remaining_errors":25},
  run({ objective_bps, future_requests, intervals }) {
    let observed_requests = 0;
    let observed_errors = 0;
    for (const interval of intervals) {
      if (interval.failed > interval.requests) throw new Error('Failed requests cannot exceed total requests.');
      observed_requests += interval.requests;
      observed_errors += interval.failed;
    }
    if (!observed_requests) throw new Error('At least one request is needed to forecast.');
    const projected_requests = observed_requests + future_requests;
    const projected_errors = observed_errors + Number(
      (BigInt(observed_errors) * BigInt(future_requests) + BigInt(observed_requests) - 1n) / BigInt(observed_requests));
    const observed_allowed_errors = Math.floor(observed_requests * (10000 - objective_bps) / 10000);
    const projected_allowed_errors = Math.floor(projected_requests * (10000 - objective_bps) / 10000);
    return { observed_requests, observed_errors, observed_allowed_errors,
      observed_remaining_errors: observed_allowed_errors - observed_errors,
      projected_requests, projected_errors, projected_allowed_errors,
      projected_remaining_errors: projected_allowed_errors - projected_errors };
  },
};
