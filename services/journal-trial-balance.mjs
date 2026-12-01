import { z } from 'zod';

const account = z.string().min(1).max(80);
const cents = z.int().min(1).max(1000000000);

export default {
  slug: 'journal-trial-balance',
  name: 'Journal Trial Balance',
  category: 'Accounting',
  description: 'Roll opening balances and debit or credit postings into a trial balance while flagging unbalanced entries even when their errors cancel overall.',
  schema: z.object({
    opening:z.array(z.object({account,signed_debit_cents:z.int().min(-1000000000).max(1000000000)}).strict()).max(200),
    entries:z.array(z.object({
      id:z.string().min(1).max(80),
      postings:z.array(z.object({account,side:z.enum(['debit','credit']),cents}).strict()).min(1).max(40),
    }).strict()).max(150),
  }).strict(),
  example: {opening:[{account:'cash',signed_debit_cents:1000},{account:'equity',signed_debit_cents:-1000}],entries:[
    {id:'x',postings:[{account:'cash',side:'debit',cents:100}]},
    {id:'y',postings:[{account:'revenue',side:'credit',cents:100}]},
  ]},
  expected: {opening_delta_cents:0,closing_delta_cents:0,entry_imbalances:[{id:'x',delta_cents:100},{id:'y',delta_cents:-100}],accounts:[{account:'cash',debit_cents:1100,credit_cents:0},{account:'equity',debit_cents:0,credit_cents:1000},{account:'revenue',debit_cents:0,credit_cents:100}]},
  run({ opening, entries }) {
    const balances = new Map(opening.map(row=>[row.account,row.signed_debit_cents]));
    if (balances.size !== opening.length || new Set(entries.map(entry=>entry.id)).size !== entries.length) {
      throw new Error('Opening accounts and journal entry IDs must be unique.');
    }
    const opening_delta_cents = opening.reduce((sum,row)=>sum+row.signed_debit_cents,0);
    const entry_imbalances = [];
    let closing_delta_cents = opening_delta_cents;
    for (const {id,postings} of entries) {
      let delta_cents = 0;
      for (const {account,side,cents} of postings) {
        const delta = side === 'debit' ? cents : -cents;
        balances.set(account,(balances.get(account)??0)+delta);
        delta_cents += delta;
      }
      if (delta_cents) entry_imbalances.push({id,delta_cents});
      closing_delta_cents += delta_cents;
    }
    const accounts = Array.from(balances, ([account,balance])=>({account,debit_cents:Math.max(balance,0),credit_cents:Math.max(-balance,0)}));
    return {opening_delta_cents,closing_delta_cents,entry_imbalances,accounts};
  },
};
