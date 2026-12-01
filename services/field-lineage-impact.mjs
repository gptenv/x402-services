import { z } from 'zod';

const field = z.string().min(1).max(120);

export default {
  slug: "field-lineage-impact",
  name: "Field Lineage Impact",
  category: "Data engineering",
  description: "Trace directly and transitively affected fields after upstream changes, reporting shortest dependency distance and contributing changed fields.",
  schema: z.object({ changed_fields: z.array(field).min(1).max(30),
    edges: z.array(z.object({ source: field, downstream: field }).strict()).max(350) }).strict(),
  example: {"changed_fields":["raw.tax","raw.amount"],"edges":[{"source":"raw.tax","downstream":"clean.total"},{"source":"raw.amount","downstream":"clean.total"},{"source":"clean.total","downstream":"dash.sales"},{"source":"clean.total","downstream":"raw.tax"},{"source":"raw.sku","downstream":"dash.count"}]},
  expected: {"affected":[{"field":"clean.total","distance":1,"from":["raw.tax","raw.amount"]},{"field":"dash.sales","distance":2,"from":["raw.tax","raw.amount"]}]},
  run({ changed_fields, edges }) {
    const changed = new Set(changed_fields);
    if (changed.size !== changed_fields.length) throw new Error('Duplicate changed field.');
    const outgoing = new Map();
    for (const { source, downstream } of edges) {
      if (!outgoing.has(source)) outgoing.set(source, new Set());
      outgoing.get(source).add(downstream);
    }
    const affected = new Map();
    for (const root of changed) {
      const queue = [{ field: root, distance: 0 }];
      const visited = new Set([root]);
      for (const { field, distance } of queue) {
        for (const next of outgoing.get(field) ?? []) {
          if (visited.has(next)) continue;
          visited.add(next);
          queue.push({ field: next, distance: distance + 1 });
          if (changed.has(next)) continue;
          if (!affected.has(next)) affected.set(next, { field: next, distance: distance + 1, from: [] });
          const result = affected.get(next);
          result.distance = Math.min(result.distance, distance + 1);
          result.from.push(root);
        }
      }
    }
    return { affected: [...affected.values()].sort((a, b) => a.distance - b.distance ||
      (a.field < b.field ? -1 : a.field > b.field ? 1 : 0)) };
  },
};
