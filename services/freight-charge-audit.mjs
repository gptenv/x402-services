import { z } from 'zod';

const cents = z.int().min(0).max(100000000);
const weight = z.int().min(1).max(100000000);
const zone = z.string().min(1).max(40);

export default {
  slug: 'freight-charge-audit',
  name: 'Freight Charge Audit',
  category: 'Logistics',
  description: 'Reprice carrier charges from supplied zone weight bands, a half-up fuel surcharge and explicit accessorial totals, then compare with invoiced freight.',
  schema: z.object({
    fuel_basis_points:z.int().min(0).max(100000),
    tariff:z.array(z.object({zone,through_grams:weight,base_cents:cents}).strict()).max(300),
    shipments:z.array(z.object({id:z.string().min(1).max(80),zone,billable_grams:weight,accessorial_cents:cents,invoiced_cents:cents}).strict()).max(200),
  }).strict(),
  example: {fuel_basis_points:500,tariff:[{zone:'A',through_grams:1000,base_cents:630},{zone:'A',through_grams:2000,base_cents:930}],shipments:[{id:'x',zone:'A',billable_grams:1000,accessorial_cents:10,invoiced_cents:700},{id:'y',zone:'A',billable_grams:2001,accessorial_cents:0,invoiced_cents:1200}]},
  expected: {rated_shipments:1,unrated_shipments:1,rated_variance_cents:28,shipments:[{id:'x',base_cents:630,fuel_cents:32,expected_cents:672,variance_cents:28},{id:'y',issue:'no_matching_band'}]},
  run({ fuel_basis_points,tariff,shipments }) {
    const bands = new Map();
    for (const row of tariff) {
      if (!bands.has(row.zone)) bands.set(row.zone,new Map());
      const zone = bands.get(row.zone);
      if (zone.has(row.through_grams)) throw new Error('Weight limits must be unique within a zone.');
      zone.set(row.through_grams,row.base_cents);
    }
    const schedules = new Map(Array.from(bands,([zone,weights])=>[zone,[...weights].sort(([a],[b])=>a-b)]));
    let rated_shipments = 0;
    let rated_variance_cents = 0;
    const results = shipments.map(({id,zone,billable_grams,accessorial_cents,invoiced_cents})=>{
      const band = schedules.get(zone)?.find(([limit])=>billable_grams<=limit);
      if (!band) return {id,issue:'no_matching_band'};
      const base_cents = band[1];
      const fuel_cents = Math.floor((base_cents*fuel_basis_points+5000)/10000);
      const expected_cents = base_cents+fuel_cents+accessorial_cents;
      const variance_cents = invoiced_cents-expected_cents;
      rated_shipments++;
      rated_variance_cents += variance_cents;
      return {id,base_cents,fuel_cents,expected_cents,variance_cents};
    });
    return {rated_shipments,unrated_shipments:results.length-rated_shipments,rated_variance_cents,shipments:results};
  },
};
