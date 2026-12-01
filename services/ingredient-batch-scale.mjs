import { z } from 'zod';

export default {
  slug: "ingredient-batch-scale",
  name: "Ingredient Batch Scale",
  category: "Food production",
  description: "Scale a recipe across multiple output batches and report purchasing increments and unused ingredient quantity.",
  schema: z.object({servings:z.int().positive().max(1e6),batch_outputs:z.array(z.int().positive().max(1e6)).min(1).max(40),ingredients:z.array(z.object({id:z.string().min(1).max(80),base_grams:z.int().nonnegative().max(1e7),purchase_grams:z.int().positive().max(1e8)})).max(150)}).strict(),
  example: {"servings":10,"batch_outputs":[15,5],"ingredients":[{"id":"flour","base_grams":400,"purchase_grams":500}]},
  expected: {"total_servings":20,"ingredients":[{"id":"flour","batch_grams":[600,200],"needed_grams":800,"purchase_units":2,"unused_grams":200}]},
  run({servings,batch_outputs,ingredients}) {
  const total_servings=batch_outputs.reduce((sum,n)=>sum+n,0);
  return {total_servings,ingredients:ingredients.map(({id,base_grams,purchase_grams})=>{
    const batch_grams=batch_outputs.map(output=>Math.ceil(base_grams*output/servings));
    const needed_grams=batch_grams.reduce((sum,n)=>sum+n,0),purchase_units=Math.ceil(needed_grams/purchase_grams);
    return {id,batch_grams,needed_grams,purchase_units,unused_grams:purchase_units*purchase_grams-needed_grams};
  })};
},
};
