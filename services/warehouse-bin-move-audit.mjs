import { z } from 'zod';

export default {
  slug: "warehouse-bin-move-audit",
  name: "Warehouse Bin Move Audit",
  category: "Warehouse",
  description: "Replay SKU movements between bins and flag transfers that cannot be supported by the starting stock.",
  schema: z.object({stock:z.array(z.object({bin:z.string().min(1).max(80),sku:z.string().min(1).max(80),units:z.int().min(0).max(1e8)})).max(300),moves:z.array(z.object({from:z.string().min(1).max(80),to:z.string().min(1).max(80),sku:z.string().min(1).max(80),units:z.int().positive().max(1e8)})).max(300)}).strict(),
  example: {"stock":[{"bin":"A","sku":"p","units":10}],"moves":[{"from":"A","to":"B","sku":"p","units":6},{"from":"A","to":"C","sku":"p","units":7}]},
  expected: {"accepted":1,"rejected":[{"line":1,"available":4}],"stock":[{"bin":"A","sku":"p","units":4},{"bin":"B","sku":"p","units":6}]},
  run({stock,moves}) {
  const inventory=new Map();
  const key=(bin,sku)=>JSON.stringify([bin,sku]);
  for(const {bin,sku,units} of stock){
    const k=key(bin,sku);
    if(inventory.has(k))throw new Error('Starting stock must have unique bin and SKU pairs.');
    inventory.set(k,units);
  }
  const rejected=[];
  for(const [line,{from,to,sku,units}] of moves.entries()){
    if(from===to)throw new Error('Source and destination bins must differ.');
    const input=key(from,sku),output=key(to,sku), available=inventory.get(input)??0;
    if(available<units){rejected.push({line,available});continue;}
    inventory.set(input,available-units);
    inventory.set(output,(inventory.get(output)??0)+units);
  }
  return {accepted:moves.length-rejected.length,rejected,stock:[...inventory].map(([k,units])=>{
    const [bin,sku]=JSON.parse(k);return {bin,sku,units};
  })};
},
};
