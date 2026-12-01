import { z } from 'zod';

const artifact = z.object({
  name: z.string().min(1).max(160),
  sha256: z.string().regex(/^[0-9a-fA-F]{64}$/),
  bytes: z.int().min(0).max(1e12),
}).strict();

export default {
  slug: "release-artifact-reconciliation",
  name: "Release Artifact Reconciliation",
  category: "Software delivery",
  description: "Compare supplied build and release manifests by artifact name, SHA-256 digest, and byte count before distribution.",
  schema: z.object({ build: z.array(artifact).min(1).max(180), release: z.array(artifact).max(180) }).strict(),
  example: {"build":[{"name":"bundle.js","sha256":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","bytes":9},{"name":"manifest.json","sha256":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","bytes":3}],"release":[{"name":"bundle.js","sha256":"cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc","bytes":9},{"name":"style.css","sha256":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","bytes":2}]},
  expected: {"matched":[],"missing":["manifest.json"],"unexpected":["style.css"],"mismatched":[{"name":"bundle.js","fields":["sha256"]}]},
  run({ build, release }) {
    const baseline = new Map(build.map(item => [item.name, item]));
    const candidate = new Map(release.map(item => [item.name, item]));
    if (baseline.size !== build.length || candidate.size !== release.length) throw new Error('Duplicate artifact name.');
    const result = { matched: [], missing: [], unexpected: [], mismatched: [] };
    for (const [name, expected] of baseline) {
      const actual = candidate.get(name);
      if (!actual) {
        result.missing.push(name);
        continue;
      }
      const fields = ['sha256', 'bytes'].filter(field =>
        field === 'sha256' ? actual[field].toLowerCase() !== expected[field].toLowerCase() : actual[field] !== expected[field]);
      if (fields.length) result.mismatched.push({ name, fields });
      else result.matched.push(name);
    }
    result.unexpected = release.map(item => item.name).filter(name => !baseline.has(name));
    return result;
  },
};
