import { z } from 'zod';

export default {
  slug: "subscription-renewal-cohort",
  name: "Subscription Renewal Cohort",
  category: "Membership operations",
  description: "Group subscription records by renewal month and distinguish active, paused and expiring access through a stated month.",
  schema: z.object({through_month:z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),subscriptions:z.array(z.object({id:z.string().min(1).max(80),renewal_month:z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),status:z.enum(['active','paused','expires'])})).max(400)}).strict(),
  example: {"through_month":"2027-03","subscriptions":[{"id":"a","renewal_month":"2027-02","status":"active"},{"id":"b","renewal_month":"2027-02","status":"expires"},{"id":"c","renewal_month":"2027-04","status":"paused"}]},
  expected: {"months":[{"month":"2027-02","renewals":["a"],"expiring":["b"],"paused":[]}],"later":["c"]},
  run({through_month,subscriptions}) {
  if(new Set(subscriptions.map(row=>row.id)).size!==subscriptions.length)throw new Error('Subscription IDs must be unique.');
  const months=new Map(),later=[];
  for(const {id,renewal_month:month,status} of subscriptions){
    if(month>through_month){later.push(id);continue;}
    if(!months.has(month))months.set(month,{month,renewals:[],expiring:[],paused:[]});
    months.get(month)[{active:'renewals',expires:'expiring',paused:'paused'}[status]].push(id);
  }
  return {months:[...months.values()].sort((a,b)=>a.month.localeCompare(b.month)),later};
},
};
