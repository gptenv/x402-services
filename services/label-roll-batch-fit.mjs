import { z } from 'zod';

export default {
  slug: "label-roll-batch-fit",
  name: "Label Roll Batch Fit",
  category: "Manufacturing",
  description: "Estimate labeling run length with setup waste per design and a mandatory leader on each roll.",
  schema: z.object({roll_length_mm:z.int().positive().max(1e7),leader_mm:z.int().nonnegative().max(1e7),pitch_mm:z.int().positive().max(1e6),rolls:z.int().nonnegative().max(1e4),designs:z.array(z.object({id:z.string().min(1).max(80),labels:z.int().nonnegative().max(1e7),setup_labels:z.int().nonnegative().max(1e6)})).max(250)}).strict(),
  example: {"roll_length_mm":1000,"leader_mm":20,"pitch_mm":50,"rolls":2,"designs":[{"id":"a","labels":25,"setup_labels":1},{"id":"b","labels":11,"setup_labels":2}]},
  expected: {"capacity_per_roll":19,"slots_needed":39,"minimum_rolls":3,"additional_rolls":1},
  run({roll_length_mm,leader_mm,pitch_mm,rolls,designs}) {
  const capacity_per_roll=Math.floor((roll_length_mm-leader_mm)/pitch_mm);
  if(capacity_per_roll<=0) throw new Error('A roll must hold at least one label after its leader.');
  if(new Set(designs.map(row=>row.id)).size!==designs.length)throw new Error('Design IDs must be unique.');
  const slots_needed=designs.reduce((sum,{labels,setup_labels})=>sum+(labels?labels+setup_labels:0),0);
  const minimum_rolls=Math.ceil(slots_needed/capacity_per_roll);
  return {capacity_per_roll,slots_needed,minimum_rolls,additional_rolls:Math.max(0,minimum_rolls-rolls)};
},
};
