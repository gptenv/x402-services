import { z } from 'zod';

const id=z.string().min(1).max(80);
const cents=z.int().min(0).max(100000000);
const bps=z.int().min(0).max(10000);

export default {
  slug: 'consignment-sale-settlement',
  name: 'Consignment Sale Settlement',
  category: 'Commerce',
  description: 'Settle sales by consignor under supplied commission rates, reversing original rounded commission on cumulative partial refunds and preserving cent totals.',
  schema: z.object({
    consignors:z.array(z.object({id,commission_basis_points:bps}).strict()).max(100),
    sales:z.array(z.object({
      sale:id,consignor:id,net_cents:cents,previous_refund_cents:cents,period_refund_cents:cents,
      sold_in_period:z.boolean(),
    }).strict()).max(200),
  }).strict(),
  example: {consignors:[{id:'A',commission_basis_points:2500}],sales:[
    {sale:'1',consignor:'A',net_cents:100,previous_refund_cents:0,period_refund_cents:0,sold_in_period:true},
    {sale:'2',consignor:'A',net_cents:101,previous_refund_cents:1,period_refund_cents:9,sold_in_period:false},
  ]},
  expected: {net_period_cents:91,commission_cents:23,consignor_cents:68,consignors:[{id:'A',net_period_cents:91,commission_cents:23,consignor_cents:68}]},
  run({ consignors, sales }) {
    const rates = new Map(consignors.map(row=>[row.id,row.commission_basis_points]));
    if (rates.size!==consignors.length || new Set(sales.map(row=>row.sale)).size!==sales.length) {
      throw new Error('Consignor IDs and sale IDs must be unique.');
    }
    const balances = new Map();
    for (const {consignor,net_cents,previous_refund_cents,period_refund_cents,sold_in_period} of sales) {
      if (!rates.has(consignor)) throw new Error('All sales must reference a listed consignor.');
      if (period_refund_cents+previous_refund_cents>net_cents || (sold_in_period && previous_refund_cents)) {
        throw new Error('Refunds must fit the original sale, and sales in this period cannot have earlier-period refunds.');
      }
      const retain = net_cents-previous_refund_cents;
      const commission = value=>Math.floor((value*rates.get(consignor)+5000)/10000);
      const reversal = commission(retain)-commission(retain-period_refund_cents);
      const prior = balances.get(consignor) ?? {id:consignor,net_period_cents:0,commission_cents:0};
      prior.net_period_cents += (sold_in_period?net_cents:0)-period_refund_cents;
      prior.commission_cents += (sold_in_period?commission(net_cents):0)-reversal;
      balances.set(consignor,prior);
    }
    const results = Array.from(balances.values(),row=>({...row,consignor_cents:row.net_period_cents-row.commission_cents}));
    const net_period_cents = results.reduce((sum,row)=>sum+row.net_period_cents,0);
    const commission_cents = results.reduce((sum,row)=>sum+row.commission_cents,0);
    return {net_period_cents,commission_cents,consignor_cents:net_period_cents-commission_cents,consignors:results};
  },
};
