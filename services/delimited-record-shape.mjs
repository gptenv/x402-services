import { z } from 'zod';

export default {
  slug: "delimited-record-shape",
  name: "Delimited Record Shape",
  category: "Data interoperability",
  description: "Read quoted CSV, TSV, or semicolon records and report which logical records have a different field count from the supplied or header width.",
  schema: z.object({ content: z.string().min(1).max(24000), delimiter: z.enum([',', '\t', ';']),
    expected_columns: z.int().min(1).max(300).optional() }).strict(),
  example: {"content":"name,note\r\nAda,\"line 1\nline 2\"\r\nLin,short,extra\r\nBob,\"a \"\"quote\"\"\"","delimiter":","},
  expected: {"expected_columns":2,"records":4,"malformed":[{"record":3,"start_line":4,"columns":3}]},
  run({ content, delimiter, expected_columns }) {
    let line = 1;
    let startLine = 1;
    let columns = 1;
    let state = 'start';
    let records = 0;
    const malformed = [];

    function finishRecord() {
      records += 1;
      expected_columns ??= columns;
      if (columns !== expected_columns) malformed.push({ record: records, start_line: startLine, columns });
      columns = 1;
      state = 'start';
    }

    for (let index = 0; index < content.length; index += 1) {
      const char = content[index];
      const endLine = char === '\r' || char === '\n';
      if (state === 'quoted') {
        if (char === '"') {
          if (content[index + 1] === '"') index += 1;
          else state = 'closed';
        } else if (endLine) {
          if (char === '\r' && content[index + 1] === '\n') index += 1;
          line += 1;
        }
        continue;
      }
      if (endLine) {
        if (char === '\r' && content[index + 1] === '\n') index += 1;
        finishRecord();
        startLine = ++line;
      } else if (char === delimiter) {
        columns += 1;
        state = 'start';
      } else if (char === '"' && state === 'start') state = 'quoted';
      else {
        if (state === 'closed' || char === '"') throw new Error('Invalid quoting near line ' + line + '.');
        state = 'unquoted';
      }
    }
    if (state === 'quoted') throw new Error('Unterminated quotation at line ' + startLine + '.');
    if (state !== 'start' || columns !== 1) finishRecord();
    return { expected_columns, records, malformed };
  },
};
