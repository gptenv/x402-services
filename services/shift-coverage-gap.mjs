import { z } from 'zod';

export default {
  slug: "shift-coverage-gap",
  name: "Shift Coverage Gap",
  category: "Workforce operations",
  description: "Find exact understaffed intervals and uncovered person-minutes using already normalized shift timestamps.",
  schema: z.object({starts:z.number().int().nonnegative().max(1e9),ends:z.number().int().nonnegative().max(1e9),required:z.number().int().positive().max(200),shifts:z.array(z.object({worker:z.string().min(1).max(60),starts:z.number().int().nonnegative().max(1e9),ends:z.number().int().nonnegative().max(1e9)})).max(300)}).strict(),
  example: {"starts":540,"ends":600,"required":2,"shifts":[{"worker":"a","starts":540,"ends":600},{"worker":"b","starts":555,"ends":585}]},
  expected: {"gaps":[{"starts":540,"ends":555,"on_duty":1},{"starts":585,"ends":600,"on_duty":1}],"uncovered_person_minutes":30},
  run({starts,ends,required,shifts}) {
  if (starts>=ends || shifts.some(shift=>shift.starts>=shift.ends)) throw new Error('Intervals must have positive duration.');
  const events = new Map([[starts,[]],[ends,[]]]);
  for (const shift of shifts) {
    const start=Math.max(starts,shift.starts),end=Math.min(ends,shift.ends);
    if (start>=end) continue;
    for (const [time,delta] of [[start,1],[end,-1]]) {
      if (!events.has(time)) events.set(time,[]);
      events.get(time).push([shift.worker,delta]);
    }
  }
  const points = [...events.keys()].sort((a,b)=>a-b);
  const active = new Map();
  const gaps = [];
  let uncovered_person_minutes=0;
  for(let i=0;i<points.length-1;i++) {
    const t=points[i], next=points[i+1];
    for (const [worker,delta] of events.get(t)) {
      const count=(active.get(worker)??0)+delta;
      if(count) active.set(worker,count); else active.delete(worker);
    }
    if(active.size>=required) continue;
    uncovered_person_minutes+=(next-t)*(required-active.size);
    const prior=gaps.at(-1);
    if(prior?.ends===t && prior.on_duty===active.size) prior.ends=next;
    else gaps.push({starts:t,ends:next,on_duty:active.size});
  }
  return {gaps,uncovered_person_minutes};
},
};
