import { z } from 'zod';

const day=z.int().min(0).max(100000);
const units=z.int().min(0).max(100000000);

export default {
  slug: 'order-backlog-aging',
  name: 'Order Backlog Aging',
  category: 'Commerce',
  description: 'Age open order quantities in business days, with day zero defined as Monday, using supplied holidays and grouping open units under ordered age thresholds.',
  schema: z.object({
    through_day:day,
    holidays:z.array(day).max(200),
    through_ages:z.array(day).max(20),
    orders:z.array(z.object({
      id:z.string().min(1).max(80),placed_day:day,ordered_units:units.min(1),
      shipped_units:units,canceled_units:units,
    }).strict()).max(200),
  }).strict(),
  example: {through_day:8,holidays:[7],through_ages:[1,2],orders:[{id:'a',placed_day:4,ordered_units:9,shipped_units:5,canceled_units:1},{id:'b',placed_day:0,ordered_units:4,shipped_units:0,canceled_units:0},{id:'c',placed_day:7,ordered_units:1,shipped_units:1,canceled_units:0}]},
  expected: {open_units:7,buckets:[{through_age:1,orders:1,units:3},{through_age:2,orders:0,units:0},{through_age:null,orders:1,units:4}],open_orders:[{id:'b',age_business_days:5,open_units:4},{id:'a',age_business_days:1,open_units:3}]},
  run({ through_day, holidays, through_ages, orders }) {
    if (new Set(orders.map(row=>row.id)).size!==orders.length) throw new Error('Order IDs must be unique.');
    if (through_ages.some((age,index)=>index && age<=through_ages[index-1])) {
      throw new Error('Age thresholds must be strictly increasing.');
    }
    const isWeekday = day=>day%7<5;
    const weekdaysThrough = day=>5*Math.floor(day/7)+Math.min(day%7+1,5);
    const weekdayHolidays = [...new Set(holidays)].filter(day=>isWeekday(day) && day<=through_day);
    const buckets = [...through_ages,null].map(through_age=>({through_age,orders:0,units:0}));
    const open_orders = [];
    let open_units = 0;
    for (const {id,placed_day,ordered_units,shipped_units,canceled_units} of orders) {
      const remaining = ordered_units-shipped_units-canceled_units;
      if (remaining<0 || placed_day>through_day) throw new Error('Orders must be placed by the cutoff and closed units must fit ordered units.');
      if (!remaining) continue;
      const holidaysAfterPlacement = weekdayHolidays.filter(day=>day>placed_day).length;
      const age_business_days = weekdaysThrough(through_day)-weekdaysThrough(placed_day)-holidaysAfterPlacement;
      const bucket = buckets.find(row=>row.through_age===null || age_business_days<=row.through_age);
      bucket.orders++;
      bucket.units += remaining;
      open_units += remaining;
      open_orders.push({id,age_business_days,open_units:remaining});
    }
    open_orders.sort((a,b)=>b.age_business_days-a.age_business_days);
    return {open_units,buckets,open_orders};
  },
};
