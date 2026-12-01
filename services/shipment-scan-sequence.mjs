import { z } from 'zod';

const stage = z.enum(['accepted','in_transit','out_for_delivery','delivered']);
const stages = stage.options;

export default {
  slug: 'shipment-scan-sequence',
  name: 'Shipment Scan Sequence',
  category: 'Logistics',
  description: 'Audit the event sequence for one outbound parcel journey and report duplicate, out-of-order and missing scan stages.',
  schema: z.object({
    scans:z.array(z.object({stage,minute:z.int().min(0).max(100000000)}).strict()).max(300),
  }).strict(),
  example: {scans:[{stage:'accepted',minute:10},{stage:'delivered',minute:40},{stage:'in_transit',minute:45},{stage:'delivered',minute:40}]},
  expected: {latest_stage:'delivered',missing_prior_stages:['out_for_delivery'],issues:[{index:3,reason:'duplicate'},{index:2,reason:'stage_regression'}]},
  run({ scans }) {
    const chronological = scans.map((scan,index)=>({...scan,index})).sort((a,b)=>a.minute-b.minute);
    let furthest = -1;
    const seen = new Set();
    const observed = new Set();
    const issues = [];
    for (const {stage, minute, index} of chronological) {
      const key = stage + '/' + minute;
      const position = stages.indexOf(stage);
      if (seen.has(key)) {
        issues.push({index,reason:'duplicate'});
        continue;
      }
      seen.add(key);
      observed.add(stage);
      if (position < furthest) issues.push({index,reason:'stage_regression'});
      furthest = Math.max(furthest, position);
    }
    return { latest_stage:stages[furthest] ?? null, missing_prior_stages:stages.slice(0, Math.max(0,furthest)).filter(item=>!observed.has(item)), issues };
  },
};
