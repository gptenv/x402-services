import { z } from 'zod';

const bytes = z.int().min(1).max(1e12);

export default {
  slug: "cache-lru-trace",
  name: "Cache LRU Trace",
  category: "Reliability engineering",
  description: "Replay size-weighted LRU cache access, including oversize bypasses and evictions, to estimate cache hit and byte-hit counts.",
  schema: z.object({ capacity_bytes: bytes,
    requests: z.array(z.object({ key: z.string().min(1).max(80), bytes }).strict()).min(1).max(400) }).strict(),
  example: {"capacity_bytes":10,"requests":[{"key":"a","bytes":4},{"key":"b","bytes":6},{"key":"a","bytes":4},{"key":"c","bytes":5},{"key":"skip","bytes":12}]},
  expected: {"hits":1,"misses":4,"hit_bytes":4,"requested_bytes":31,"evicted":["b"],"bypassed":["skip"],"ending_bytes":9,"least_to_most_recent":["a","c"]},
  run({ capacity_bytes, requests }) {
    const entries = new Map();
    const historicalSizes = new Map();
    const result = { hits: 0, misses: 0, hit_bytes: 0, requested_bytes: 0, evicted: [], bypassed: [],
      ending_bytes: 0, least_to_most_recent: [] };
    for (const { key, bytes } of requests) {
      if (historicalSizes.has(key) && historicalSizes.get(key) !== bytes) throw new Error('A key must use one byte size.');
      historicalSizes.set(key, bytes);
      result.requested_bytes += bytes;
      if (entries.has(key)) {
        result.hits += 1;
        result.hit_bytes += bytes;
        entries.delete(key);
        entries.set(key, bytes);
        continue;
      }
      result.misses += 1;
      if (bytes > capacity_bytes) {
        result.bypassed.push(key);
        continue;
      }
      while (result.ending_bytes + bytes > capacity_bytes) {
        const oldest = entries.keys().next().value;
        result.ending_bytes -= entries.get(oldest);
        result.evicted.push(oldest);
        entries.delete(oldest);
      }
      entries.set(key, bytes);
      result.ending_bytes += bytes;
    }
    result.least_to_most_recent = [...entries.keys()];
    return result;
  },
};
