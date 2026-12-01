import { z } from 'zod';

const units = z.int().min(0).max(1000000);
const cents = z.int().min(0).max(100000000);
const sku = z.string().min(1).max(80);

export default {
  slug: 'merchandise-return-refund',
  name: 'Merchandise Return Refund',
  category: 'Commerce',
  description: 'Compute a partial refund from original net line totals and previously returned units so refunds remain cent-exact across multiple returns.',
  schema: z.object({
    lines:z.array(z.object({sku,sold_units:units.min(1),net_cents:cents,previously_returned:units}).strict()).max(200),
    returning:z.array(z.object({sku,units:units.min(1)}).strict()).max(200),
  }).strict(),
  example: {lines:[{sku:'p',sold_units:3,net_cents:100,previously_returned:1},{sku:'q',sold_units:2,net_cents:9,previously_returned:0}],returning:[{sku:'p',units:2},{sku:'q',units:1}]},
  expected: {refund_cents:71,lines:[{sku:'p',refund_cents:67,returnable_units:0},{sku:'q',refund_cents:4,returnable_units:1}]},
  run({ lines, returning }) {
    const sold = new Map(lines.map(line=>[line.sku,line]));
    if (sold.size !== lines.length) throw new Error('Sale SKU rows must be unique.');
    if (lines.some(line=>line.previously_returned>line.sold_units)) throw new Error('Previously returned units exceed the sold quantity.');
    const requests = new Map();
    for (const {sku,units} of returning) requests.set(sku,(requests.get(sku)??0)+units);
    let refund_cents = 0;
    const results = Array.from(requests, ([sku,units])=>{
      const line = sold.get(sku);
      if (!line) throw new Error('Return SKU is absent from the original sale.');
      const next = line.previously_returned + units;
      if (next > line.sold_units) throw new Error('Return exceeds the remaining sold quantity.');
      const cumulative = quantity => Math.floor(line.net_cents*quantity/line.sold_units);
      const lineRefund = cumulative(next)-cumulative(line.previously_returned);
      refund_cents += lineRefund;
      return {sku,refund_cents:lineRefund,returnable_units:line.sold_units-next};
    });
    return {refund_cents,lines:results};
  },
};
