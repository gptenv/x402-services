import { z } from 'zod';

const line = z.object({
  id:z.string().min(1).max(80), sku:z.string().min(1).max(80),
  units:z.int().min(1).max(1000000), unit_cents:z.int().min(0).max(10000000), due_day:z.int().min(0).max(100000),
}).strict();

export default {
  slug: 'purchase-order-revision-diff',
  name: 'Purchase Order Revision Diff',
  category: 'Procurement',
  description: 'Compare purchase-order revisions by stable line ID and show additions, removals, field changes and exact order-value deltas.',
  schema: z.object({previous:z.array(line).max(200),current:z.array(line).max(200)}).strict(),
  example: {previous:[{id:'1',sku:'A',units:5,unit_cents:200,due_day:3},{id:'2',sku:'B',units:1,unit_cents:50,due_day:4}],current:[{id:'1',sku:'A',units:4,unit_cents:200,due_day:5},{id:'3',sku:'C',units:3,unit_cents:80,due_day:4}]},
  expected: {added:['3'],removed:['2'],changed:[{id:'1',fields:[{field:'units',before:5,after:4},{field:'due_day',before:3,after:5}],value_delta_cents:-200}],previous_total_cents:1050,current_total_cents:1040,order_delta_cents:-10},
  run({ previous,current }) {
    const before = new Map(previous.map(row=>[row.id,row]));
    const after = new Map(current.map(row=>[row.id,row]));
    if (before.size!==previous.length || after.size!==current.length) throw new Error('Line IDs must be unique per revision.');
    const added = [];
    const removed = previous.filter(row=>!after.has(row.id)).map(row=>row.id);
    const changed = [];
    for (const row of current) {
      const old = before.get(row.id);
      if (!old) {
        added.push(row.id);
        continue;
      }
      const fields = ['sku','units','unit_cents','due_day'].filter(field=>old[field]!==row[field])
        .map(field=>({field,before:old[field],after:row[field]}));
      if (fields.length) changed.push({id:row.id,fields,value_delta_cents:row.units*row.unit_cents-old.units*old.unit_cents});
    }
    const total = rows=>rows.reduce((sum,row)=>sum+row.units*row.unit_cents,0);
    const previous_total_cents = total(previous);
    const current_total_cents = total(current);
    return {added,removed,changed,previous_total_cents,current_total_cents,order_delta_cents:current_total_cents-previous_total_cents};
  },
};
