import { z } from 'zod';

const label = z.string().min(1).max(60);
const unit = z.int().min(-1e12).max(1e12);

export default {
  slug: "dimension-history-coverage",
  name: "Dimension History Coverage",
  category: "Data engineering",
  description: "Check effective-dated dimension records for missing and overlapping versions throughout a caller-defined reporting window.",
  schema: z.object({ from: unit, until: unit, entities: z.array(z.object({ id: label,
    versions: z.array(z.object({ id: label, from: unit, until: unit.nullable() }).strict()).max(40),
  }).strict()).min(1).max(80) }).strict(),
  example: {"from":0,"until":10,"entities":[{"id":"region","versions":[{"id":"v1","from":-2,"until":3},{"id":"v2","from":5,"until":8},{"id":"v3","from":7,"until":null}]}]},
  expected: {"complete":false,"entities":[{"id":"region","gaps":[{"from":3,"until":5}],"overlaps":[{"from":7,"until":8,"versions":["v2","v3"]}]}]},
  run({ from, until, entities }) {
    if (from >= until) throw new Error('The reporting window must have positive duration.');
    if (new Set(entities.map(entity => entity.id)).size !== entities.length) throw new Error('Duplicate entity ID.');
    const result = entities.map(({ id, versions }) => {
      if (new Set(versions.map(version => version.id)).size !== versions.length ||
          versions.some(version => version.until !== null && version.from >= version.until)) {
        throw new Error('Version IDs must be unique and ranges must have positive duration.');
      }
      const ranges = versions.map(version => ({ id: version.id, from: Math.max(from, version.from),
        until: Math.min(until, version.until ?? until) })).filter(range => range.from < range.until);
      const edges = [...new Set([from, until, ...ranges.flatMap(range => [range.from, range.until])])].sort((a, b) => a - b);
      const gaps = [];
      const overlaps = [];
      for (let index = 1; index < edges.length; index += 1) {
        const start = edges[index - 1];
        const end = edges[index];
        const active = ranges.filter(range => range.from <= start && range.until >= end).map(range => range.id);
        if (!active.length) gaps.push({ from: start, until: end });
        if (active.length > 1) overlaps.push({ from: start, until: end, versions: active });
      }
      return { id, gaps, overlaps };
    });
    return { complete: result.every(entity => !entity.gaps.length && !entity.overlaps.length), entities: result };
  },
};
