import { z } from 'zod';

const event = z.object({ key: z.string().min(1).max(120),
  fingerprint: z.string().regex(/^[0-9a-fA-F]{64}$/) }).strict();

export default {
  slug: "event-idempotency-replay",
  name: "Event Idempotency Replay",
  category: "Operational QA",
  description: "Distinguish new events, safe replays and conflicting payloads against previously accepted event keys and ordered incoming events.",
  schema: z.object({ accepted: z.array(event).max(250), incoming: z.array(event).min(1).max(250) }).strict(),
  example: {"accepted":[{"key":"invoice:1","fingerprint":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"}],"incoming":[{"key":"invoice:1","fingerprint":"BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB"},{"key":"invoice:2","fingerprint":"cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc"},{"key":"invoice:2","fingerprint":"dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd"},{"key":"invoice:2","fingerprint":"cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc"}]},
  expected: {"new_count":1,"replay_count":2,"conflict_count":1,"events":[{"index":0,"key":"invoice:1","status":"replay"},{"index":1,"key":"invoice:2","status":"new"},{"index":2,"key":"invoice:2","status":"conflict"},{"index":3,"key":"invoice:2","status":"replay"}]},
  run({ accepted, incoming }) {
    const fingerprints = new Map(accepted.map(event => [event.key, event.fingerprint.toLowerCase()]));
    if (fingerprints.size !== accepted.length) throw new Error('Duplicate key in accepted history.');
    const result = { new_count: 0, replay_count: 0, conflict_count: 0, events: [] };
    for (const [index, { key, fingerprint }] of incoming.entries()) {
      const normalized = fingerprint.toLowerCase();
      const previous = fingerprints.get(key);
      const status = previous === undefined ? 'new' : previous === normalized ? 'replay' : 'conflict';
      if (status === 'new') fingerprints.set(key, normalized);
      result[status + '_count'] += 1;
      result.events.push({ index, key, status });
    }
    return result;
  },
};
