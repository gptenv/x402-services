import { z } from 'zod';

const id = z.string().min(1).max(80);
const cents = z.int().min(0).max(1000000000);

export default {
  slug: 'gift-card-balance-replay',
  name: 'Gift Card Balance Replay',
  category: 'Commerce',
  description: 'Replay gift-card loads and redemptions, separating exact duplicate events, conflicting event IDs and rejected insufficient-balance activity.',
  schema: z.object({
    opening:z.array(z.object({card:id,balance_cents:cents}).strict()).max(200),
    events:z.array(z.object({id,card:id,type:z.enum(['load','redeem']),cents:cents.min(1)}).strict()).max(400),
  }).strict(),
  example: {opening:[{card:'x',balance_cents:100}],events:[{id:'a',card:'x',type:'redeem',cents:75},{id:'a',card:'x',type:'redeem',cents:75},{id:'a',card:'x',type:'load',cents:75},{id:'b',card:'x',type:'redeem',cents:50},{id:'c',card:'y',type:'load',cents:200}]},
  expected: {outstanding_cents:225,balances:[{card:'x',balance_cents:25},{card:'y',balance_cents:200}],duplicates:[1],rejected:[{index:2,reason:'conflicting_event_id'},{index:3,reason:'insufficient_balance'}]},
  run({ opening,events }) {
    const balances = new Map(opening.map(row=>[row.card,row.balance_cents]));
    if (balances.size!==opening.length) throw new Error('Opening card IDs must be unique.');
    const seen = new Map();
    const duplicates = [];
    const rejected = [];
    for (const [index,{id,card,type,cents}] of events.entries()) {
      const data = JSON.stringify([card,type,cents]);
      if (seen.has(id)) {
        if (seen.get(id)===data) duplicates.push(index);
        else rejected.push({index,reason:'conflicting_event_id'});
        continue;
      }
      seen.set(id,data);
      const balance = balances.get(card) ?? 0;
      if (type==='redeem' && cents>balance) {
        rejected.push({index,reason:'insufficient_balance'});
        continue;
      }
      balances.set(card,balance+(type==='load'?cents:-cents));
    }
    return {outstanding_cents:[...balances.values()].reduce((total,cents)=>total+cents,0),balances:Array.from(balances,([card,balance_cents])=>({card,balance_cents})),duplicates,rejected};
  },
};
