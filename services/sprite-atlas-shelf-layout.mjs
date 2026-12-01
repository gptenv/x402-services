import { z } from 'zod';

const pixels = z.number().int().min(1).max(16384);

export default {
  slug: "sprite-atlas-shelf-layout",
  name: "Sprite Atlas Shelf Layout",
  category: "Creative production",
  description: "Pack nonrotated sprites into texture pages with a deterministic shelf layout and per-side gutters.",
  schema: z.object({
    page_width: pixels, page_height: pixels,
    gutter: z.number().int().min(0).max(64),
    sprites: z.array(z.object({ id: z.string().min(1).max(80), width: pixels, height: pixels }).strict()).max(200),
  }).strict(),
  example: {"page_width":10,"page_height":10,"gutter":1,"sprites":[{"id":"square","width":5,"height":5},{"id":"thin","width":1,"height":3},{"id":"last","width":8,"height":2},{"id":"oversize","width":10,"height":1}]},
  expected: {"pages":2,"placements":[{"id":"square","page":1,"x":1,"y":1,"width":5,"height":5},{"id":"thin","page":1,"x":8,"y":1,"width":1,"height":3},{"id":"last","page":2,"x":1,"y":1,"width":8,"height":2}],"oversize":["oversize"]},
  run({ page_width, page_height, gutter, sprites }) {
    if (new Set(sprites.map(sprite => sprite.id)).size !== sprites.length) throw new Error('Sprite IDs must be unique.');
    const placements = [];
    const oversize = [];
    let page = 1;
    let x = 0;
    let y = 0;
    let shelfHeight = 0;
    for (const sprite of [...sprites].sort((a, b) => b.height - a.height || b.width - a.width)) {
      const width = sprite.width + 2 * gutter;
      const height = sprite.height + 2 * gutter;
      if (width > page_width || height > page_height) {
        oversize.push(sprite.id);
        continue;
      }
      if (x + width > page_width) {
        x = 0;
        y += shelfHeight;
        shelfHeight = 0;
      }
      if (y + height > page_height) {
        page++;
        y = 0;
      }
      placements.push({ ...sprite, page, x: x + gutter, y: y + gutter });
      x += width;
      shelfHeight = Math.max(shelfHeight, height);
    }
    return { pages: placements.length ? page : 0, placements, oversize };
  },
};
