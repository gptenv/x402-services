import { z } from 'zod';

const anchor = z.string().min(1).max(120);

export default {
  slug: "heading-outline-audit",
  name: "Heading Outline Audit",
  category: "Publishing accessibility",
  description: "Reconstruct a document’s heading hierarchy and flag skipped levels, blank labels and reused anchors.",
  schema: z.object({
    headings: z.array(z.object({ level: z.number().int().min(1).max(6), label: z.string().max(240), anchor }).strict()).max(350),
  }).strict(),
  example: {"headings":[{"level":1,"label":"Guide","anchor":"guide"},{"level":3,"label":"","anchor":"guide"},{"level":2,"label":"Setup","anchor":"setup"}]},
  expected: {"outline":[{"heading":1,"parent":null},{"heading":2,"parent":1},{"heading":3,"parent":1}],"issues":[{"heading":2,"codes":["blank_label","level_skipped","duplicate_anchor"]}]},
  run({ headings }) {
    const stack = [];
    const seen = new Set();
    const outline = [];
    const issues = [];
    for (const [index, row] of headings.entries()) {
      const heading = index + 1;
      while (stack.length && stack.at(-1).level >= row.level) stack.pop();
      const parent = stack.at(-1);
      const codes = [];
      if (!row.label.trim()) codes.push('blank_label');
      if (row.level > (parent?.level ?? 0) + 1) codes.push('level_skipped');
      if (seen.has(row.anchor)) codes.push('duplicate_anchor');
      if (codes.length) issues.push({ heading, codes });
      seen.add(row.anchor);
      outline.push({ heading, parent: parent?.heading ?? null });
      stack.push({ heading, level: row.level });
    }
    return { outline, issues };
  },
};
