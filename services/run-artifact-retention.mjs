import { z } from 'zod';

const label = z.string().min(1).max(80);

export default {
  slug: "run-artifact-retention",
  name: "Run Artifact Retention",
  category: "Software delivery",
  description: "Apply run-count, age and manual-pin retention rules to artifact groups and total the bytes eligible for deletion.",
  schema: z.object({
    as_of: z.int().min(0).max(1e12),
    minimum_newest: z.int().min(0).max(100),
    keep_seconds: z.int().min(0).max(1e9),
    runs: z.array(z.object({ id: label, group: label, created_at: z.int().min(0).max(1e12),
      bytes: z.int().min(0).max(1e12), pinned: z.boolean() }).strict()).max(250),
  }).strict(),
  example: {"as_of":500,"minimum_newest":1,"keep_seconds":100,"runs":[{"id":"A1","group":"main","created_at":200,"bytes":10,"pinned":false},{"id":"A2","group":"main","created_at":300,"bytes":20,"pinned":false},{"id":"A3","group":"main","created_at":400,"bytes":30,"pinned":false},{"id":"B1","group":"docs","created_at":100,"bytes":15,"pinned":false},{"id":"A0","group":"main","created_at":150,"bytes":5,"pinned":true}]},
  expected: {"retained":[{"id":"A3","reasons":["newest","age"]},{"id":"A0","reasons":["pinned"]},{"id":"B1","reasons":["newest"]}],"eligible":["A2","A1"],"eligible_bytes":30},
  run({ as_of, minimum_newest, keep_seconds, runs }) {
    if (new Set(runs.map(run => run.id)).size !== runs.length) throw new Error('Duplicate run ID.');
    if (runs.some(run => run.created_at > as_of)) throw new Error('A run starts after the evaluation time.');
    const groups = new Map();
    for (const run of runs) {
      if (!groups.has(run.group)) groups.set(run.group, []);
      groups.get(run.group).push(run);
    }
    const result = { retained: [], eligible: [], eligible_bytes: 0 };
    for (const group of groups.values()) {
      group.sort((a, b) => b.created_at - a.created_at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
      for (const [index, run] of group.entries()) {
        const reasons = [];
        if (index < minimum_newest) reasons.push('newest');
        if (as_of - run.created_at <= keep_seconds) reasons.push('age');
        if (run.pinned) reasons.push('pinned');
        if (reasons.length) result.retained.push({ id: run.id, reasons });
        else {
          result.eligible.push(run.id);
          result.eligible_bytes += run.bytes;
        }
      }
    }
    return result;
  },
};
