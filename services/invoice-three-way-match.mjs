import { z } from 'zod';

const id = z.string().min(1).max(80);
const quantity = z.int().min(0).max(1000000);
const price = z.int().min(0).max(100000000);

export default {
  slug: 'invoice-three-way-match',
  name: 'Invoice Three-Way Match',
  category: 'Procurement',
  description: 'Compare invoice lines with purchase-order and receipt quantities and flag missing purchase-order lines, overbilling and unit-price variance.',
  schema: z.object({
    order: z.array(z.object({line:id,units:quantity,unit_cents:price}).strict()).max(200),
    receipts: z.array(z.object({line:id,units:quantity}).strict()).max(400),
    invoice: z.array(z.object({line:id,units:quantity.min(1),unit_cents:price}).strict()).max(200),
  }).strict(),
  example: {order:[{line:'1',units:7,unit_cents:500}],receipts:[{line:'1',units:2},{line:'1',units:3}],invoice:[{line:'1',units:6,unit_cents:510},{line:'2',units:1,unit_cents:50}]},
  expected: {matched:false,lines:[{line:'1',received_units:5,unreceived_billed_units:1,overordered_units:0,unit_price_delta_cents:10,issues:['unreceived_units','unit_price']},{line:'2',received_units:0,unreceived_billed_units:1,overordered_units:null,unit_price_delta_cents:null,issues:['missing_order_line','unreceived_units']}]},
  run({ order, receipts, invoice }) {
    const orders = new Map(order.map(row => [row.line, row]));
    if (orders.size !== order.length || new Set(invoice.map(row => row.line)).size !== invoice.length) {
      throw new Error('Purchase order and invoice must each use unique line IDs.');
    }
    const received = new Map();
    for (const {line, units} of receipts) received.set(line, (received.get(line) ?? 0) + units);
    const lines = invoice.map(({line, units, unit_cents}) => {
      const ordered = orders.get(line);
      const received_units = received.get(line) ?? 0;
      const unreceived_billed_units = Math.max(0, units - received_units);
      const overordered_units = ordered ? Math.max(0, units - ordered.units) : null;
      const unit_price_delta_cents = ordered ? unit_cents - ordered.unit_cents : null;
      const issues = [];
      if (!ordered) issues.push('missing_order_line');
      if (unreceived_billed_units) issues.push('unreceived_units');
      if (overordered_units) issues.push('overordered_units');
      if (unit_price_delta_cents) issues.push('unit_price');
      return {line, received_units, unreceived_billed_units, overordered_units, unit_price_delta_cents, issues};
    });
    return { matched: lines.every(row => row.issues.length === 0), lines };
  },
};
