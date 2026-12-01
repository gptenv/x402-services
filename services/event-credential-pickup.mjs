import { z } from 'zod';

export default {
  slug: "event-credential-pickup",
  name: "Event Credential Pickup",
  category: "Event operations",
  description: "Determine which attendee credentials may be collected by a delegate and report unresolved or ineligible authorizations.",
  schema: z.object({registrations:z.array(z.object({attendee:z.string().min(1).max(80),credential:z.string().min(1).max(80),paid:z.boolean(),delegation:z.boolean()})).max(300),requests:z.array(z.object({attendee:z.string().min(1).max(80),collector:z.string().min(1).max(80),authorized:z.boolean()})).max(300)}).strict(),
  example: {"registrations":[{"attendee":"a","credential":"p","paid":true,"delegation":true},{"attendee":"b","credential":"q","paid":true,"delegation":false}],"requests":[{"attendee":"a","collector":"c","authorized":true},{"attendee":"b","collector":"c","authorized":true}]},
  expected: {"approved":[{"attendee":"a","collector":"c","credential":"p"}],"rejected":[{"attendee":"b","reason":"delegation_disabled"}]},
  run({registrations,requests}) {
  const lookup=new Map(registrations.map(row=>[row.attendee,row]));
  if(lookup.size!==registrations.length || new Set(registrations.map(row=>row.credential)).size!==registrations.length) throw new Error('Attendee and credential IDs must be unique.');
  const approved=[],rejected=[],issued=new Set();
  for(const {attendee,collector,authorized} of requests){
    const row=lookup.get(attendee);
    const reason=!row?'unknown_attendee':!row.paid?'unpaid':issued.has(attendee)?'already_allocated':
      collector===attendee?null:!row.delegation?'delegation_disabled':!authorized?'missing_authorization':null;
    if(reason){rejected.push({attendee,reason});continue;}
    approved.push({attendee,collector,credential:row.credential});issued.add(attendee);
  }
  return {approved,rejected};
},
};
