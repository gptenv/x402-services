import { z } from 'zod';

export default {
  slug: "image-alt-text-audit",
  name: "Image Alt Text Audit",
  category: "Accessibility QA",
  description: "Find missing alt text on informative images, unexpected text on decorative assets, and reused copy across distinct assets.",
  schema: z.object({images:z.array(z.object({asset:z.string().min(1).max(160),context:z.string().min(1).max(160),decorative:z.boolean(),alt:z.string().max(1000).nullable()})).min(1).max(500)}).strict(),
  example: {"images":[{"asset":"hero","context":"home","decorative":false,"alt":""},{"asset":"logo","context":"footer","decorative":false,"alt":"Company"},{"asset":"mark","context":"header","decorative":false,"alt":"company"},{"asset":"flourish","context":"home","decorative":true,"alt":"Flourish"}]},
  expected: {"missing":[{"asset":"hero","context":"home"}],"decorative_with_text":[{"asset":"flourish","context":"home"}],"reused":[{"text":"company","assets":["logo","mark"]}]},
  run({images}) {
  const missing=[],decorative_with_text=[],texts=new Map();
  for(const {asset,context,decorative,alt} of images){
    const text=(alt??'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
    if(decorative){if(text)decorative_with_text.push({asset,context});continue;}
    if(!text){missing.push({asset,context});continue;}
    if(!texts.has(text))texts.set(text,new Set());
    texts.get(text).add(asset);
  }
  const reused=[...texts].filter(([,assets])=>assets.size>1).map(([text,assets])=>({text,assets:[...assets]}));
  return {missing,decorative_with_text,reused};
},
};
