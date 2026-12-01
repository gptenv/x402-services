import { z } from 'zod';

export default {
  slug: "histogram-percentile-bounds",
  name: "Histogram Percentile Bounds",
  category: "Analytics",
  description: "Locate nearest-rank percentiles in cumulative nonnegative histogram buckets and return their exact bucket bounds.",
  schema: z.object({ buckets: z.array(z.object({ upper: z.number().min(0).max(1e12).nullable(),
      cumulative_count: z.int().min(0).max(1e12) }).strict()).min(1).max(150),
    percentile_bps: z.array(z.int().min(1).max(10000)).min(1).max(30) }).strict(),
  example: {"buckets":[{"upper":10,"cumulative_count":4},{"upper":25,"cumulative_count":9},{"upper":null,"cumulative_count":10}],"percentile_bps":[5000,9000,9900]},
  expected: {"samples":10,"percentiles":[{"percentile_bps":5000,"rank":5,"lower":10,"upper":25},{"percentile_bps":9000,"rank":9,"lower":10,"upper":25},{"percentile_bps":9900,"rank":10,"lower":25,"upper":null}]},
  run({ buckets, percentile_bps }) {
    let previousUpper = -1;
    let previousCount = 0;
    for (const [index, bucket] of buckets.entries()) {
      if (bucket.cumulative_count < previousCount || (bucket.upper === null
        ? index !== buckets.length - 1 : bucket.upper <= previousUpper)) {
        throw new Error('Bucket bounds must strictly increase and cumulative counts cannot decrease.');
      }
      previousUpper = bucket.upper;
      previousCount = bucket.cumulative_count;
    }
    const samples = previousCount;
    if (!samples) throw new Error('A percentile needs at least one sample.');
    return { samples, percentiles: percentile_bps.map(percentile => {
      const rank = Number((BigInt(samples) * BigInt(percentile) + 9999n) / 10000n);
      const index = buckets.findIndex(bucket => bucket.cumulative_count >= rank);
      return { percentile_bps: percentile, rank, lower: index ? buckets[index - 1].upper : null, upper: buckets[index].upper };
    }) };
  },
};
