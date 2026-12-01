import { z } from 'zod';

export default {
  slug: "edit-decision-duration",
  name: "Edit Decision Duration",
  category: "Video postproduction",
  description: "Compute the frame length of an edit list with speed changes, then subtract shared transition overlaps and flag invalid transitions.",
  schema: z.object({clips:z.array(z.object({id:z.string().min(1).max(80),source_frames:z.int().positive().max(1e7),rate_percent:z.int().min(1).max(10000),overlap_previous:z.int().nonnegative().max(1e7)})).min(1).max(200)}).strict(),
  example: {"clips":[{"id":"a","source_frames":120,"rate_percent":100,"overlap_previous":0},{"id":"b","source_frames":100,"rate_percent":200,"overlap_previous":10}]},
  expected: {"frames":160,"clips":[{"id":"a","start":0,"end":120},{"id":"b","start":110,"end":160}]},
  run({clips}) {
  const timeline=[];
  let frames=0, priorLength=0, priorOverlap=0;
  for(const {id,source_frames,rate_percent,overlap_previous} of clips){
    const length=Math.ceil(source_frames*100/rate_percent);
    if(overlap_previous>=length || overlap_previous>priorLength-priorOverlap)throw new Error('A transition exceeds the adjacent clip coverage.');
    const start=frames-overlap_previous;
    frames=start+length;
    timeline.push({id,start,end:frames});
    priorLength=length;priorOverlap=overlap_previous;
  }
  return {frames,clips:timeline};
},
};
