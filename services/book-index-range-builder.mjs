import { z } from 'zod';

const page = z.number().int().min(1).max(1000000);

export default {
  slug: "book-index-range-builder",
  name: "Book Index Range Builder",
  category: "Publishing",
  description: "Merge duplicate and adjacent page references, preserve subentries, and format print-index locator ranges.",
  schema: z.object({
    entries: z.array(z.object({
      term: z.string().min(1).max(120),
      subentry: z.string().min(1).max(120).optional(),
      ranges: z.array(z.object({ start: page, end: page }).strict()).min(1).max(100),
    }).strict()).max(200),
  }).strict(),
  example: {"entries":[{"term":"Tools","ranges":[{"start":4,"end":5},{"start":3,"end":3}]},{"term":"Tools","ranges":[{"start":9,"end":9}]},{"term":"Tools","subentry":"Setup","ranges":[{"start":3,"end":3}]}]},
  expected: {"entries":[{"term":"Tools","subentry":null,"locators":["3–5","9"]},{"term":"Tools","subentry":"Setup","locators":["3"]}]},
  run({ entries }) {
    const grouped = new Map();
    for (const { term, subentry = null, ranges } of entries) {
      if (ranges.some(range => range.start > range.end)) throw new Error('A page range cannot end before its start.');
      const key = JSON.stringify([term, subentry]);
      if (!grouped.has(key)) grouped.set(key, { term, subentry, ranges: [] });
      grouped.get(key).ranges.push(...ranges);
    }
    return { entries: [...grouped.values()].map(({ term, subentry, ranges }) => {
      const merged = [];
      for (const { start, end } of ranges.sort((a, b) => a.start - b.start)) {
        const last = merged.at(-1);
        if (last && start <= last.end + 1) last.end = Math.max(last.end, end);
        else merged.push({ start, end });
      }
      const locators = merged.map(({ start, end }) => start === end ? String(start) : start + '–' + end);
      return { term, subentry, locators };
    }) };
  },
};
