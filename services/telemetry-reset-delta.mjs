import { z } from 'zod';

export default {
  slug: "telemetry-reset-delta",
  name: "Telemetry Reset Delta",
  category: "Instrumentation",
  description: "Turn a sampled cumulative counter into increments while separating configured rollovers from unknown resets.",
  schema: z.object({modulus:z.int().positive().max(1e12).optional(),max_increment:z.int().positive().max(1e12),samples:z.array(z.object({at:z.int().nonnegative().max(1e12),value:z.int().nonnegative().max(1e12)})).min(2).max(400)}).strict(),
  example: {"modulus":100,"max_increment":20,"samples":[{"at":1,"value":95},{"at":2,"value":3},{"at":3,"value":10},{"at":4,"value":1}]},
  expected: {"increments":[{"at":2,"delta":8,"kind":"rollover"},{"at":3,"delta":7,"kind":"normal"},{"at":4,"delta":null,"kind":"unknown_reset"}],"known_total":15},
  run({modulus,max_increment,samples}) {
  if(modulus && samples.some(row=>row.value>=modulus))throw new Error('Counter values must be below the modulus.');
  const increments=[];
  let known_total=0;
  for(let i=1;i<samples.length;i++){
    const a=samples[i-1],b=samples[i];
    if(a.at>=b.at)throw new Error('Sample times must be strictly increasing.');
    let delta=b.value-a.value,kind='normal';
    if(delta<0){delta=modulus?delta+modulus:Infinity;kind='rollover';}
    if(delta>max_increment){kind=kind==='rollover'?'unknown_reset':'above_limit';delta=null;}
    known_total+=delta??0;
    increments.push({at:b.at,delta,kind});
  }
  return {increments,known_total};
},
};
