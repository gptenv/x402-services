import { z } from 'zod';

const units = z.int().min(0).max(100000000);
const id = z.string().min(1).max(80);

export default {
  slug: 'stock-count-tolerance',
  name: 'Stock Count Tolerance',
  category: 'Inventory',
  description: 'Compare physical SKU counts with book quantities, flag missing and unexpected counts, and apply explicit absolute and percentage tolerances.',
  schema: z.object({
    book:z.array(z.object({sku:id,units}).strict()).max(300),
    counted:z.array(z.object({sku:id,units}).strict()).max(300),
    absolute_units:units,
    proportional_basis_points:z.int().min(0).max(10000),
  }).strict(),
  example: {book:[{sku:'a',units:100},{sku:'b',units:10},{sku:'c',units:0}],counted:[{sku:'a',units:96},{sku:'b',units:13},{sku:'d',units:2}],absolute_units:2,proportional_basis_points:500},
  expected: {lines:[{sku:'a',delta:-4,allowed:5,status:'within_tolerance'},{sku:'b',delta:3,allowed:2,status:'recount'},{sku:'c',delta:null,allowed:null,status:'missing_count'},{sku:'d',delta:2,allowed:null,status:'unexpected_sku'}],recount_skus:['b','c','d']},
  run({ book, counted, absolute_units, proportional_basis_points }) {
    const records = new Map(book.map(row=>[row.sku,row.units]));
    const counts = new Map(counted.map(row=>[row.sku,row.units]));
    if (records.size!==book.length || counts.size!==counted.length) throw new Error('Each list must have unique SKUs.');
    const lines = book.map(({sku,units})=>{
      if (!counts.has(sku)) return {sku,delta:null,allowed:null,status:'missing_count'};
      const delta = counts.get(sku)-units;
      const allowed = Math.max(absolute_units,Math.floor(units*proportional_basis_points/10000));
      return {sku,delta,allowed,status:Math.abs(delta)>allowed?'recount':'within_tolerance'};
    });
    for (const {sku,units} of counted) {
      if (!records.has(sku)) lines.push({sku,delta:units,allowed:null,status:'unexpected_sku'});
    }
    return {lines,recount_skus:lines.filter(row=>row.status!=='within_tolerance').map(row=>row.sku)};
  },
};
