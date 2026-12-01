import { z } from 'zod';

export default {
  slug: "supplier-case-pack-order",
  name: "Supplier Case Pack Order",
  category: "Procurement",
  description: "Round reorder demand to case packs, honor supplier minimums, and show units above the reorder target.",
  schema: z.object({items:z.array(z.object({sku:z.string().min(1).max(80),on_hand:z.int().nonnegative().max(1e7),on_order:z.int().nonnegative().max(1e7),target:z.int().nonnegative().max(1e7),pack:z.int().positive().max(1e7),minimum_cases:z.int().nonnegative().max(1e6)})).max(200)}).strict(),
  example: {"items":[{"sku":"a","on_hand":15,"on_order":5,"target":31,"pack":6,"minimum_cases":3},{"sku":"b","on_hand":5,"on_order":4,"target":8,"pack":5,"minimum_cases":2}]},
  expected: {"orders":[{"sku":"a","cases":3,"units":18,"above_target":7}],"already_covered":["b"]},
  run({items}) {
  if(new Set(items.map(row=>row.sku)).size!==items.length)throw new Error('SKUs must be unique.');
  const orders=[],already_covered=[];
  for(const {sku,on_hand,on_order,target,pack,minimum_cases} of items){
    const demand=target-on_hand-on_order;
    if(demand<=0){already_covered.push(sku);continue;}
    const cases=Math.max(minimum_cases,Math.ceil(demand/pack)),units=cases*pack;
    orders.push({sku,cases,units,above_target:units-demand});
  }
  return {orders,already_covered};
},
};
