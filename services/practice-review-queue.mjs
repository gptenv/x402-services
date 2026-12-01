import { z } from 'zod';

const id = z.string().min(1).max(80);
const day = z.number().int().min(0).max(100000);

export default {
  slug: "practice-review-queue",
  name: "Practice Review Queue",
  category: "Education",
  description: "Build a capped daily review queue from a supplied spacing schedule and the latest outcome for each item.",
  schema: z.object({
    today: day,
    capacity: z.number().int().min(0).max(250),
    intervals: z.array(day.min(1).max(365)).min(1).max(25),
    items: z.array(z.object({ id, last_day: day, streak: z.number().int().min(0).max(10000), outcome: z.enum(['pass', 'retry']) }).strict()).max(500),
  }).strict(),
  example: {"today":20,"capacity":1,"intervals":[2,7],"items":[{"id":"A","last_day":10,"streak":2,"outcome":"pass"},{"id":"B","last_day":12,"streak":0,"outcome":"retry"},{"id":"C","last_day":19,"streak":1,"outcome":"pass"}]},
  expected: {"queue":[{"id":"B","due_day":13,"days_overdue":7}],"deferred":[{"id":"A","due_day":17,"days_overdue":3}],"upcoming":1},
  run({ today, capacity, intervals, items }) {
    if (intervals.some((interval, index) => index > 0 && interval <= intervals[index - 1])) {
      throw new Error('Review intervals must increase.');
    }
    if (new Set(items.map(item => item.id)).size !== items.length || items.some(item => item.last_day > today)) {
      throw new Error('Items need unique IDs and review days no later than today.');
    }
    const due = items.map(item => {
      const interval = item.outcome === 'retry' ? 1 : intervals[Math.min(Math.max(item.streak - 1, 0), intervals.length - 1)];
      const due_day = item.last_day + interval;
      return { id: item.id, due_day, days_overdue: today - due_day };
    }).filter(item => item.days_overdue >= 0).sort((a, b) => a.due_day - b.due_day);
    return { queue: due.slice(0, capacity), deferred: due.slice(capacity), upcoming: items.length - due.length };
  },
};
