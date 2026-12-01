import { z } from 'zod';

const cents = z.int().min(0).max(100000000);
const units = z.int().min(1).max(1000000);

export default {
  slug: 'procurement-quote-landed-cost',
  name: 'Procurement Quote Landed Cost',
  category: 'Procurement',
  description: 'Rank eligible quotes by total landed cost using quantity price tiers, lead-time limits, and caller-supplied order and per-unit charges.',
  schema: z.object({
    demand:units,
    max_lead_days:z.int().min(0).max(3660),
    quotes:z.array(z.object({
      supplier:z.string().min(1).max(80),
      min_order:units,
      lead_days:z.int().min(0).max(3660),
      freight_cents:cents,
      extra_unit_cents:cents,
      tiers:z.array(z.object({from_units:units,unit_cents:cents}).strict()).min(1).max(50),
    }).strict()).max(100),
  }).strict(),
  example: {demand:100,max_lead_days:7,quotes:[
    {supplier:'A',min_order:20,lead_days:6,freight_cents:500,extra_unit_cents:30,tiers:[{from_units:20,unit_cents:500},{from_units:100,unit_cents:400}]},
    {supplier:'B',min_order:1,lead_days:4,freight_cents:0,extra_unit_cents:0,tiers:[{from_units:1,unit_cents:430}]},
    {supplier:'C',min_order:1,lead_days:8,freight_cents:0,extra_unit_cents:0,tiers:[{from_units:1,unit_cents:399}]},
  ]},
  expected: {ranked:[{supplier:'B',unit_cents:430,landed_cents:43000},{supplier:'A',unit_cents:400,landed_cents:43500}],excluded:[{supplier:'C',reason:'lead_time'}]},
  run({ demand, max_lead_days, quotes }) {
    if (new Set(quotes.map(quote => quote.supplier)).size !== quotes.length) throw new Error('Suppliers must be unique.');
    const ranked = [];
    const excluded = [];
    for (const {supplier, min_order, lead_days, freight_cents, extra_unit_cents, tiers} of quotes) {
      if (new Set(tiers.map(tier => tier.from_units)).size !== tiers.length) throw new Error('Quantity thresholds must be unique within each quote.');
      const tier = [...tiers].sort((a,b)=>b.from_units-a.from_units).find(row=>row.from_units<=demand);
      if (demand < min_order || !tier) {
        excluded.push({supplier,reason:'minimum_quantity'});
      } else if (lead_days > max_lead_days) {
        excluded.push({supplier,reason:'lead_time'});
      } else {
        ranked.push({supplier,unit_cents:tier.unit_cents,landed_cents:demand*(tier.unit_cents+extra_unit_cents)+freight_cents});
      }
    }
    ranked.sort((a,b)=>a.landed_cents-b.landed_cents);
    return { ranked, excluded };
  },
};
