import { z } from 'zod';

const column = z.object({
  name: z.string().min(1).max(80),
  type: z.enum(['integer', 'number', 'string', 'boolean']),
  required: z.boolean(),
  nullable: z.boolean(),
}).strict();

export default {
  slug: "tabular-reader-compatibility",
  name: "Tabular Reader Compatibility",
  category: "Data interoperability",
  description: "Check whether name-based readers can consume candidate table values under strict primitive typing with integer-to-number widening.",
  schema: z.object({ reader: z.array(column).min(1).max(150), candidate: z.array(column).max(150) }).strict(),
  example: {"reader":[{"name":"id","type":"integer","required":true,"nullable":false},{"name":"amount","type":"number","required":true,"nullable":false},{"name":"comment","type":"string","required":false,"nullable":true}],"candidate":[{"name":"id","type":"number","required":false,"nullable":true},{"name":"amount","type":"integer","required":true,"nullable":false},{"name":"region","type":"string","required":true,"nullable":false}]},
  expected: {"compatible":false,"issues":[{"name":"id","reason":"may_be_missing"},{"name":"id","reason":"may_be_null"},{"name":"id","reason":"type_mismatch"}],"extra_columns":["region"]},
  run({ reader, candidate }) {
    const expected = new Map(reader.map(column => [column.name, column]));
    const actual = new Map(candidate.map(column => [column.name, column]));
    if (expected.size !== reader.length || actual.size !== candidate.length) throw new Error('Duplicate column name.');
    const issues = [];
    for (const [name, column] of expected) {
      const source = actual.get(name);
      if (column.required && !source?.required) issues.push({ name, reason: 'may_be_missing' });
      if (!source) continue;
      if (!column.nullable && source.nullable) issues.push({ name, reason: 'may_be_null' });
      if (source.type !== column.type && !(source.type === 'integer' && column.type === 'number')) {
        issues.push({ name, reason: 'type_mismatch' });
      }
    }
    return { compatible: issues.length === 0, issues, extra_columns: [...actual.keys()].filter(name => !expected.has(name)) };
  },
};
