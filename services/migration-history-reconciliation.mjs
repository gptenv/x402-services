import { z } from 'zod';

const migration = z.object({ id: z.string().min(1).max(100),
  digest: z.string().regex(/^[0-9a-fA-F]{64}$/) }).strict();

export default {
  slug: "migration-history-reconciliation",
  name: "Migration History Reconciliation",
  category: "Software delivery",
  description: "Find out-of-order, absent, unexpected, and changed database migrations by matching a canonical order against an environment's applied ledger.",
  schema: z.object({ planned: z.array(migration).min(1).max(200), applied: z.array(migration).max(200) }).strict(),
  example: {"planned":[{"id":"001","digest":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"},{"id":"002","digest":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"},{"id":"003","digest":"cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc"},{"id":"004","digest":"dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd"}],"applied":[{"id":"003","digest":"cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc"},{"id":"001","digest":"ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff"},{"id":"local","digest":"ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff"}]},
  expected: {"safe_next":null,"applied_prefix":0,"pending":["004"],"missing_before_applied":["002"],"out_of_order":["001"],"digest_mismatch":["001"],"unexpected":["local"]},
  run({ planned, applied }) {
    const expected = new Map(planned.map((entry, index) => [entry.id, { index, digest: entry.digest.toLowerCase() }]));
    const observed = new Map(applied.map(entry => [entry.id, entry.digest.toLowerCase()]));
    if (expected.size !== planned.length || observed.size !== applied.length) throw new Error('Duplicate migration ID.');
    let highest = -1;
    const out_of_order = [];
    const digest_mismatch = [];
    const unexpected = [];
    for (const [id, digest] of observed) {
      const entry = expected.get(id);
      if (!entry) {
        unexpected.push(id);
        continue;
      }
      if (entry.index < highest) out_of_order.push(id);
      highest = Math.max(highest, entry.index);
      if (entry.digest !== digest) digest_mismatch.push(id);
    }
    const pending = planned.slice(highest + 1).map(entry => entry.id);
    const missing_before_applied = planned.slice(0, highest + 1).filter(entry => !observed.has(entry.id)).map(entry => entry.id);
    let applied_prefix = 0;
    while (applied_prefix < Math.min(applied.length, planned.length) &&
        applied[applied_prefix].id === planned[applied_prefix].id &&
        observed.get(applied[applied_prefix].id) === expected.get(planned[applied_prefix].id).digest) applied_prefix += 1;
    const safe_next = applied_prefix === applied.length && !missing_before_applied.length ? pending[0] ?? null : null;
    return { safe_next, applied_prefix, pending, missing_before_applied, out_of_order, digest_mismatch, unexpected };
  },
};
