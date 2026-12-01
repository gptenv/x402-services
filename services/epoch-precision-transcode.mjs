import { z } from 'zod';

const unit = z.enum(['s', 'ms', 'us', 'ns']);
const nanosecondsPerUnit = { s: 1000000000n, ms: 1000000n, us: 1000n, ns: 1n };

export default {
  slug: "epoch-precision-transcode",
  name: "Epoch Precision Transcode",
  category: "Data interoperability",
  description: "Convert signed Unix-epoch integer strings between seconds, milliseconds, microseconds, and nanoseconds with explicit rounding and loss reporting.",
  schema: z.object({ source: unit, target: unit, rounding: z.enum(['toward_zero', 'floor', 'ceil', 'reject']),
    timestamps: z.array(z.string().regex(/^-?(0|[1-9][0-9]{0,23})$/)).min(1).max(200) }).strict(),
  example: {"source":"ns","target":"us","rounding":"floor","timestamps":["1501","-1501","22000","-1"]},
  expected: {"converted":[{"source":"1501","target":"1","remainder_ns":"501"},{"source":"-1501","target":"-2","remainder_ns":"499"},{"source":"22000","target":"22","remainder_ns":"0"},{"source":"-1","target":"-1","remainder_ns":"999"}],"lost_precision":3},
  run({ source, target, rounding, timestamps }) {
    let lost_precision = 0;
    const converted = timestamps.map(value => {
      const nanoseconds = BigInt(value) * nanosecondsPerUnit[source];
      const divisor = nanosecondsPerUnit[target];
      let result = nanoseconds / divisor;
      const remainder = nanoseconds % divisor;
      if (remainder) {
        lost_precision += 1;
        if (rounding === 'reject') return { source: value, target: null, remainder_ns: String(remainder) };
        if (rounding === 'floor' && remainder < 0n) result -= 1n;
        if (rounding === 'ceil' && remainder > 0n) result += 1n;
      }
      return { source: value, target: String(result), remainder_ns: String(nanoseconds - result * divisor) };
    });
    return { converted, lost_precision };
  },
};
