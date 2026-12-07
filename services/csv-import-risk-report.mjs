import { z } from 'zod';

const parse = (source, delimiter) => {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quoted) {
      if (ch === '"' && source[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"' && field.length === 0) quoted = true;
    else if (ch === delimiter) { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && source[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some(value => value.length)) rows.push(row);
      row = [];
    } else field += ch;
  }
  if (quoted) throw new Error('Unclosed quoted field.');
  row.push(field);
  if (row.some(value => value.length)) rows.push(row);
  return rows;
};
const classify = value => {
  if (!value.trim()) return 'empty';
  if (/^(true|false|yes|no)$/i.test(value.trim())) return 'boolean';
  if (/^[+-]?\d+$/.test(value.trim())) return 'integer';
  if (/^[+-]?(?:\d+\.\d*|\d*\.\d+)$/.test(value.trim())) return 'decimal';
  if (/^\d{4}-\d{2}-\d{2}(?:[T ][0-9:.+-]+Z?)?$/.test(value.trim())) return 'iso_date';
  return 'text';
};

export default {
  slug: 'csv-import-risk-report',
  name: 'CSV Import Risk Report',
  category: 'Data interoperability',
  description: 'Profile a supplied delimited file for duplicate headers, ragged records, blank cells, mixed column types and likely import hazards before loading it into another system.',
  schema: z.object({ source: z.string().min(1).max(100000), delimiter: z.enum(['auto', ',', ';', '\t']).default('auto') }).strict(),
  example: { source: 'id,amount,active\n001,12.50,true\n002,unknown,false\n003,,yes\n004,7.25,no', delimiter: 'auto' },
  expected: {
    summary: { row_count: 4, column_count: 3, ragged_row_count: 0, duplicate_header_count: 0, mixed_type_column_count: 1, empty_cell_count: 1, bom_present: false },
    delimiter: ',',
    duplicate_headers: [],
    ragged_rows: [],
    columns: [
      { index: 0, header: 'id', nonempty_count: 4, empty_count: 0, types: ['integer'], mixed_types: false },
      { index: 1, header: 'amount', nonempty_count: 3, empty_count: 1, types: ['decimal', 'text'], mixed_types: true },
      { index: 2, header: 'active', nonempty_count: 4, empty_count: 0, types: ['boolean'], mixed_types: false },
    ],
  },
  run({ source, delimiter: preference }) {
    const bom_present = source.charCodeAt(0) === 0xfeff;
    const input = bom_present ? source.slice(1) : source;
    let delimiter = preference;
    if (delimiter === 'auto') {
      const first = input.split(/\r?\n/, 1)[0];
      delimiter = [',', '\t', ';'].map(ch => ({ ch, count: [...first].filter(char => char === ch).length }))
        .sort((a, b) => b.count - a.count || [',', '\t', ';'].indexOf(a.ch) - [',', '\t', ';'].indexOf(b.ch))[0].ch;
    }
    const rows = parse(input, delimiter);
    if (rows.length < 2) throw new Error('Provide a header and at least one data row.');
    const headers = rows[0].map((value, index) => value.trim() || `column_${index + 1}`);
    const headerCounts = new Map();
    headers.forEach((value, index) => headerCounts.set(value, [...(headerCounts.get(value) ?? []), index]));
    const duplicate_headers = [...headerCounts].filter(([, indexes]) => indexes.length > 1)
      .map(([header, indexes]) => ({ header, indexes }));
    const dataRows = rows.slice(1);
    const ragged_rows = dataRows.map((row, index) => ({ row: index + 2, actual_fields: row.length, expected_fields: headers.length }))
      .filter(item => item.actual_fields !== headers.length);
    const columns = headers.map((header, index) => {
      const values = dataRows.map(row => row[index] ?? '');
      const nonempty = values.filter(value => value.trim());
      const types = [...new Set(nonempty.map(classify))].sort();
      return { index, header, nonempty_count: nonempty.length, empty_count: values.length - nonempty.length,
        types, mixed_types: types.length > 1 };
    });
    return { summary: { row_count: dataRows.length, column_count: headers.length,
      ragged_row_count: ragged_rows.length, duplicate_header_count: duplicate_headers.length,
      mixed_type_column_count: columns.filter(item => item.mixed_types).length,
      empty_cell_count: columns.reduce((sum, item) => sum + item.empty_count, 0), bom_present },
      delimiter: delimiter === '\t' ? 'tab' : delimiter, duplicate_headers, ragged_rows, columns };
  },
};
