import { z } from 'zod';

const cents = z.int().min(0).max(100000000);
const label = z.string().min(1).max(80);

export default {
  slug: 'cart-discount-waterfall',
  name: 'Cart Discount Waterfall',
  category: 'Commerce',
  description: 'Apply cart discounts in the provided order, using half-up basis-point rounding and subtotal thresholds, and show the savings from each promotion.',
  schema: z.object({
    starting_cents: cents,
    promotions: z.array(z.discriminatedUnion('type', [
      z.object({code:label,type:z.literal('fixed'),cents,minimum_cents:cents}).strict(),
      z.object({code:label,type:z.literal('percent'),basis_points:z.int().min(0).max(10000),minimum_cents:cents}).strict(),
    ])).max(100),
  }).strict(),
  example: {starting_cents:1005,promotions:[{code:'A',type:'percent',basis_points:1000,minimum_cents:1000},{code:'B',type:'fixed',cents:200,minimum_cents:1000},{code:'C',type:'fixed',cents:1000,minimum_cents:0}]},
  expected: {final_cents:0,total_savings_cents:1005,steps:[{code:'A',eligible:true,savings_cents:101,remaining_cents:904},{code:'B',eligible:false,savings_cents:0,remaining_cents:904},{code:'C',eligible:true,savings_cents:904,remaining_cents:0}]},
  run({ starting_cents, promotions }) {
    let remaining = starting_cents;
    const steps = promotions.map(promotion => {
      const eligible = remaining >= promotion.minimum_cents;
      const discount = promotion.type === 'fixed'
        ? promotion.cents
        : Math.floor((remaining * promotion.basis_points + 5000) / 10000);
      const savings_cents = eligible ? Math.min(remaining, discount) : 0;
      remaining -= savings_cents;
      return { code: promotion.code, eligible, savings_cents, remaining_cents: remaining };
    });
    return { final_cents:remaining, total_savings_cents:starting_cents-remaining, steps };
  },
};
