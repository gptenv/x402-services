import { z } from 'zod';

const id = z.string().min(1).max(80);
const minute = z.number().int().min(0).max(1000000000);

export default {
  slug: "volunteer-time-reconcile",
  name: "Volunteer Time Reconcile",
  category: "Nonprofit operations",
  description: "Calculate distinct credited volunteer minutes and isolate overlapping or unapproved minutes in submitted logs.",
  schema: z.object({
    logs: z.array(z.object({ id, volunteer: id, start: minute, end: minute, approved: z.boolean() }).strict()).max(500),
  }).strict(),
  example: {"logs":[{"id":"L1","volunteer":"V","start":0,"end":60,"approved":true},{"id":"L2","volunteer":"V","start":40,"end":80,"approved":true},{"id":"L3","volunteer":"V","start":90,"end":100,"approved":false}]},
  expected: {"volunteers":[{"volunteer":"V","credited_minutes":80,"overlap_minutes":20,"unapproved_minutes":10}],"overlapping_logs":[{"id":"L2","minutes":20}]},
  run({ logs }) {
    if (new Set(logs.map(log => log.id)).size !== logs.length || logs.some(log => log.start >= log.end)) {
      throw new Error('Logs require unique IDs and must end after their start.');
    }
    const volunteers = new Map();
    const overlapping_logs = [];
    for (const log of [...logs].sort((a, b) => a.start - b.start)) {
      if (!volunteers.has(log.volunteer)) volunteers.set(log.volunteer, {
        volunteer: log.volunteer, credited_minutes: 0, overlap_minutes: 0, unapproved_minutes: 0, cursor: 0,
      });
      const ledger = volunteers.get(log.volunteer);
      const duration = log.end - log.start;
      if (!log.approved) {
        ledger.unapproved_minutes += duration;
        continue;
      }
      const overlap = Math.max(0, Math.min(log.end, ledger.cursor) - log.start);
      if (overlap) overlapping_logs.push({ id: log.id, minutes: overlap });
      ledger.overlap_minutes += overlap;
      ledger.credited_minutes += duration - overlap;
      ledger.cursor = Math.max(ledger.cursor, log.end);
    }
    return { volunteers: [...volunteers.values()].map(({ cursor, ...ledger }) => ledger), overlapping_logs };
  },
};
