import { z } from 'zod';

const keyCount = z.object({
  key: z.string().max(100).nullable(),
  rows: z.union([z.int().positive(), z.string().regex(/^[1-9][0-9]{0,19}$/)]),
}).strict();

export default {
  slug: "join-cardinality-preview",
  name: "Join Cardinality Preview",
  category: "Data engineering",
  description: "Predict inner, left and full equality-join row counts from key multiplicities and identify which keys cause many-to-many fanout.",
  schema: z.object({ left: z.array(keyCount).max(250), right: z.array(keyCount).max(250) }).strict(),
  example: {"left":[{"key":"a","rows":3},{"key":"b","rows":1},{"key":null,"rows":2}],"right":[{"key":"a","rows":2},{"key":"c","rows":4},{"key":null,"rows":1}]},
  expected: {"inner_rows":"6","left_rows":"9","full_rows":"14","unmatched_left_rows":"3","unmatched_right_rows":"5","many_to_many":[{"key":"a","joined_rows":"6"}]},
  run({ left, right }) {
    const leftCounts = new Map(left.map(item => [item.key, BigInt(item.rows)]));
    const rightCounts = new Map(right.map(item => [item.key, BigInt(item.rows)]));
    if (leftCounts.size !== left.length || rightCounts.size !== right.length) throw new Error('Keys must be unique on each side.');
    let inner = 0n;
    let leftOnly = leftCounts.get(null) ?? 0n;
    let rightOnly = rightCounts.get(null) ?? 0n;
    const many_to_many = [];
    for (const [key, count] of leftCounts) {
      if (key === null) continue;
      const other = rightCounts.get(key);
      if (!other) {
        leftOnly += count;
        continue;
      }
      const joined = count * other;
      inner += joined;
      if (count > 1n && other > 1n) many_to_many.push({ key, joined_rows: String(joined) });
    }
    for (const [key, count] of rightCounts) {
      if (key !== null && !leftCounts.has(key)) rightOnly += count;
    }
    return { inner_rows: String(inner), left_rows: String(inner + leftOnly), full_rows: String(inner + leftOnly + rightOnly),
      unmatched_left_rows: String(leftOnly), unmatched_right_rows: String(rightOnly), many_to_many };
  },
};
