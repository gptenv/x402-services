import { z } from 'zod';

export default {
  slug: "ci-retry-verdict",
  name: "CI Retry Verdict",
  category: "Software delivery",
  description: "Classify first-attempt failures, recovered flaky tests, persistent failures, and pending retries from ordered test attempts.",
  schema: z.object({ tests: z.array(z.object({ id: z.string().min(1).max(120), attempts: z.array(z.enum(['pass', 'fail', 'skip'])).min(1).max(10) }).strict()).min(1).max(300) }).strict(),
  example: {"tests":[{"id":"load","attempts":["fail","pass"]},{"id":"save","attempts":["fail","skip"]},{"id":"signout","attempts":["pass"]},{"id":"locale","attempts":["skip"]}]},
  expected: {"clean":["signout"],"recovered":["load"],"failed":[],"pending":["save"],"skipped":["locale"]},
  run({ tests }) {
    const result = { clean: [], recovered: [], failed: [], pending: [], skipped: [] };
    const seen = new Set();
    for (const { id, attempts } of tests) {
      if (seen.has(id)) throw new Error('Duplicate test ID.');
      seen.add(id);
      const firstPass = attempts.indexOf('pass');
      if (firstPass >= 0 && attempts.slice(firstPass + 1).some(attempt => attempt !== 'skip')) {
        throw new Error('A retry sequence cannot execute again after passing.');
      }
      let verdict = 'skipped';
      if (firstPass >= 0) verdict = attempts.includes('fail') ? 'recovered' : 'clean';
      else if (attempts.includes('fail')) verdict = attempts.at(-1) === 'skip' ? 'pending' : 'failed';
      result[verdict].push(id);
    }
    return result;
  },
};
