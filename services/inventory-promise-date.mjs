import { z } from 'zod';

const units = z.int().min(0).max(100000000);
const day = z.int().min(0).max(3660);

export default {
  slug: 'inventory-promise-date',
  name: 'Inventory Promise Date',
  category: 'Inventory',
  description: 'Find the first day an order fits projected stock without consuming inventory needed by existing commitments later in the schedule. Day zero is today.',
  schema: z.object({
    on_hand: units,
    requested_units: units.min(1),
    events: z.array(z.object({ day, receipts:units, commitments:units }).strict()).max(300),
  }).strict(),
  example: {on_hand:8,requested_units:6,events:[{day:3,receipts:0,commitments:5},{day:5,receipts:7,commitments:0}]},
  expected: {promise_day:5, guaranteed_units:10, schedule:[{day:0,balance:8,guaranteed_units:3},{day:3,balance:3,guaranteed_units:3},{day:5,balance:10,guaranteed_units:10}]},
  run({ on_hand, requested_units, events }) {
    const deltas = new Map([[0, on_hand]]);
    for (const {day, receipts, commitments} of events) {
      deltas.set(day, (deltas.get(day) ?? 0) + receipts - commitments);
    }
    let balance = 0;
    const schedule = [...deltas].sort(([a], [b]) => a - b).map(([day, delta]) => {
      balance += delta;
      return { day, balance, guaranteed_units: 0 };
    });
    let minimum = Infinity;
    for (let index = schedule.length - 1; index >= 0; index--) {
      minimum = Math.min(minimum, schedule[index].balance);
      schedule[index].guaranteed_units = Math.max(0, minimum);
    }
    const promise = schedule.find(row => row.guaranteed_units >= requested_units);
    return { promise_day: promise?.day ?? null, guaranteed_units: promise?.guaranteed_units ?? 0, schedule };
  },
};
