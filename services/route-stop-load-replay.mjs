import { z } from 'zod';

export default {
  slug: "route-stop-load-replay",
  name: "Route Stop Load Replay",
  category: "Logistics",
  description: "Replay vehicle pickups and drop-offs in stop order and report capacity breaches and unloads that exceed the onboard amount.",
  schema: z.object({capacity:z.int().nonnegative().max(1e8),initial:z.int().nonnegative().max(1e8),stops:z.array(z.object({id:z.string().min(1).max(80),pickup:z.int().nonnegative().max(1e8),drop:z.int().nonnegative().max(1e8)})).max(250)}).strict(),
  example: {"capacity":10,"initial":8,"stops":[{"id":"a","pickup":5,"drop":2},{"id":"b","pickup":0,"drop":13}]},
  expected: {"load":[{"stop":"a","after":11},{"stop":"b","after":null}],"issues":[{"stop":"a","reason":"capacity_exceeded","units":1},{"stop":"b","reason":"drop_exceeds_load","units":2}],"final":11},
  run({capacity,initial,stops}) {
  let current=initial;
  const load=[],issues=[];
  if(initial>capacity)issues.push({stop:null,reason:'capacity_exceeded',units:initial-capacity});
  for(const {id,pickup,drop} of stops){
    if(drop>current){issues.push({stop:id,reason:'drop_exceeds_load',units:drop-current});load.push({stop:id,after:null});continue;}
    current=current-drop+pickup;
    load.push({stop:id,after:current});
    if(current>capacity)issues.push({stop:id,reason:'capacity_exceeded',units:current-capacity});
  }
  return {load,issues,final:current};
},
};
