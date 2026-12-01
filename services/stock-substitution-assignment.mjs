import { z } from 'zod';

const id=z.string().min(1).max(80);
const units=z.int().min(0).max(100000000);

export default {
  slug: 'stock-substitution-assignment',
  name: 'Stock Substitution Assignment',
  category: 'Inventory',
  description: 'Maximize fulfilled demand units across order lines that can accept specific substitute SKUs, with exact allocation and shortage details.',
  schema: z.object({
    stock:z.array(z.object({sku:id,units}).strict()).max(80),
    demand:z.array(z.object({id,units:units.min(1),acceptable_skus:z.array(id).min(1).max(8)}).strict()).max(30),
  }).strict(),
  example: {stock:[{sku:'A',units:2},{sku:'B',units:3}],demand:[{id:'flex',units:3,acceptable_skus:['A','B']},{id:'A-only',units:2,acceptable_skus:['A']}]},
  expected: {fulfilled_units:5,lines:[{id:'flex',assignments:[{sku:'B',units:3}],short_units:0},{id:'A-only',assignments:[{sku:'A',units:2}],short_units:0}]},
  run({ stock, demand }) {
    const lineOffset = 1;
    const stockOffset = demand.length + lineOffset;
    const sink = stockOffset + stock.length;
    const graph = Array.from({length:sink+1},()=>[]);
    const stockNodes = new Map(stock.map((row,index)=>[row.sku,stockOffset+index]));
    if (stockNodes.size!==stock.length || new Set(demand.map(row=>row.id)).size!==demand.length) {
      throw new Error('Stock SKUs and demand IDs must be unique.');
    }
    const connect = (from,to,capacity) => {
      const forward = {to,capacity,reverse:graph[to].length};
      graph[to].push({to:from,capacity:0,reverse:graph[from].length});
      graph[from].push(forward);
      return forward;
    };
    stock.forEach((row,index)=>connect(stockOffset+index,sink,row.units));
    const demandLinks = demand.map(({units,acceptable_skus},index)=>{
      const line = lineOffset+index;
      const available = [...new Set(acceptable_skus)].filter(sku=>stockNodes.has(sku));
      connect(0,line,units);
      return available.map(sku=>({sku,edge:connect(line,stockNodes.get(sku),units)}));
    });
    let fulfilled_units = 0;
    while (true) {
      const parents = new Map([[0,null]]);
      const queue = [0];
      for (let index=0; index<queue.length && !parents.has(sink); index++) {
        const from = queue[index];
        for (const edge of graph[from]) {
          if (edge.capacity===0 || parents.has(edge.to)) continue;
          parents.set(edge.to,{from,edge});
          queue.push(edge.to);
        }
      }
      if (!parents.has(sink)) break;
      const path = [];
      for (let current=sink; current!==0; ) {
        const parent = parents.get(current);
        path.push(parent.edge);
        current = parent.from;
      }
      const moved = Math.min(...path.map(edge=>edge.capacity));
      for (const edge of path) {
        edge.capacity -= moved;
        graph[edge.to][edge.reverse].capacity += moved;
      }
      fulfilled_units += moved;
    }
    const lines = demand.map(({id,units},index)=>{
      const assignments = demandLinks[index].map(({sku,edge})=>({sku,units:graph[edge.to][edge.reverse].capacity}))
        .filter(row=>row.units>0);
      return {id,assignments,short_units:units-assignments.reduce((sum,row)=>sum+row.units,0)};
    });
    return {fulfilled_units,lines};
  },
};
