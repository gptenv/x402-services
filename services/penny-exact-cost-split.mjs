import { z } from 'zod';

export default {
  slug: "penny-exact-cost-split",
  name: "Penny Exact Cost Split",
  category: "Accounting",
  description: "Allocate one integer-cent bill by weights with deterministic rounding and exact totals.",
  schema: z.object({cents:z.number().int().min(0).max(1e12),shares:z.array(z.object({id:z.string().min(1).max(60),weight:z.number().int().positive().max(1e9)})).min(1).max(200)}).strict(),
  example: {"cents":100,"shares":[{"id":"a","weight":1},{"id":"b","weight":1},{"id":"c","weight":1}]},
  expected: {"cents":100,"allocations":[{"id":"a","cents":34},{"id":"b","cents":33},{"id":"c","cents":33}]},
  run({cents,shares}) {
  if (new Set(shares.map(row=>row.id)).size!==shares.length) throw new Error('Share IDs must be unique.');
  const total = shares.reduce((sum,row)=>sum+BigInt(row.weight),0n);
  const parts = shares.map(({id,weight},index)=>{
    const product = BigInt(cents)*BigInt(weight);
    return {id,index,cents:Number(product/total),remainder:product%total};
  });
  const left = cents-parts.reduce((sum,row)=>sum+row.cents,0);
  const priority = [...parts].sort((a,b)=>a.remainder===b.remainder?a.index-b.index:a.remainder>b.remainder?-1:1);
  for (const row of priority.slice(0,left)) row.cents++;
  return {cents,allocations:parts.map(({id,cents})=>({id,cents}))};
},
};
