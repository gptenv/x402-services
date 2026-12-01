import { z } from 'zod';

export default {
  slug: "citation-locator-audit",
  name: "Citation Locator Audit",
  category: "Research publishing",
  description: "Check cited source IDs and page ranges against an evidence register and find sources never cited.",
  schema: z.object({sources:z.array(z.object({id:z.string().min(1).max(80),pages:z.number().int().positive().max(1e6)})).max(400),citations:z.array(z.object({source:z.string().min(1).max(80),first:z.number().int().positive().max(1e6),last:z.number().int().positive().max(1e6)})).max(500)}).strict(),
  example: {"sources":[{"id":"report","pages":12},{"id":"index","pages":50}],"citations":[{"source":"report","first":10,"last":13},{"source":"absent","first":1,"last":1}]},
  expected: {"problems":[{"index":0,"reason":"page_range_out_of_bounds"},{"index":1,"reason":"unknown_source"}],"uncited":["index"]},
  run({sources,citations}) {
  const limits=new Map(sources.map(source=>[source.id,source.pages]));
  if(limits.size!==sources.length) throw new Error('Source IDs must be unique.');
  const used=new Set(),problems=[];
  for(const [index,citation] of citations.entries()){
    const pages=limits.get(citation.source);
    if(!pages){problems.push({index,reason:'unknown_source'});continue;}
    used.add(citation.source);
    if(citation.first>citation.last || citation.last>pages)problems.push({index,reason:'page_range_out_of_bounds'});
  }
  return {problems,uncited:sources.filter(source=>!used.has(source.id)).map(source=>source.id)};
},
};
