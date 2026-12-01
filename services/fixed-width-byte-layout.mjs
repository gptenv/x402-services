import { z } from 'zod';

export default {
  slug: "fixed-width-byte-layout",
  name: "Fixed-Width Byte Layout",
  category: "Data interoperability",
  description: "Validate fixed-width UTF-8 record layouts and flag invalid character boundaries, malformed lengths, and missing required fields.",
  schema: z.object({ width: z.int().min(1).max(1000),
    fields: z.array(z.object({ name: z.string().min(1).max(60), offset: z.int().min(0).max(999),
      length: z.int().min(1).max(1000), required: z.boolean() }).strict()).min(1).max(50),
    records: z.array(z.string().max(1000)).max(40) }).strict(),
  example: {"width":5,"fields":[{"name":"code","offset":0,"length":1,"required":true},{"name":"memo","offset":1,"length":4,"required":false}],"records":["A🙂","🙂A","A","     "]},
  expected: {"valid_records":1,"invalid_records":[{"record":2,"bytes":5,"issues":[{"field":"code","reason":"split_utf8"},{"field":"memo","reason":"split_utf8"}]},{"record":3,"bytes":1,"issues":[{"field":null,"reason":"wrong_width"}]},{"record":4,"bytes":5,"issues":[{"field":"code","reason":"required_blank"}]}]},
  run({ width, fields, records }) {
    const sorted = [...fields].sort((a, b) => a.offset - b.offset);
    const names = new Set();
    let end = 0;
    for (const field of sorted) {
      if (names.has(field.name) || field.offset < end || field.offset + field.length > width) {
        throw new Error('Field names must be unique and byte ranges must fit without overlap.');
      }
      names.add(field.name);
      end = field.offset + field.length;
    }
    const encoder = new TextEncoder();
    const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
    const invalid_records = [];
    for (const [index, record] of records.entries()) {
      const encoded = encoder.encode(record);
      const issues = [];
      if (/[\uD800-\uDFFF]/u.test(record)) issues.push({ field: null, reason: 'invalid_utf16' });
      else if (encoded.length !== width) issues.push({ field: null, reason: 'wrong_width' });
      else {
        for (const field of fields) {
          try {
            const value = decoder.decode(encoded.subarray(field.offset, field.offset + field.length));
            if (field.required && !value.trim()) issues.push({ field: field.name, reason: 'required_blank' });
          } catch {
            issues.push({ field: field.name, reason: 'split_utf8' });
          }
        }
      }
      if (issues.length) invalid_records.push({ record: index + 1, bytes: encoded.length, issues });
    }
    return { valid_records: records.length - invalid_records.length, invalid_records };
  },
};
