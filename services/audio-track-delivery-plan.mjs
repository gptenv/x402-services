import { z } from 'zod';

export default {
  slug: "audio-track-delivery-plan",
  name: "Audio Track Delivery Plan",
  category: "Media localization",
  description: "Select deliverable audio tracks per requested language and role, applying explicit language fallbacks in order.",
  schema: z.object({requests:z.array(z.object({language:z.string().min(1).max(40),role:z.enum(['main','description','commentary']),fallbacks:z.array(z.string().min(1).max(40)).max(20)})).max(100),tracks:z.array(z.object({id:z.string().min(1).max(80),language:z.string().min(1).max(40),role:z.enum(['main','description','commentary'])})).max(200)}).strict(),
  example: {"requests":[{"language":"fr-CA","role":"main","fallbacks":["fr"]},{"language":"fr","role":"description","fallbacks":["en"]}],"tracks":[{"id":"f","language":"fr","role":"main"},{"id":"e","language":"en","role":"main"}]},
  expected: {"selections":[{"language":"fr-CA","role":"main","track":"f","via":"fr"},{"language":"fr","role":"description","track":null,"via":null}]},
  run({requests,tracks}) {
  const normalize=key=>key.trim().toLowerCase();
  const key=(language,role)=>JSON.stringify([normalize(language),role]);
  const lookup=new Map();
  for(const {id,language,role} of tracks){
    const slot=key(language,role);
    if(lookup.has(slot))throw new Error('Supply one candidate per language and role.');
    lookup.set(slot,id);
  }
  const selections=requests.map(({language,role,fallbacks})=>{
    const via=[language,...fallbacks].find(candidate=>lookup.has(key(candidate,role)))??null;
    return {language,role,track:via===null?null:lookup.get(key(via,role)),via};
  });
  return {selections};
},
};
