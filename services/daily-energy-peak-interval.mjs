import { z } from 'zod';

export default {
  slug: "daily-energy-peak-interval",
  name: "Daily Energy Peak Interval",
  category: "Energy operations",
  description: "Convert fixed-duration meter intervals into average demand and identify the peak interval and daily recorded energy.",
  schema: z.object({minutes:z.int().positive().max(1440),intervals:z.array(z.object({start:z.int().nonnegative().max(1e9),watt_hours:z.int().nonnegative().max(1e10)})).min(1).max(300)}).strict(),
  example: {"minutes":15,"intervals":[{"start":0,"watt_hours":600},{"start":15,"watt_hours":900}]},
  expected: {"total_watt_hours":1500,"maximum_average_watts":3600,"peak_starts":[15],"missing_intervals":0},
  run({minutes,intervals}) {
  const rows=[...intervals].sort((a,b)=>a.start-b.start);
  let total_watt_hours=0,maximum=0,missing_intervals=0;
  for(const [i,row] of rows.entries()){
    if(i>0){
      const gap=(row.start-rows[i-1].start)/minutes;
      if(!Number.isInteger(gap)||gap<1)throw new Error('Intervals must be unique and aligned to the sampling period.');
      missing_intervals+=gap-1;
    }
    total_watt_hours+=row.watt_hours;maximum=Math.max(maximum,row.watt_hours);
  }
  return {total_watt_hours,maximum_average_watts:maximum*60/minutes,peak_starts:rows.filter(row=>row.watt_hours===maximum).map(row=>row.start),missing_intervals};
},
};
