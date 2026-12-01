import { z } from 'zod';

const id = z.string().min(1).max(80);
const minute = z.number().int().min(0).max(1000000);

export default {
  slug: "event-checkin-queue-simulation",
  name: "Event Check-in Queue Simulation",
  category: "Event operations",
  description: "Replay first-come event check-ins across staffed desks and report individual waits and the peak wait.",
  schema: z.object({
    desks: z.array(z.object({ id, opens: minute }).strict()).min(1).max(40),
    arrivals: z.array(z.object({ id, minute, service_minutes: minute.min(1).max(120) }).strict()).max(400),
  }).strict(),
  example: {"desks":[{"id":"north","opens":0},{"id":"east","opens":1}],"arrivals":[{"id":"A","minute":0,"service_minutes":4},{"id":"B","minute":0,"service_minutes":2},{"id":"C","minute":1,"service_minutes":1}]},
  expected: {"visits":[{"id":"A","desk":"north","start":0,"end":4,"wait":0},{"id":"B","desk":"east","start":1,"end":3,"wait":1},{"id":"C","desk":"east","start":3,"end":4,"wait":2}],"peak_wait_minutes":2},
  run({ desks, arrivals }) {
    if (new Set(desks.map(desk => desk.id)).size !== desks.length ||
      new Set(arrivals.map(arrival => arrival.id)).size !== arrivals.length) {
      throw new Error('Desk IDs and visit IDs must each be unique.');
    }
    const available = desks.map(desk => ({ id: desk.id, minute: desk.opens }));
    const visits = [...arrivals].sort((a, b) => a.minute - b.minute).map(arrival => {
      const desk = available.reduce((first, next) => next.minute < first.minute ? next : first);
      const start = Math.max(arrival.minute, desk.minute);
      const end = start + arrival.service_minutes;
      desk.minute = end;
      return { id: arrival.id, desk: desk.id, start, end, wait: start - arrival.minute };
    });
    return { visits, peak_wait_minutes: Math.max(0, ...visits.map(visit => visit.wait)) };
  },
};
