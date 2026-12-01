import { z } from 'zod';

const id = z.string().min(1).max(80);
const hex = z.string().regex(/^#[\da-fA-F]{6}$/);
const swatch = z.object({ id, hex }).strict();
const channels = hexColor => [1, 3, 5].map(offset => Number.parseInt(hexColor.slice(offset, offset + 2), 16));

export default {
  slug: "swatch-palette-remap",
  name: "Swatch Palette Remap",
  category: "Creative production",
  description: "Map source swatches to the nearest color in an approved palette using RGB channel distance and report threshold failures.",
  schema: z.object({
    source: z.array(swatch).max(200),
    palette: z.array(swatch).min(1).max(120),
    max_channel_distance: z.number().min(0).max(442),
  }).strict(),
  example: {"source":[{"id":"a","hex":"#0F1012"},{"id":"b","hex":"#ffffff"}],"palette":[{"id":"dark","hex":"#101010"},{"id":"neutral","hex":"#808080"}],"max_channel_distance":10},
  expected: {"mapped":[{"source":"a","palette":"dark","distance":2.24}],"unmapped":[{"source":"b","nearest":"neutral","distance":219.97}]},
  run({ source, palette, max_channel_distance }) {
    if (new Set(source.map(row => row.id)).size !== source.length ||
      new Set(palette.map(row => row.id)).size !== palette.length) {
      throw new Error('Swatch IDs must be unique within each palette.');
    }
    const approved = palette.map(row => ({ id: row.id, rgb: channels(row.hex) }));
    const mapped = [];
    const unmapped = [];
    const limit = max_channel_distance ** 2;
    for (const swatch of source) {
      const rgb = channels(swatch.hex);
      let nearest;
      let best = Infinity;
      for (const candidate of approved) {
        const distance = rgb.reduce((sum, value, index) => sum + (value - candidate.rgb[index]) ** 2, 0);
        if (distance < best) {
          nearest = candidate.id;
          best = distance;
        }
      }
      const distance = Number(Math.sqrt(best).toFixed(2));
      if (best <= limit) mapped.push({ source: swatch.id, palette: nearest, distance });
      else unmapped.push({ source: swatch.id, nearest, distance });
    }
    return { mapped, unmapped };
  },
};
