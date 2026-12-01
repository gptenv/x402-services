import { z } from 'zod';

const day = z.int().min(0).max(100000);
const quantity = z.int().min(1).max(100000000);

export default {
  slug: 'supplier-delivery-scorecard',
  name: 'Supplier Delivery Scorecard',
  category: 'Procurement',
  description: 'Score due purchase-order lines by on-time and in-full delivery, taking split receipts and outstanding quantities into account.',
  schema: z.object({
    through_day:day,
    lines:z.array(z.object({
      line:z.string().min(1).max(80),due_day:day,ordered_units:quantity,
      receipts:z.array(z.object({day,units:quantity}).strict()).max(50),
    }).strict()).max(150),
  }).strict(),
  example: {through_day:12,lines:[{line:'a',due_day:10,ordered_units:8,receipts:[{day:9,units:4},{day:10,units:4}]},{line:'b',due_day:10,ordered_units:5,receipts:[{day:10,units:2},{day:11,units:2}]},{line:'c',due_day:13,ordered_units:5,receipts:[]}]},
  expected: {due_lines:2,otif_lines:1,otif_basis_points:5000,pending_lines:['c'],lines:[{line:'a',on_time_units:8,short_units:0,otif:true},{line:'b',on_time_units:2,short_units:1,otif:false}]},
  run({ through_day, lines }) {
    const due = [];
    const pending_lines = [];
    for (const {line, due_day, ordered_units, receipts} of lines) {
      if (due_day > through_day) {
        pending_lines.push(line);
        continue;
      }
      let received = 0;
      let on_time_units = 0;
      for (const {day, units} of receipts) {
        if (day <= through_day) received += units;
        if (day <= due_day) on_time_units += units;
      }
      due.push({line, on_time_units, short_units:Math.max(0, ordered_units-received), otif:on_time_units>=ordered_units});
    }
    const otif_lines = due.filter(row => row.otif).length;
    const otif_basis_points = due.length ? Math.round(10000 * otif_lines / due.length) : null;
    return { due_lines:due.length, otif_lines, otif_basis_points, pending_lines, lines:due };
  },
};
