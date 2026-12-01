import { z } from 'zod';

export default {
  slug: "saddle-stitch-page-map",
  name: "Saddle Stitch Page Map",
  category: "Print production",
  description: "Impose a booklet into front and back page pairs, inserting blanks when the page count is not a multiple of four.",
  schema: z.object({pages:z.number().int().positive().max(400),binding:z.enum(['left','right'])}).strict(),
  example: {"pages":6,"binding":"left"},
  expected: {"blank_pages":2,"sheets":[{"front":[null,1],"back":[2,null]},{"front":[6,3],"back":[4,5]}]},
  run({pages,binding}) {
  const padded=Math.ceil(pages/4)*4;
  const pair=(a,b)=>(binding==='left'?[a,b]:[b,a]).map(page=>page<=pages?page:null);
  const sheets=[];
  for(let i=0;i<padded/4;i++) sheets.push({front:pair(padded-2*i,1+2*i),back:pair(2+2*i,padded-1-2*i)});
  return {blank_pages:padded-pages,sheets};
},
};
