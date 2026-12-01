import { z } from 'zod';

const index = z.number().int().min(1).max(80);
const id = z.string().min(1).max(80);

export default {
  slug: "table-header-span-map",
  name: "Table Header Span Map",
  category: "Publishing accessibility",
  description: "Associate each data-column position with the IDs of the headers that span it and find columns without bottom-level labels.",
  schema: z.object({
    columns: index,
    header_rows: z.array(z.array(z.object({ id, column: index, span: index }).strict()).min(1).max(80)).min(1).max(8),
  }).strict(),
  example: {"columns":3,"header_rows":[[{"id":"id","column":1,"span":1},{"id":"results","column":2,"span":2}],[{"id":"week1","column":2,"span":1},{"id":"week2","column":3,"span":1}]]},
  expected: {"columns":[{"column":1,"header_ids":["id"]},{"column":2,"header_ids":["results","week1"]},{"column":3,"header_ids":["results","week2"]}],"missing_bottom_headers":[1]},
  run({ columns, header_rows }) {
    const lookup = Array.from({ length: columns }, (_, index) => ({ column: index + 1, header_ids: [] }));
    const ids = new Set();
    let covered;
    for (const row of header_rows) {
      covered = new Set();
      for (const { id, column, span } of row) {
        if (ids.has(id) || column + span - 1 > columns) {
          throw new Error('Header IDs must be unique, and spans must fit within the table.');
        }
        ids.add(id);
        for (let offset = 0; offset < span; offset++) {
          const position = column + offset;
          if (covered.has(position)) throw new Error('Header spans on the same row cannot overlap.');
          covered.add(position);
          lookup[position - 1].header_ids.push(id);
        }
      }
    }
    return { columns: lookup, missing_bottom_headers: lookup.filter(row => !covered.has(row.column)).map(row => row.column) };
  },
};
