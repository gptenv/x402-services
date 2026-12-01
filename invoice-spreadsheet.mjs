const layouts = {
  order: { label: 'Purchase order', columns: ['line', 'units', 'unit_cents'], limit: 200 },
  receipts: { label: 'Receipts', columns: ['line', 'units'], limit: 400 },
  invoice: { label: 'Invoice', columns: ['line', 'units', 'unit_cents'], limit: 200 },
};

function wholeNumber(value, min, max, name, row) {
  if (!/^\d+$/.test(value) || Number(value) < min || Number(value) > max) {
    throw new Error(`${row}: ${name} must be a whole number from ${min} to ${max}.`);
  }
  return Number(value);
}

export function invoiceRequestFromSpreadsheet(tables) {
  return Object.fromEntries(Object.entries(layouts).map(([key, layout]) => {
    const { label, columns, limit } = layout;
    const raw = tables[key];
    if (raw.length > 131072) throw new Error(`${label}: the pasted table is too large.`);
    const [header, ...rows] = raw.replace(/^\uFEFF/, '').replace(/[\r\n]+$/, '').split(/\r\n|\n|\r/);
    if (header !== columns.join('\t')) {
      throw new Error(`${label}: paste tab-separated rows with the header ${columns.join(', ')}.`);
    }
    if (rows.length > limit) throw new Error(`${label}: use at most ${limit} rows.`);
    if (key === 'invoice' && rows.length === 0) throw new Error('Invoice: add at least one line.');
    const seen = new Set();
    const records = rows.map((row, index) => {
      const location = `${label}, row ${index + 2}`;
      const cells = row.split('\t');
      if (cells.length !== columns.length) throw new Error(`${location}: expected ${columns.length} cells.`);
      const [line, units, cents] = cells;
      if (!line.trim() || line.length > 80) throw new Error(`${location}: use a line ID of 1 to 80 characters.`);
      if (key !== 'receipts' && seen.has(line)) throw new Error(`${location}: line IDs must be unique.`);
      seen.add(line);
      return {
        line,
        units: wholeNumber(units.trim(), key === 'invoice' ? 1 : 0, 1000000, 'units', location),
        ...(columns.length === 3 && { unit_cents: wholeNumber(cents.trim(), 0, 100000000, 'unit_cents', location) }),
      };
    });
    return [key, records];
  }));
}
