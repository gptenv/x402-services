import { z } from 'zod';

const count = z.int().min(0).max(100000000);
const sku = z.string().min(1).max(80);

export default {
  slug: 'kit-build-capacity',
  name: 'Kit Build Capacity',
  category: 'Inventory',
  description: 'Find complete kits buildable from shared component stock, summing repeated bill-of-material rows and identifying the limiting components.',
  schema: z.object({
    parts: z.array(z.object({ sku, per_kit: count.min(1) }).strict()).min(1).max(200),
    stock: z.array(z.object({ sku, units: count }).strict()).max(200),
  }).strict(),
  example: { parts: [{sku:'pin',per_kit:2},{sku:'pin',per_kit:1},{sku:'case',per_kit:1}], stock: [{sku:'pin',units:8},{sku:'case',units:4}] },
  expected: { kits:2, limiting_skus:['pin'], components:[{sku:'pin',per_kit:3,used:6,remaining:2},{sku:'case',per_kit:1,used:2,remaining:2}] },
  run({ parts, stock }) {
    const available = new Map(stock.map(row => [row.sku, row.units]));
    if (available.size !== stock.length) throw new Error('Stock SKUs must be unique.');
    const requirements = new Map();
    for (const { sku, per_kit } of parts) {
      requirements.set(sku, (requirements.get(sku) ?? 0) + per_kit);
    }
    const components = Array.from(requirements, ([sku, per_kit]) => {
      const units = available.get(sku) ?? 0;
      return { sku, per_kit, units, capacity: Math.floor(units / per_kit) };
    });
    const kits = Math.min(...components.map(row => row.capacity));
    return {
      kits,
      limiting_skus: components.filter(row => row.capacity === kits).map(row => row.sku),
      components: components.map(({sku, per_kit, units}) => {
        const used = kits * per_kit;
        return { sku, per_kit, used, remaining: units - used };
      }),
    };
  },
};
