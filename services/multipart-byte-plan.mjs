import { z } from 'zod';

const size = z.int().min(1).max(1e12);

export default {
  slug: "multipart-byte-plan",
  name: "Multipart Byte Plan",
  category: "Data interoperability",
  description: "Plan contiguous half-open byte ranges for multipart transfer with caller-supplied part limits and optional alignment.",
  schema: z.object({ total_bytes: size, min_regular_bytes: size, max_part_bytes: size, preferred_bytes: size,
    alignment_bytes: size, max_parts: z.int().min(1).max(500) }).strict(),
  example: {"total_bytes":40,"min_regular_bytes":8,"max_part_bytes":16,"preferred_bytes":8,"alignment_bytes":4,"max_parts":3},
  expected: {"total_bytes":40,"regular_part_bytes":12,"parts":[{"number":1,"start":0,"end":12,"bytes":12},{"number":2,"start":12,"end":24,"bytes":12},{"number":3,"start":24,"end":40,"bytes":16}]},
  run({ total_bytes, min_regular_bytes, max_part_bytes, preferred_bytes, alignment_bytes, max_parts }) {
    if (min_regular_bytes > max_part_bytes) throw new Error('Minimum regular size exceeds maximum part size.');
    const floorAligned = Math.floor(max_part_bytes / alignment_bytes) * alignment_bytes;
    const ceilAligned = value => Math.ceil(value / alignment_bytes) * alignment_bytes;
    const minimum = ceilAligned(Math.max(min_regular_bytes,
      max_parts === 1 ? total_bytes : Math.ceil((total_bytes - max_part_bytes) / (max_parts - 1))));
    if (total_bytes <= max_part_bytes && (max_parts === 1 || minimum > floorAligned || total_bytes <= preferred_bytes)) {
      return { total_bytes, regular_part_bytes: null, parts: [{ number: 1, start: 0, end: total_bytes, bytes: total_bytes }] };
    }
    if (minimum > floorAligned || max_parts === 1) throw new Error('No feasible aligned multipart layout.');
    const regular_part_bytes = Math.min(floorAligned, Math.max(minimum, ceilAligned(preferred_bytes)));
    const parts = [];
    let start = 0;
    while (total_bytes - start > max_part_bytes || (start === 0 && regular_part_bytes < total_bytes)) {
      const end = start + regular_part_bytes;
      parts.push({ number: parts.length + 1, start, end, bytes: regular_part_bytes });
      start = end;
    }
    if (start < total_bytes) parts.push({ number: parts.length + 1, start, end: total_bytes, bytes: total_bytes - start });
    return { total_bytes, regular_part_bytes: parts.length > 1 ? regular_part_bytes : null, parts };
  },
};
