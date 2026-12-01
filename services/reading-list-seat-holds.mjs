import { z } from 'zod';

export default {
  slug: "reading-list-seat-holds",
  name: "Reading List Seat Holds",
  category: "Libraries",
  description: "Plan simultaneous license capacity for overlapping course reading windows and report the exact shortages.",
  schema: z.object({capacity:z.int().nonnegative().max(1e6),windows:z.array(z.object({class_id:z.string().min(1).max(80),first_day:z.int().nonnegative().max(1e6),last_day:z.int().nonnegative().max(1e6),seats:z.int().positive().max(1e6)})).max(200)}).strict(),
  example: {"capacity":30,"windows":[{"class_id":"art","first_day":1,"last_day":3,"seats":18},{"class_id":"music","first_day":3,"last_day":5,"seats":20}]},
  expected: {"peak_seats":38,"shortages":[{"first_day":3,"last_day":3,"seats_needed":38,"extra_seats":8,"classes":["art","music"]}]},
  run({capacity,windows}) {
  if(windows.some(row=>row.first_day>row.last_day) || new Set(windows.map(row=>row.class_id)).size!==windows.length)throw new Error('Each class needs a unique ID and a valid inclusive window.');
  const days=[...new Set(windows.flatMap(row=>[row.first_day,row.last_day+1]))].sort((a,b)=>a-b);
  let peak_seats=0;
  const shortages=[];
  for(let i=0;i<days.length-1;i++){
    const active=windows.filter(row=>row.first_day<=days[i]&&days[i]<=row.last_day);
    const seats_needed=active.reduce((sum,row)=>sum+row.seats,0);
    peak_seats=Math.max(peak_seats,seats_needed);
    if(seats_needed>capacity)shortages.push({first_day:days[i],last_day:days[i+1]-1,seats_needed,extra_seats:seats_needed-capacity,classes:active.map(row=>row.class_id)});
  }
  return {peak_seats,shortages};
},
};
