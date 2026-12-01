import { z } from 'zod';

const label = z.string().min(1).max(100);

export default {
  slug: "replica-snapshot-agreement",
  name: "Replica Snapshot Agreement",
  category: "Reliability engineering",
  description: "Find shards with an expected-generation quorum of replicas reporting the same snapshot identifier, and flag stale or conflicting replicas.",
  schema: z.object({ required_replicas: z.int().min(1).max(30), expected_generation: z.int().min(0).max(1e12),
    shards: z.array(z.object({ id: label, replicas: z.array(z.object({ id: label,
      generation: z.int().min(0).max(1e12), snapshot: label }).strict()).max(30) }).strict()).min(1).max(80),
  }).strict(),
  example: {"required_replicas":2,"expected_generation":7,"shards":[{"id":"a","replicas":[{"id":"1","generation":7,"snapshot":"x"},{"id":"2","generation":7,"snapshot":"x"},{"id":"3","generation":6,"snapshot":"z"},{"id":"4","generation":7,"snapshot":"y"}]},{"id":"b","replicas":[]}]},
  expected: {"ready":false,"shards":[{"id":"a","status":"quorum","agreed_snapshot":"x","in_sync":["1","2"],"conflicting":["4"],"other_generation":["3"]},{"id":"b","status":"insufficient","agreed_snapshot":null,"in_sync":[],"conflicting":[],"other_generation":[]}]},
  run({ required_replicas, expected_generation, shards }) {
    if (new Set(shards.map(shard => shard.id)).size !== shards.length) throw new Error('Duplicate shard ID.');
    const results = shards.map(({ id, replicas }) => {
      if (new Set(replicas.map(replica => replica.id)).size !== replicas.length) throw new Error('Duplicate replica ID within a shard.');
      const current = replicas.filter(replica => replica.generation === expected_generation);
      const other_generation = replicas.filter(replica => replica.generation !== expected_generation).map(replica => replica.id);
      const bySnapshot = new Map();
      for (const replica of current) {
        if (!bySnapshot.has(replica.snapshot)) bySnapshot.set(replica.snapshot, []);
        bySnapshot.get(replica.snapshot).push(replica.id);
      }
      const winners = [...bySnapshot].filter(([, ids]) => ids.length >= required_replicas);
      const [agreed_snapshot, in_sync] = winners.length === 1 ? winners[0] : [null, []];
      const conflicting = bySnapshot.size > 1
        ? current.filter(replica => replica.snapshot !== agreed_snapshot).map(replica => replica.id) : [];
      const status = winners.length === 1 ? 'quorum' : bySnapshot.size > 1 ? 'split' : 'insufficient';
      return { id, status, agreed_snapshot, in_sync, conflicting, other_generation };
    });
    return { ready: results.every(shard => shard.status === 'quorum'), shards: results };
  },
};
