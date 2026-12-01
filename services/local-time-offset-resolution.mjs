import { z } from 'zod';

const minute = z.int().min(-1e12).max(1e12);

export default {
  slug: "local-time-offset-resolution",
  name: "Local Time Offset Resolution",
  category: "Data interoperability",
  description: "Resolve local clock minutes against supplied UTC offset periods, returning unique matches, ambiguous matches, or no match within those periods.",
  schema: z.object({ local_minutes: z.array(minute).min(1).max(120),
    offset_periods: z.array(z.object({ from_utc: minute, until_utc: minute,
      offset_minutes: z.int().min(-840).max(840) }).strict()).min(1).max(120) }).strict(),
  example: {"local_minutes":[145,165,220,80],"offset_periods":[{"from_utc":0,"until_utc":150,"offset_minutes":60},{"from_utc":150,"until_utc":300,"offset_minutes":0}]},
  expected: {"resolutions":[{"local_minute":145,"status":"unique","utc_minutes":[85]},{"local_minute":165,"status":"ambiguous","utc_minutes":[105,165]},{"local_minute":220,"status":"unique","utc_minutes":[220]},{"local_minute":80,"status":"unique","utc_minutes":[20]}]},
  run({ local_minutes, offset_periods }) {
    const periods = [...offset_periods].sort((a, b) => a.from_utc - b.from_utc);
    for (const [index, period] of periods.entries()) {
      if (period.from_utc >= period.until_utc || (index > 0 && periods[index - 1].until_utc > period.from_utc)) {
        throw new Error('UTC periods must be nonoverlapping half-open ranges.');
      }
    }
    return { resolutions: local_minutes.map(local_minute => {
      const utc_minutes = [];
      for (const period of periods) {
        const candidate = local_minute - period.offset_minutes;
        if (candidate >= period.from_utc && candidate < period.until_utc) utc_minutes.push(candidate);
      }
      const status = utc_minutes.length > 1 ? 'ambiguous' : utc_minutes.length ? 'unique' : 'no_match';
      return { local_minute, status, utc_minutes };
    }) };
  },
};
