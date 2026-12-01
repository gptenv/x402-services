import { z } from 'zod';

const cents = z.int().min(0).max(100000000);
const count = z.int().min(0).max(1000000);

export default {
  slug: 'cash-drawer-reconciliation',
  name: 'Cash Drawer Reconciliation',
  category: 'Accounting',
  description: 'Compare denomination counts with cash activity and classify the closing variance as over, short or balanced.',
  schema: z.object({
    opening_cents: cents,
    activity: z.array(z.object({type:z.enum(['sale','refund','paid_in','paid_out','deposit']),cents}).strict()).max(400),
    denominations: z.array(z.object({unit_cents:cents.min(1),count}).strict()).max(50),
  }).strict(),
  example: {opening_cents:1000,activity:[{type:'sale',cents:750},{type:'deposit',cents:500},{type:'refund',cents:175}],denominations:[{unit_cents:1000,count:1},{unit_cents:25,count:2}]},
  expected: {expected_cents:1075,counted_cents:1050,variance_cents:-25,status:'short'},
  run({ opening_cents, activity, denominations }) {
    let expected_cents = opening_cents;
    for (const {type, cents} of activity) {
      expected_cents += ['sale','paid_in'].includes(type) ? cents : -cents;
    }
    const counted_cents = denominations.reduce((sum, row) => sum + row.unit_cents * row.count, 0);
    const variance_cents = counted_cents - expected_cents;
    return { expected_cents, counted_cents, variance_cents, status: variance_cents < 0 ? 'short' : variance_cents > 0 ? 'over' : 'balanced' };
  },
};
