import { z } from 'zod';

const millis = z.number().int().min(0).max(86400000);

export default {
  slug: "caption-timeline-qa",
  name: "Caption Timeline QA",
  category: "Publishing accessibility",
  description: "Find overlaps, short cues and excessive reading speeds in a timed caption track.",
  schema: z.object({
    cues: z.array(z.object({ start_ms: millis, end_ms: millis, text: z.string().min(1).max(500) }).strict()).max(300),
    min_duration_ms: z.number().int().min(1).max(10000),
    max_chars_per_second: z.number().min(1).max(100),
  }).strict(),
  example: {"cues":[{"start_ms":0,"end_ms":1000,"text":"Hello"},{"start_ms":700,"end_ms":1200,"text":"Too quick"}],"min_duration_ms":600,"max_chars_per_second":10},
  expected: {"issues":[{"cue":2,"overlaps_cue":1,"duration_ms":500,"chars_per_second":18,"too_short":true,"too_fast":true}]},
  run({ cues, min_duration_ms, max_chars_per_second }) {
    const ordered = cues.map((cue, index) => ({ ...cue, cue: index + 1 })).sort((a, b) => a.start_ms - b.start_ms);
    const issues = [];
    let furthest;
    for (const cue of ordered) {
      const duration_ms = cue.end_ms - cue.start_ms;
      if (duration_ms < 1) throw new Error('Each caption must end after it starts.');
      if (!cue.text.trim()) throw new Error('Caption text cannot be blank.');
      const characters = [...cue.text.trim().replace(/\s+/gu, ' ')].length;
      const speed = characters * 1000 / duration_ms;
      const too_short = duration_ms < min_duration_ms;
      const too_fast = speed > max_chars_per_second;
      const overlaps_cue = furthest && furthest.end_ms > cue.start_ms ? furthest.cue : null;
      if (overlaps_cue || too_short || too_fast) issues.push({
        cue: cue.cue, overlaps_cue, duration_ms, chars_per_second: Number(speed.toFixed(2)), too_short, too_fast,
      });
      if (!furthest || cue.end_ms > furthest.end_ms) furthest = cue;
    }
    return { issues };
  },
};
