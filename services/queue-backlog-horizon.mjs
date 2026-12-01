import { z } from 'zod';

const count = z.int().min(0).max(1e9);

export default {
  slug: "queue-backlog-horizon",
  name: "Queue Backlog Horizon",
  category: "Reliability engineering",
  description: "Replay a queue across time windows with arrivals before service and identify remaining backlog and the first fully drained window.",
  schema: z.object({ initial_backlog: count, windows: z.array(z.object({ duration_seconds: z.int().min(1).max(86400),
    arrivals: count, service_capacity: count }).strict()).min(1).max(200) }).strict(),
  example: {"initial_backlog":12,"windows":[{"duration_seconds":30,"arrivals":3,"service_capacity":7},{"duration_seconds":20,"arrivals":2,"service_capacity":16},{"duration_seconds":10,"arrivals":5,"service_capacity":2}]},
  expected: {"ending_backlog":3,"peak_backlog":15,"first_drained_at_seconds":50,"windows":[{"end_seconds":30,"served":7,"unused_capacity":0,"ending_backlog":8},{"end_seconds":50,"served":10,"unused_capacity":6,"ending_backlog":0},{"end_seconds":60,"served":2,"unused_capacity":0,"ending_backlog":3}]},
  run({ initial_backlog, windows }) {
    let backlog = initial_backlog;
    let peak_backlog = backlog;
    let first_drained_at_seconds = null;
    let end_seconds = 0;
    const result = windows.map(({ duration_seconds, arrivals, service_capacity }) => {
      end_seconds += duration_seconds;
      const available = backlog + arrivals;
      peak_backlog = Math.max(peak_backlog, available);
      const served = Math.min(service_capacity, available);
      backlog = available - served;
      if (backlog === 0 && served > 0) first_drained_at_seconds ??= end_seconds;
      return { end_seconds, served, unused_capacity: service_capacity - served, ending_backlog: backlog };
    });
    return { ending_backlog: backlog, peak_backlog, first_drained_at_seconds, windows: result };
  },
};
