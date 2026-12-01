import { z } from 'zod';

const sides = z.tuple([
  z.int().min(1).max(100000),
  z.int().min(1).max(100000),
  z.int().min(1).max(100000),
]);
const permutations = [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];

export default {
  slug: 'carton-orientation-fit',
  name: 'Carton Orientation Fit',
  category: 'Logistics',
  description: 'Find the smallest listed carton that fits one rectangular item plus per-side padding, with optional upright-only rotation.',
  schema: z.object({
    item_mm: sides,
    padding_mm: z.int().min(0).max(10000),
    upright: z.boolean(),
    cartons: z.array(z.object({id:z.string().min(1).max(80),inner_mm:sides}).strict()).max(200),
  }).strict(),
  example: {item_mm:[9,5,3],padding_mm:1,upright:true,cartons:[{id:'large',inner_mm:[12,8,5]},{id:'favored',inner_mm:[7,11,5]},{id:'flat',inner_mm:[12,8,4]}]},
  expected: { selected:{id:'favored',oriented_item_mm:[5,9,3],spare_mm:[0,0,0]}, fitting_cartons:2 },
  run({ item_mm, padding_mm, upright, cartons }) {
    const choices = [];
    for (const {id, inner_mm} of cartons) {
      const rotation = permutations.find(order => (!upright || order[2] === 2)
        && order.every((itemAxis, cartonAxis) => item_mm[itemAxis] + 2 * padding_mm <= inner_mm[cartonAxis]));
      if (!rotation) continue;
      const oriented_item_mm = rotation.map(axis => item_mm[axis]);
      const spare_mm = inner_mm.map((side, axis) => side - oriented_item_mm[axis] - 2 * padding_mm);
      choices.push({volume:inner_mm[0] * inner_mm[1] * inner_mm[2], fit:{id, oriented_item_mm, spare_mm}});
    }
    choices.sort((a, b) => a.volume - b.volume);
    return { selected:choices[0]?.fit ?? null, fitting_cartons: choices.length };
  },
};
