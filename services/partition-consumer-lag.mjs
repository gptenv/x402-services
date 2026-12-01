import { z } from 'zod';

const offset = z.union([z.int().min(0), z.string().regex(/^(0|[1-9][0-9]{0,19})$/)]);

export default {
  slug: "partition-consumer-lag",
  name: "Partition Consumer Lag",
  category: "Data engineering",
  description: "Compute remaining records and distinguish lost retention history, stale producer offsets, and absent checkpoints per partition.",
  schema: z.object({ partitions: z.array(z.object({ id: z.string().min(1).max(64),
    first_available: offset, next_published: offset, next_consume: offset.nullable(),
  }).strict()).min(1).max(250) }).strict(),
  example: {"partitions":[{"id":"late","first_available":10,"next_published":25,"next_consume":7},{"id":"current","first_available":20,"next_published":25,"next_consume":23},{"id":"unknown","first_available":0,"next_published":45,"next_consume":null}]},
  expected: {"known_pending_records":"17","expired_records":"3","partitions":[{"id":"late","status":"retention_gap","pending":"15","expired":"3"},{"id":"current","status":"within_retention","pending":"2","expired":"0"},{"id":"unknown","status":"no_checkpoint","pending":null,"expired":null}]},
  run({ partitions }) {
    if (new Set(partitions.map(partition => partition.id)).size !== partitions.length) throw new Error('Duplicate partition ID.');
    let knownPending = 0n;
    let knownExpired = 0n;
    const results = partitions.map(({ id, first_available, next_published, next_consume }) => {
      const first = BigInt(first_available);
      const last = BigInt(next_published);
      if (first > last) throw new Error('First available offset exceeds next published offset.');
      if (next_consume === null) return { id, status: 'no_checkpoint', pending: null, expired: null };
      const next = BigInt(next_consume);
      if (next > last) return { id, status: 'checkpoint_ahead', pending: null, expired: null };
      const expired = next < first ? first - next : 0n;
      const pending = last - (next < first ? first : next);
      knownPending += pending;
      knownExpired += expired;
      return { id, status: expired ? 'retention_gap' : 'within_retention', pending: String(pending), expired: String(expired) };
    });
    return { known_pending_records: String(knownPending), expired_records: String(knownExpired), partitions: results };
  },
};
