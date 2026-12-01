import { z } from 'zod';

const timing = z.int().min(1).max(1e9);

function median(values) {
  values.sort((a, b) => a - b);
  const middle = Math.floor(values.length / 2);
  return values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
}

export default {
  slug: "benchmark-paired-change",
  name: "Benchmark Paired Change",
  category: "Performance engineering",
  description: "Summarize paired latency changes by median difference, median relative change, and runs exceeding a regression threshold.",
  schema: z.object({ regression_bps: z.int().min(0).max(100000),
    pairs: z.array(z.object({ id: z.string().min(1).max(80), baseline_us: timing, candidate_us: timing }).strict()).min(1).max(200) }).strict(),
  example: {"regression_bps":1000,"pairs":[{"id":"warm","baseline_us":100,"candidate_us":120},{"id":"cold","baseline_us":250,"candidate_us":225},{"id":"steady","baseline_us":200,"candidate_us":220}]},
  expected: {"pairs":3,"median_delta_us":20,"median_change_bps":1000,"regressions":["warm"],"improvements":["cold"],"unchanged":[]},
  run({ regression_bps, pairs }) {
    if (new Set(pairs.map(pair => pair.id)).size !== pairs.length) throw new Error('Duplicate pair ID.');
    const regressions = [];
    const improvements = [];
    const unchanged = [];
    const deltas = [];
    const relativeChanges = [];
    for (const { id, baseline_us, candidate_us } of pairs) {
      const delta = candidate_us - baseline_us;
      deltas.push(delta);
      relativeChanges.push(delta * 10000 / baseline_us);
      if (delta * 10000 > regression_bps * baseline_us) regressions.push(id);
      if (delta < 0) improvements.push(id);
      if (delta === 0) unchanged.push(id);
    }
    return { pairs: pairs.length, median_delta_us: median(deltas),
      median_change_bps: Math.round(median(relativeChanges) * 100) / 100 || 0, regressions, improvements, unchanged };
  },
};
