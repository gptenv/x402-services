import { z } from 'zod';

export default {
  slug: "kiln-shelf-capacity",
  name: "Kiln Shelf Capacity",
  category: "Studio operations",
  description: "Assign ordered workpieces to shelves using supplied footprint and load limits, then flag pieces that need a different shelf.",
  schema: z.object({shelves:z.array(z.object({id:z.string().min(1).max(80),area_cm2:z.int().positive().max(1e6),grams:z.int().positive().max(1e8)})).min(1).max(80),items:z.array(z.object({id:z.string().min(1).max(80),area_cm2:z.int().positive().max(1e6),grams:z.int().positive().max(1e8)})).max(250)}).strict(),
  example: {"shelves":[{"id":"top","area_cm2":100,"grams":50},{"id":"low","area_cm2":120,"grams":90}],"items":[{"id":"vase","area_cm2":30,"grams":70},{"id":"cup","area_cm2":50,"grams":10}]},
  expected: {"shelves":[{"id":"top","items":["cup"],"remaining_area_cm2":50,"remaining_grams":40},{"id":"low","items":["vase"],"remaining_area_cm2":90,"remaining_grams":20}],"unplaced":[]},
  run({shelves,items}) {
  if(new Set(shelves.map(s=>s.id)).size!==shelves.length||new Set(items.map(i=>i.id)).size!==items.length)throw new Error('Shelf and item IDs must be unique.');
  const plan=shelves.map(({id,area_cm2,grams})=>({id,items:[],remaining_area_cm2:area_cm2,remaining_grams:grams}));
  const unplaced=[];
  for(const item of items){
    const shelf=plan.find(row=>row.remaining_area_cm2>=item.area_cm2&&row.remaining_grams>=item.grams);
    if(!shelf){unplaced.push(item.id);continue;}
    shelf.items.push(item.id);shelf.remaining_area_cm2-=item.area_cm2;shelf.remaining_grams-=item.grams;
  }
  return {shelves:plan,unplaced};
},
};
