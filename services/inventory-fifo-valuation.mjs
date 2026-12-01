import { z } from 'zod';

const id=z.string().min(1).max(80);
const count=z.int().min(1).max(1000000);
const cents=z.int().min(0).max(10000000);

export default {
  slug: 'inventory-fifo-valuation',
  name: 'Inventory FIFO Valuation',
  category: 'Accounting',
  description: 'Replay stock receipts and issues for one SKU, costing issues from the oldest available receipt layers and flagging issues that exceed stock.',
  schema: z.object({
    events:z.array(z.discriminatedUnion('type',[
      z.object({type:z.literal('receipt'),id,units:count,unit_cents:cents}).strict(),
      z.object({type:z.literal('issue'),id,units:count}).strict(),
    ])).max(300),
  }).strict(),
  example: {events:[{type:'receipt',id:'r1',units:3,unit_cents:100},{type:'receipt',id:'r2',units:5,unit_cents:120},{type:'issue',id:'out',units:4},{type:'issue',id:'fail',units:7}]},
  expected: {issued_cost_cents:420,closing_value_cents:480,closing_units:4,layers:[{id:'r2',units:4,unit_cents:120}],issues:[{id:'out',cost_cents:420},{id:'fail',cost_cents:null,short_units:3}]},
  run({ events }) {
    if (new Set(events.map(event=>event.id)).size!==events.length) throw new Error('Event IDs must be unique.');
    const receipts = [];
    const issues = [];
    let closing_units = 0;
    let issued_cost_cents = 0;
    let oldest = 0;
    for (const event of events) {
      if (event.type==='receipt') {
        receipts.push({id:event.id,units:event.units,unit_cents:event.unit_cents});
        closing_units += event.units;
        continue;
      }
      if (event.units>closing_units) {
        issues.push({id:event.id,cost_cents:null,short_units:event.units-closing_units});
        continue;
      }
      let remaining = event.units;
      let cost_cents = 0;
      while (remaining) {
        const layer = receipts[oldest];
        const used = Math.min(remaining,layer.units);
        layer.units -= used;
        remaining -= used;
        cost_cents += used*layer.unit_cents;
        if (!layer.units) oldest++;
      }
      closing_units -= event.units;
      issued_cost_cents += cost_cents;
      issues.push({id:event.id,cost_cents});
    }
    const layers = receipts.slice(oldest);
    const closing_value_cents = layers.reduce((sum,row)=>sum+row.units*row.unit_cents,0);
    return {issued_cost_cents,closing_value_cents,closing_units,layers,issues};
  },
};
