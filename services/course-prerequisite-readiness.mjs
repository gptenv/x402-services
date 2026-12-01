import { z } from 'zod';

export default {
  slug: "course-prerequisite-readiness",
  name: "Course Prerequisite Readiness",
  category: "Education",
  description: "List courses a learner can start now and the unmet prerequisites for each blocked course.",
  schema: z.object({completed:z.array(z.string().min(1).max(80)).max(400),courses:z.array(z.object({id:z.string().min(1).max(80),requires:z.array(z.string().min(1).max(80)).max(100)})).max(200)}).strict(),
  example: {"completed":["intro"],"courses":[{"id":"intro","requires":[]},{"id":"lab","requires":["intro"]},{"id":"studio","requires":["lab","intro"]}]},
  expected: {"ready":["lab"],"blocked":[{"id":"studio","missing":["lab"]}]},
  run({completed,courses}) {
  const done=new Set(completed);
  if(new Set(courses.map(row=>row.id)).size!==courses.length)throw new Error('Course IDs must be unique.');
  const ready=[],blocked=[];
  for(const {id,requires} of courses){
    if(requires.includes(id))throw new Error('A course cannot require itself.');
    if(done.has(id))continue;
    const missing=[...new Set(requires)].filter(course=>!done.has(course));
    if(missing.length)blocked.push({id,missing});else ready.push(id);
  }
  return {ready,blocked};
},
};
