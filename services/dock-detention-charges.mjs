import { z } from 'zod';

const minute=z.int().min(0).max(100000000);
const cents=z.int().min(0).max(10000000);

export default {
  slug: 'dock-detention-charges',
  name: 'Dock Detention Charges',
  category: 'Logistics',
  description: 'Calculate dock detention from supplied appointment, arrival and departure times, combining overlapping exclusions before applying free time, increments and a cap.',
  schema: z.object({
    appointment_minute:minute,
    arrival_minute:minute,
    departure_minute:minute,
    free_minutes:minute,
    interval_minutes:minute.min(1),
    interval_cents:cents,
    cap_cents:cents.nullable(),
    excluded:z.array(z.tuple([minute,minute])).max(150),
  }).strict(),
  example: {appointment_minute:100,arrival_minute:90,departure_minute:230,free_minutes:60,interval_minutes:15,interval_cents:2500,cap_cents:7000,excluded:[[110,120],[115,130]]},
  expected: {clock_start_minute:100,dwell_minutes:130,excluded_minutes:20,detention_minutes:50,billable_intervals:4,uncapped_cents:10000,charge_cents:7000},
  run({ appointment_minute,arrival_minute,departure_minute,free_minutes,interval_minutes,interval_cents,cap_cents,excluded }) {
    if (departure_minute<arrival_minute || excluded.some(([start,end])=>start>end)) {
      throw new Error('Departure and exclusion ends must follow their respective starts.');
    }
    const clock_start_minute = Math.max(appointment_minute,arrival_minute);
    const dwell_minutes = Math.max(0,departure_minute-clock_start_minute);
    const windows = excluded.map(([start,end])=>[Math.max(start,clock_start_minute),Math.min(end,departure_minute)])
      .filter(([start,end])=>start<end).sort(([a],[b])=>a-b);
    let cursor = clock_start_minute;
    let excluded_minutes = 0;
    for (const [start,end] of windows) {
      excluded_minutes += Math.max(0,end-Math.max(start,cursor));
      cursor = Math.max(cursor,end);
    }
    const detention_minutes = Math.max(0,dwell_minutes-excluded_minutes-free_minutes);
    const billable_intervals = Math.ceil(detention_minutes/interval_minutes);
    const uncapped_cents = billable_intervals*interval_cents;
    const charge_cents = cap_cents===null ? uncapped_cents : Math.min(uncapped_cents,cap_cents);
    return {clock_start_minute,dwell_minutes,excluded_minutes,detention_minutes,billable_intervals,
      uncapped_cents,charge_cents};
  },
};
