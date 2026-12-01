import { z } from 'zod';

const line = z.int().min(1).max(1e8);
const range = z.object({ first: line, last: line }).strict();

export default {
  slug: "changed-line-coverage",
  name: "Changed Line Coverage",
  category: "Software delivery",
  description: "Measure coverage only for executable added or edited lines and report uncovered line ranges per file.",
  schema: z.object({ minimum_coverage_bps: z.int().min(0).max(10000),
    files: z.array(z.object({ path: z.string().min(1).max(160), changes: z.array(range).max(80),
      executable: z.array(z.object({ line, hits: z.int().min(0).max(1e12) }).strict()).max(400) }).strict()).min(1).max(50),
  }).strict(),
  example: {"minimum_coverage_bps":7500,"files":[{"path":"main.py","changes":[{"first":4,"last":9}],"executable":[{"line":3,"hits":7},{"line":4,"hits":2},{"line":7,"hits":0},{"line":8,"hits":0}]},{"path":"index.py","changes":[{"first":1,"last":2}],"executable":[{"line":1,"hits":1}]}]},
  expected: {"decision":"below_threshold","changed_executable":4,"changed_covered":2,"coverage_bps":5000,"files":[{"path":"main.py","changed_executable":3,"changed_covered":1,"uncovered":[{"first":7,"last":8}]},{"path":"index.py","changed_executable":1,"changed_covered":1,"uncovered":[]}]},
  run({ minimum_coverage_bps, files }) {
    if (new Set(files.map(file => file.path)).size !== files.length) throw new Error('Duplicate file path.');
    let changed_executable = 0;
    let changed_covered = 0;
    const results = files.map(({ path, changes, executable }) => {
      if (changes.some(change => change.first > change.last) ||
          new Set(executable.map(entry => entry.line)).size !== executable.length) {
        throw new Error('Invalid change range or duplicate executable line.');
      }
      const changed = executable.filter(entry => changes.some(change => entry.line >= change.first && entry.line <= change.last));
      const covered = changed.filter(entry => entry.hits > 0).length;
      const uncovered = [];
      for (const { line } of changed.filter(entry => !entry.hits).sort((a, b) => a.line - b.line)) {
        const previous = uncovered.at(-1);
        if (previous && previous.last + 1 === line) previous.last = line;
        else uncovered.push({ first: line, last: line });
      }
      changed_executable += changed.length;
      changed_covered += covered;
      return { path, changed_executable: changed.length, changed_covered: covered, uncovered };
    });
    const coverage_bps = changed_executable ? Math.floor(10000 * changed_covered / changed_executable) : null;
    const decision = coverage_bps === null ? 'no_changed_executable_lines' :
      coverage_bps >= minimum_coverage_bps ? 'pass' : 'below_threshold';
    return { decision, changed_executable, changed_covered, coverage_bps, files: results };
  },
};
