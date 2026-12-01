import { z } from 'zod';

export default {
  slug: "expiring-lot-allocation",
  name: "Expiring Lot Allocation",
  category: "Warehouse",
  description: "Allocate an order from eligible lots in expiry order while enforcing minimum remaining shelf life.",
  schema: z.object({dispatch_day:z.number().int().min(0).max(100000),shelf_days:z.number().int().min(0).max(3650),quantity:z.number().int().positive().max(1e8),lots:z.array(z.object({id:z.string().min(1).max(60),expiry_day:z.number().int().min(0).max(100000),quantity:z.number().int().min(0).max(1e8)})).max(250)}).strict(),
  example: {"dispatch_day":100,"shelf_days":5,"quantity":10,"lots":[{"id":"old","expiry_day":104,"quantity":10},{"id":"early","expiry_day":106,"quantity":3},{"id":"later","expiry_day":112,"quantity":10}]},
  expected: {"pick":[{"id":"early","quantity":3},{"id":"later","quantity":7}],"insufficient_shelf_life":["old"],"shortfall":0},
  run({dispatch_day,shelf_days,quantity,lots}) {
  if(new Set(lots.map(lot=>lot.id)).size!==lots.length) throw new Error('Lot IDs must be unique.');
  const minExpiry = dispatch_day+shelf_days;
  const pick = [];
  let shortfall = quantity;
  for (const lot of [...lots].sort((a,b)=>a.expiry_day-b.expiry_day)) {
    if (lot.expiry_day < minExpiry || !lot.quantity || !shortfall) continue;
    const quantity = Math.min(lot.quantity,shortfall);
    pick.push({id:lot.id,quantity});
    shortfall -= quantity;
  }
  return {pick,insufficient_shelf_life:lots.filter(lot=>lot.expiry_day<minExpiry).map(lot=>lot.id),shortfall};
},
};
