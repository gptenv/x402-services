import { z } from 'zod';

const id = z.string().min(1).max(80);

export default {
  slug: "program-participant-reach",
  name: "Program Participant Reach",
  category: "Nonprofit operations",
  description: "Measure unique program reach and repeat participation while keeping single-program and multi-program counts distinct.",
  schema: z.object({
    events: z.array(z.object({ id, program: id }).strict()).max(200),
    attendance: z.array(z.object({ event: id, participant: id }).strict()).max(700),
  }).strict(),
  example: {"events":[{"id":"E1","program":"art"},{"id":"E2","program":"art"},{"id":"E3","program":"music"}],"attendance":[{"event":"E1","participant":"A"},{"event":"E1","participant":"A"},{"event":"E2","participant":"A"},{"event":"E3","participant":"A"},{"event":"E3","participant":"B"}]},
  expected: {"unique_participants":2,"multi_program_participants":1,"unique_visits":4,"duplicate_records":1,"unknown_records":[],"programs":[{"id":"art","unique_participants":1,"repeat_participants":1,"visits":2},{"id":"music","unique_participants":2,"repeat_participants":0,"visits":2}]},
  run({ events, attendance }) {
    const eventPrograms = new Map(events.map(event => [event.id, event.program]));
    if (eventPrograms.size !== events.length) throw new Error('Event IDs must be unique.');
    const programs = new Map([...new Set(eventPrograms.values())].map(program => [program, new Map()]));
    const participantPrograms = new Map();
    const visits = new Set();
    const unknown_records = [];
    let duplicate_records = 0;
    for (const [index, { event, participant }] of attendance.entries()) {
      const program = eventPrograms.get(event);
      if (!program) {
        unknown_records.push(index + 1);
        continue;
      }
      const key = JSON.stringify([event, participant]);
      if (visits.has(key)) {
        duplicate_records++;
        continue;
      }
      visits.add(key);
      if (!participantPrograms.has(participant)) participantPrograms.set(participant, new Set());
      participantPrograms.get(participant).add(program);
      const counts = programs.get(program);
      counts.set(participant, (counts.get(participant) ?? 0) + 1);
    }
    return {
      unique_participants: participantPrograms.size,
      multi_program_participants: [...participantPrograms.values()].filter(rows => rows.size > 1).length,
      unique_visits: visits.size,
      duplicate_records,
      unknown_records,
      programs: [...programs].map(([id, counts]) => ({
        id, unique_participants: counts.size,
        repeat_participants: [...counts.values()].filter(count => count > 1).length,
        visits: [...counts.values()].reduce((sum, count) => sum + count, 0),
      })),
    };
  },
};
