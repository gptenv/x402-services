import { z } from 'zod';

const label = z.string().min(1).max(80);

export default {
  slug: "test-matrix-shard-plan",
  name: "Test Matrix Shard Plan",
  category: "Software delivery",
  description: "Assign estimated tests longest-first to the least-loaded compatible worker shard and report the planned makespan.",
  schema: z.object({ shards: z.array(z.object({ id: label, capabilities: z.array(label).max(20) }).strict()).min(1).max(30),
    tests: z.array(z.object({ id: label, seconds: z.int().min(1).max(86400), needs: z.array(label).max(20) }).strict()).min(1).max(200) }).strict(),
  example: {"shards":[{"id":"one","capabilities":["linux"]},{"id":"two","capabilities":["linux","gpu"]}],"tests":[{"id":"unit","seconds":5,"needs":["linux"]},{"id":"render","seconds":15,"needs":["gpu"]},{"id":"integration","seconds":8,"needs":["linux"]},{"id":"ios","seconds":1,"needs":["ios"]}]},
  expected: {"estimated_seconds":15,"unassigned":["ios"],"shards":[{"id":"one","seconds":13,"tests":["integration","unit"]},{"id":"two","seconds":15,"tests":["render"]}]},
  run({ shards, tests }) {
    if (new Set(shards.map(shard => shard.id)).size !== shards.length ||
        new Set(tests.map(test => test.id)).size !== tests.length) throw new Error('Shard and test IDs must be unique.');
    const states = shards.map(({ id, capabilities }) => ({ id, capabilities: new Set(capabilities), seconds: 0, tests: [] }));
    const ordered = [...tests].sort((a, b) => b.seconds - a.seconds);
    const unassigned = [];
    for (const test of ordered) {
      let best;
      for (const shard of states) {
        if ((!best || shard.seconds < best.seconds) && test.needs.every(need => shard.capabilities.has(need))) best = shard;
      }
      if (!best) {
        unassigned.push(test.id);
        continue;
      }
      best.seconds += test.seconds;
      best.tests.push(test.id);
    }
    return { estimated_seconds: Math.max(...states.map(shard => shard.seconds)), unassigned,
      shards: states.map(({ id, seconds, tests: assignments }) => ({ id, seconds, tests: assignments })) };
  },
};
