import { z } from 'zod';

const cents = z.int().min(0).max(100000000);
const id = z.string().min(1).max(80);

export default {
  slug: 'credit-note-balance',
  name: 'Credit Note Balance',
  category: 'Accounting',
  description: 'Audit a credit note against open invoice balances, applying valid allocations in order and reporting overallocations and unknown invoices.',
  schema: z.object({
    credit_cents:cents.min(1),
    invoices:z.array(z.object({id,open_cents:cents}).strict()).max(200),
    allocations:z.array(z.object({invoice_id:id,cents:cents.min(1)}).strict()).max(200),
  }).strict(),
  example: {credit_cents:1000,invoices:[{id:'A',open_cents:500},{id:'B',open_cents:1200}],allocations:[{invoice_id:'A',cents:500},{invoice_id:'A',cents:20},{invoice_id:'B',cents:600},{invoice_id:'B',cents:400}]},
  expected: {remaining_credit_cents:100,accepted_cents:900,invoices:[{id:'A',open_cents:0},{id:'B',open_cents:800}],rejected:[{index:1,reason:'invoice_balance'},{index:2,reason:'credit_balance'}]},
  run({ credit_cents, invoices, allocations }) {
    const balances = new Map(invoices.map(row => [row.id, row.open_cents]));
    if (balances.size !== invoices.length) throw new Error('Invoice IDs must be unique.');
    let remaining = credit_cents;
    const rejected = [];
    for (const [index, {invoice_id, cents}] of allocations.entries()) {
      const balance = balances.get(invoice_id);
      if (balance === undefined) {
        rejected.push({index, reason:'unknown_invoice'});
      } else if (cents > balance) {
        rejected.push({index, reason:'invoice_balance'});
      } else if (cents > remaining) {
        rejected.push({index, reason:'credit_balance'});
      } else {
        balances.set(invoice_id, balance - cents);
        remaining -= cents;
      }
    }
    return { remaining_credit_cents:remaining, accepted_cents:credit_cents-remaining, invoices:Array.from(balances, ([id,open_cents])=>({id,open_cents})), rejected };
  },
};
