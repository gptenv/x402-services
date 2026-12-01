import { z } from 'zod';

const label = z.string().min(1).max(80);
const minute = z.int().min(0).max(1e5);

export default {
  slug: "incident-exposure-minutes",
  name: "Incident Exposure Minutes",
  category: "Reliability engineering",
  description: "Union overlapping incident windows per service segment and calculate affected seat-minutes without double-counting concurrent reports.",
  schema: z.object({ segments: z.array(z.object({ id: label, seats: z.int().min(1).max(1e8) }).strict()).min(1).max(100),
    intervals: z.array(z.object({ segment: label, start_minute: minute, end_minute: minute }).strict()).max(300) }).strict(),
  example: {"segments":[{"id":"north","seats":20},{"id":"south","seats":3}],"intervals":[{"segment":"north","start_minute":15,"end_minute":25},{"segment":"north","start_minute":10,"end_minute":20},{"segment":"south","start_minute":12,"end_minute":13}]},
  expected: {"total_seat_minutes":303,"segments":[{"id":"north","affected_minutes":15,"seat_minutes":300},{"id":"south","affected_minutes":1,"seat_minutes":3}]},
  run({ segments, intervals }) {
    const bySegment = new Map(segments.map(({ id }) => [id, []]));
    if (bySegment.size !== segments.length) throw new Error('Duplicate segment ID.');
    for (const interval of intervals) {
      if (!bySegment.has(interval.segment) || interval.start_minute >= interval.end_minute) {
        throw new Error('Unknown segment or invalid half-open interval.');
      }
      bySegment.get(interval.segment).push(interval);
    }
    let total_seat_minutes = 0;
    const results = segments.map(({ id, seats }) => {
      let previousEnd = 0;
      let affected_minutes = 0;
      for (const interval of bySegment.get(id).sort((a, b) => a.start_minute - b.start_minute)) {
        affected_minutes += Math.max(0, interval.end_minute - Math.max(previousEnd, interval.start_minute));
        previousEnd = Math.max(previousEnd, interval.end_minute);
      }
      const seat_minutes = affected_minutes * seats;
      total_seat_minutes += seat_minutes;
      return { id, affected_minutes, seat_minutes };
    });
    return { total_seat_minutes, segments: results };
  },
};
