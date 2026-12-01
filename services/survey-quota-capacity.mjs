import { z } from 'zod';

export default {
  slug: "survey-quota-capacity",
  name: "Survey Quota Capacity",
  category: "Research operations",
  description: "Allocate remaining survey recruitment capacity per stratum, accounting for completed and still-pending responses.",
  schema: z.object({strata:z.array(z.object({id:z.string().min(1).max(60),target:z.number().int().nonnegative().max(1e6),complete:z.number().int().nonnegative().max(1e6),pending:z.number().int().nonnegative().max(1e6)})).min(1).max(300)}).strict(),
  example: {"strata":[{"id":"north","target":10,"complete":7,"pending":1},{"id":"south","target":8,"complete":9,"pending":1}]},
  expected: {"by_stratum":[{"id":"north","open_invitations":2,"remaining_completes":3,"overcommitted":0},{"id":"south","open_invitations":0,"remaining_completes":0,"overcommitted":2}],"open_invitations":2},
  run({strata}) {
  if(new Set(strata.map(row=>row.id)).size!==strata.length) throw new Error('Stratum IDs must be unique.');
  const by_stratum=strata.map(({id,target,complete,pending})=>({id,open_invitations:Math.max(0,target-complete-pending),remaining_completes:Math.max(0,target-complete),overcommitted:Math.max(0,complete+pending-target)}));
  return {by_stratum,open_invitations:by_stratum.reduce((sum,row)=>sum+row.open_invitations,0)};
},
};
