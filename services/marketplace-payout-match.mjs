import { z } from 'zod';

const id = z.string().min(1).max(80);
const signed = z.int().min(-1000000000).max(1000000000);

export default {
  slug: 'marketplace-payout-match',
  name: 'Marketplace Payout Match',
  category: 'Accounting',
  description: 'Reconcile marketplace settlement lines against an expected transaction ledger, showing missing, unexpected and changed amounts and the bank payout variance.',
  schema: z.object({
    ledger:z.array(z.object({id,net_cents:signed}).strict()).max(300),
    settlement:z.array(z.object({id,net_cents:signed}).strict()).max(300),
    deposited_cents:signed,
  }).strict(),
  example: {ledger:[{id:'sale',net_cents:500},{id:'refund',net_cents:-100}],settlement:[{id:'sale',net_cents:450},{id:'adjustment',net_cents:10}],deposited_cents:455},
  expected: {ledger_cents:400,statement_cents:460,deposit_variance_cents:-5,missing:['refund'],unexpected:['adjustment'],changed:[{id:'sale',variance_cents:-50}],balanced:false},
  run({ ledger,settlement,deposited_cents }) {
    const expected = new Map(ledger.map(row=>[row.id,row.net_cents]));
    const actual = new Map(settlement.map(row=>[row.id,row.net_cents]));
    if (expected.size!==ledger.length || actual.size!==settlement.length) throw new Error('Transaction IDs must be unique in each list.');
    const missing = ledger.filter(row=>!actual.has(row.id)).map(row=>row.id);
    const unexpected = settlement.filter(row=>!expected.has(row.id)).map(row=>row.id);
    const changed = ledger.filter(row=>actual.has(row.id)&&actual.get(row.id)!==row.net_cents)
      .map(row=>({id:row.id,variance_cents:actual.get(row.id)-row.net_cents}));
    const total = rows=>rows.reduce((sum,row)=>sum+row.net_cents,0);
    const ledger_cents = total(ledger);
    const statement_cents = total(settlement);
    const deposit_variance_cents = deposited_cents-statement_cents;
    const balanced = !deposit_variance_cents && !missing.length && !unexpected.length && !changed.length;
    return {ledger_cents,statement_cents,deposit_variance_cents,missing,unexpected,changed,balanced};
  },
};
