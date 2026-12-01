import assert from 'node:assert/strict';
import test from 'node:test';
import { invoiceRequestFromSpreadsheet } from './invoice-spreadsheet.mjs';
import service from './services/invoice-three-way-match.mjs';

const worksheets = {
  order: '\uFEFFline\tunits\tunit_cents\r\n1\t7\t500\r\n',
  receipts: 'line\tunits\r\n1\t2\r\n1\t3\r\n',
  invoice: 'line\tunits\tunit_cents\r\n1\t6\t510\r\n2\t1\t50\r\n',
};

test('spreadsheet rows convert to the exact invoice example accepted by the service', () => {
  const request = invoiceRequestFromSpreadsheet(worksheets);
  assert.deepEqual(service.schema.parse(request), service.example);
  assert.deepEqual(service.run(request), service.expected);
});

test('spreadsheet conversion reports invalid cents and duplicate invoice lines with row details', () => {
  assert.throws(() => invoiceRequestFromSpreadsheet({ ...worksheets,
    invoice: worksheets.invoice.replace('510', '5.10'),
  }), /Invoice, row 2: unit_cents must be a whole number/);
  assert.throws(() => invoiceRequestFromSpreadsheet({ ...worksheets,
    invoice: worksheets.invoice.replace('2\t1', '1\t1'),
  }), /Invoice, row 3: line IDs must be unique/);
});
