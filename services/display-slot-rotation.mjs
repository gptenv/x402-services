import { z } from 'zod';

export default {
  slug: "display-slot-rotation",
  name: "Display Slot Rotation",
  category: "Digital signage",
  description: "Compile weighted content slots into a repeatable loop with media durations and explicit end timecodes.",
  schema: z.object({program:z.array(z.object({id:z.string().min(1).max(80),seconds:z.int().positive().max(1800),plays:z.int().positive().max(50)})).min(1).max(30)}).strict(),
  example: {"program":[{"id":"a","seconds":5,"plays":2},{"id":"b","seconds":7,"plays":1}]},
  expected: {"duration_seconds":17,"sequence":[{"id":"a","start":0,"end":5},{"id":"b","start":5,"end":12},{"id":"a","start":12,"end":17}]},
  run({program}) {
  if(new Set(program.map(row=>row.id)).size!==program.length)throw new Error('Content IDs must be unique.');
  const sequence=[];
  let duration_seconds=0;
  for(let pass=0;pass<Math.max(...program.map(row=>row.plays));pass++){
    for(const {id,seconds,plays} of program){
      if(pass>=plays)continue;
      const start=duration_seconds;duration_seconds+=seconds;
      sequence.push({id,start,end:duration_seconds});
    }
  }
  return {duration_seconds,sequence};
},
};
