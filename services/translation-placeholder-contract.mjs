import { z } from 'zod';

export default {
  slug: "translation-placeholder-contract",
  name: "Translation Placeholder Contract",
  category: "Localization QA",
  description: "Check translated UI strings for missing, extra or repeated template tokens without interpreting the translated text.",
  schema: z.object({messages:z.array(z.object({key:z.string().min(1).max(80),source:z.string().max(1500),translation:z.string().max(1500)})).max(120)}).strict(),
  example: {"messages":[{"key":"cart","source":"{name}: {count} items","translation":"{count} articles pour {name}"},{"key":"error","source":"{id} is invalid","translation":"Erreur {id} ({id})"}]},
  expected: {"matches":false,"issues":[{"key":"error","token":"id","expected":1,"actual":2}]},
  run({messages}) {
  if(new Set(messages.map(row=>row.key)).size!==messages.length)throw new Error('Message keys must be unique.');
  const tokens=text=>{
    const counts=new Map();
    for(const [,name] of text.matchAll(/(?<!\{)\{([a-zA-Z_][a-zA-Z0-9_.-]*)\}(?!\})/g))counts.set(name,(counts.get(name)??0)+1);
    return counts;
  };
  const issues=[];
  for(const {key,source,translation} of messages){
    const before=tokens(source),after=tokens(translation);
    for(const token of new Set([...before.keys(),...after.keys()])){
      const expected=before.get(token)??0,actual=after.get(token)??0;
      if(expected!==actual)issues.push({key,token,expected,actual});
    }
  }
  return {matches:issues.length===0,issues};
},
};
