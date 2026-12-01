import { z } from 'zod';

const node=z.string().min(1).max(80);

export default {
  slug: 'warehouse-pick-path',
  name: 'Warehouse Pick Path',
  category: 'Warehouse',
  description: 'Find the shortest aisle path between each consecutive stop in a fixed pick order using the supplied one-way or two-way aisle links.',
  schema: z.object({
    start:node,
    stops:z.array(node).max(40),
    links:z.array(z.object({from:node,to:node,meters:z.int().min(1).max(1000000),two_way:z.boolean()}).strict()).max(300),
  }).strict(),
  example: {start:'dock',stops:['a','b'],links:[{from:'dock',to:'a',meters:10,two_way:true},{from:'dock',to:'mid',meters:2,two_way:true},{from:'mid',to:'a',meters:5,two_way:true},{from:'a',to:'b',meters:2,two_way:false}]},
  expected: {total_meters:9,legs:[{from:'dock',to:'a',meters:7,path:['dock','mid','a']},{from:'a',to:'b',meters:2,path:['a','b']}]},
  run({ start, stops, links }) {
    const graph = new Map();
    const add = (from,to,meters) => {
      if (!graph.has(from)) graph.set(from,[]);
      graph.get(from).push({to,meters});
    };
    for (const {from,to,meters,two_way} of links) {
      add(from,to,meters);
      if (two_way) add(to,from,meters);
    }
    const shortest = (from,to) => {
      const distances = new Map([[from,0]]);
      const parents = new Map();
      const queue = new Set([from]);
      while (queue.size) {
        const current = Array.from(queue).reduce((best,item)=>distances.get(item)<distances.get(best)?item:best);
        queue.delete(current);
        if (current === to) {
          const path = [to];
          while (path.at(-1)!==from) path.push(parents.get(path.at(-1)));
          return {from,to,meters:distances.get(to),path:path.reverse()};
        }
        for (const link of graph.get(current) ?? []) {
          const distance = distances.get(current)+link.meters;
          if (distance >= (distances.get(link.to) ?? Infinity)) continue;
          distances.set(link.to,distance);
          parents.set(link.to,current);
          queue.add(link.to);
        }
      }
      return {from,to,meters:null,path:[]};
    };
    const origins = [start,...stops];
    const legs = stops.map((stop,index)=>shortest(origins[index],stop));
    const total_meters = legs.some(leg=>leg.meters===null) ? null : legs.reduce((sum,leg)=>sum+leg.meters,0);
    return {total_meters,legs};
  },
};
