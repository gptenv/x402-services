import { z } from 'zod';

export default {
  slug: "podcast-break-window",
  name: "Podcast Break Window",
  category: "Audio production",
  description: "Choose the nearest legal ad-break start without crossing editorial blocks or exceeding the episode duration.",
  schema: z.object({duration:z.number().int().positive().max(86400),break_seconds:z.number().int().positive().max(3600),target:z.number().int().nonnegative().max(86400),blocked:z.array(z.object({start:z.number().int().nonnegative().max(86400),end:z.number().int().nonnegative().max(86400)})).max(300)}).strict(),
  example: {"duration":120,"break_seconds":15,"target":50,"blocked":[{"start":45,"end":60},{"start":70,"end":90}]},
  expected: {"start":30,"end":45,"distance_seconds":20},
  run({duration,break_seconds,target,blocked}) {
  if(target>duration || blocked.some(row=>row.start>=row.end || row.end>duration)) throw new Error('Times must be within the episode.');
  let best = null;
  let cursor = 0;
  for (const row of [...blocked,{start:duration,end:duration}].sort((a,b)=>a.start-b.start)) {
    const last = row.start-break_seconds;
    if(last>=cursor) {
      const start=Math.min(last,Math.max(cursor,target));
      const distance_seconds=Math.abs(start-target);
      if(!best || distance_seconds<best.distance_seconds) best={start,end:start+break_seconds,distance_seconds};
    }
    cursor=Math.max(cursor,row.end);
  }
  return best ?? {start:null,end:null,distance_seconds:null};
},
};
