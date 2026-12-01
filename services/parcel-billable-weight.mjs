import { z } from 'zod';

const dimension = z.int().min(1).max(30000);
const grams = z.int().min(1).max(1000000000);

export default {
  slug: 'parcel-billable-weight',
  name: 'Parcel Billable Weight',
  category: 'Logistics',
  description: 'Apply a caller-supplied dimensional-weight divisor and billing increment per parcel using millimeters, grams and integer upward rounding.',
  schema: z.object({
    mm3_per_gram: z.int().min(1).max(1000000000),
    increment_g: grams,
    parcels: z.array(z.object({length_mm:dimension,width_mm:dimension,height_mm:dimension,actual_g:grams}).strict()).min(1).max(200),
  }).strict(),
  example: {mm3_per_gram:5000,increment_g:500,parcels:[{length_mm:300,width_mm:200,height_mm:100,actual_g:650},{length_mm:100,width_mm:100,height_mm:50,actual_g:1120}]},
  expected: {total_billable_g:3000,parcels:[{dimensional_g:1200,billable_g:1500,basis:'dimensional'},{dimensional_g:100,billable_g:1500,basis:'actual'}]},
  run({ mm3_per_gram, increment_g, parcels }) {
    const divideUp = (value, divisor) => (value + divisor - 1n) / divisor;
    const rated = parcels.map(({length_mm, width_mm, height_mm, actual_g}) => {
      const volume = BigInt(length_mm) * BigInt(width_mm) * BigInt(height_mm);
      const dimensional_g = Number(divideUp(volume, BigInt(mm3_per_gram)));
      const billable_g = Number(divideUp(BigInt(Math.max(dimensional_g, actual_g)), BigInt(increment_g)) * BigInt(increment_g));
      return { dimensional_g, billable_g, basis: dimensional_g > actual_g ? 'dimensional' : dimensional_g === actual_g ? 'equal' : 'actual' };
    });
    const total_billable_g = rated.reduce((sum, row) => sum + row.billable_g, 0);
    return { total_billable_g, parcels: rated };
  },
};
