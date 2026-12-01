import { z } from 'zod';

const ordinal = z.int().min(0).max(1e12);

export default {
  slug: "dataset-import-checkpoints",
  name: "Dataset Import Checkpoints",
  category: "Data engineering",
  description: "Find durable resume offsets and missing row ranges from acknowledged chunks after interrupted dataset imports.",
  schema: z.object({ total_rows: ordinal, chunks: z.array(z.object({ start: ordinal, end: ordinal,
    state: z.enum(['committed', 'staged', 'rejected']) }).strict()).max(250) }).strict(),
  example: {"total_rows":18,"chunks":[{"start":0,"end":4,"state":"committed"},{"start":8,"end":12,"state":"staged"},{"start":11,"end":16,"state":"committed"},{"start":3,"end":6,"state":"committed"}]},
  expected: {"resume_at":6,"committed_rows":11,"missing":[{"start":6,"end":11},{"start":16,"end":18}]},
  run({ total_rows, chunks }) {
    if (chunks.some(chunk => chunk.start >= chunk.end || chunk.end > total_rows)) throw new Error('Invalid half-open chunk range.');
    const committed = chunks.filter(chunk => chunk.state === 'committed').sort((a, b) => a.start - b.start);
    const missing = [];
    let cursor = 0;
    for (const { start, end } of committed) {
      if (start > cursor) missing.push({ start: cursor, end: start });
      cursor = Math.max(cursor, end);
    }
    if (cursor < total_rows) missing.push({ start: cursor, end: total_rows });
    return { resume_at: missing[0]?.start ?? total_rows,
      committed_rows: total_rows - missing.reduce((rows, range) => rows + range.end - range.start, 0), missing };
  },
};
