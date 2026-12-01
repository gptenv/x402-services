import { z } from 'zod';

export default {
  slug: "calendar-buffer-conflicts",
  name: "Calendar Buffer Conflicts",
  category: "Scheduling",
  description: "Find room bookings that conflict once setup and teardown buffers are applied, including otherwise nonoverlapping bookings.",
  schema: z.object({bookings:z.array(z.object({id:z.string().min(1).max(60),room:z.string().min(1).max(60),start:z.number().int().nonnegative().max(1e9),end:z.number().int().nonnegative().max(1e9),setup:z.number().int().nonnegative().max(1440),teardown:z.number().int().nonnegative().max(1440)})).max(200)}).strict(),
  example: {"bookings":[{"id":"a","room":"main","start":60,"end":80,"setup":0,"teardown":10},{"id":"b","room":"main","start":85,"end":110,"setup":5,"teardown":0},{"id":"c","room":"side","start":85,"end":90,"setup":0,"teardown":0}]},
  expected: {"conflicts":[{"room":"main","first":"a","second":"b","start":80,"end":90,"buffer_only":true}]},
  run({bookings}) {
  if(new Set(bookings.map(row=>row.id)).size!==bookings.length || bookings.some(row=>row.start>=row.end))throw new Error('Bookings need unique IDs and positive duration.');
  const sorted=[...bookings].sort((a,b)=>(a.start-a.setup)-(b.start-b.setup));
  const conflicts=[];
  for(const [i,first] of sorted.entries()){
    for(let j=i+1;j<sorted.length;j++){
      const second=sorted[j],start=second.start-second.setup;
      if(start>=first.end+first.teardown)break;
      if(first.room!==second.room)continue;
      const buffer_only=Math.min(first.end,second.end)<=Math.max(first.start,second.start);
      conflicts.push({room:first.room,first:first.id,second:second.id,start,end:Math.min(first.end+first.teardown,second.end+second.teardown),buffer_only});
    }
  }
  return {conflicts};
},
};
