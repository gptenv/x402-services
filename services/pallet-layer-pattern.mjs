import { z } from 'zod';

const side = z.int().min(1).max(10000);

export default {
  slug: 'pallet-layer-pattern',
  name: 'Pallet Layer Pattern',
  category: 'Logistics',
  description: 'Find the highest-count parallel-strip pattern for a single pallet layer, allowing mixed carton rotations and strips along either pallet axis.',
  schema: z.object({
    pallet_mm:z.tuple([side,side]),
    carton_mm:z.tuple([side,side]),
    edge_clearance_mm:z.int().min(0).max(10000),
  }).strict(),
  example: {pallet_mm:[10,10],carton_mm:[6,4],edge_clearance_mm:0},
  expected: {cartons:3,strip_axis:0,strips:[{count:1,depth_mm:6,cartons_per_strip:2},{count:1,depth_mm:4,cartons_per_strip:1}],remaining_mm:0},
  run({ pallet_mm, carton_mm, edge_clearance_mm }) {
    const usable = pallet_mm.map(side=>Math.max(0,side-edge_clearance_mm*2));
    const [first,second] = carton_mm;
    let best = {cartons:0,strip_axis:null,strips:[],remaining_mm:null};
    for (const axis of [0,1]) {
      const depth = usable[axis];
      const width = usable[1-axis];
      const firstAcross = Math.floor(width/second);
      const secondAcross = Math.floor(width/first);
      const maxFirst = firstAcross ? Math.floor(depth/first) : 0;
      for (let countFirst=maxFirst; countFirst>=0; countFirst--) {
        const countSecond = secondAcross ? Math.floor((depth-countFirst*first)/second) : 0;
        const cartons = countFirst*firstAcross+countSecond*secondAcross;
        if (cartons<=best.cartons) continue;
        const strips = [
          {count:countFirst,depth_mm:first,cartons_per_strip:firstAcross},
          {count:countSecond,depth_mm:second,cartons_per_strip:secondAcross},
        ].filter(strip=>strip.count>0);
        best = {cartons,strip_axis:axis,strips,remaining_mm:depth-countFirst*first-countSecond*second};
      }
    }
    return best;
  },
};
