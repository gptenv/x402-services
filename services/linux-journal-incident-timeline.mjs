import { z } from 'zod';

const event = z.object({
  timestamp_ms: z.number().int().nonnegative(),
  unit: z.string().min(1).max(160),
  priority: z.enum(['emerg', 'alert', 'crit', 'err', 'warning', 'notice', 'info', 'debug']),
  message: z.string().max(2000),
}).strict();

const rules = [
  ['oom', /out of memory|oom-kill|oom killer|killed process/i],
  ['service_failure', /failed to start|failed with result|main process exited|unit .* failed/i],
  ['restart_loop', /scheduled restart job|restart counter is at|restarting too quickly/i],
  ['storage', /no space left|read-only file system|I\/O error|filesystem.*error/i],
  ['timeout', /timed? out|timeout|watchdog/i],
  ['crash', /segfault|core dumped|kernel panic|assertion.*failed/i],
];

export default {
  slug: 'linux-journal-incident-timeline',
  name: 'Linux Journal Incident Timeline',
  category: 'Linux operations',
  description: 'Turn supplied Linux journal events into a sorted incident timeline, grouping service failures, restart loops, OOM kills, storage errors, timeouts and crashes without retaining logs.',
  schema: z.object({ events: z.array(event).min(1).max(1000) }).strict(),
  example: { events: [
    { timestamp_ms: 1000, unit: 'api.service', priority: 'err', message: 'Main process exited, code=killed, status=9/KILL' },
    { timestamp_ms: 2000, unit: 'kernel', priority: 'warning', message: 'Out of memory: Killed process 812 (node)' },
    { timestamp_ms: 3000, unit: 'api.service', priority: 'err', message: 'Scheduled restart job, restart counter is at 4' },
    { timestamp_ms: 4000, unit: 'disk-check.service', priority: 'info', message: 'Daily check complete' },
  ] },
  expected: {
    summary: { event_count: 4, error_or_worse_count: 2, affected_unit_count: 2, classified_count: 3, first_incident_ms: 1000 },
    timeline: [
      { timestamp_ms: 1000, unit: 'api.service', priority: 'err', categories: ['service_failure'], message: 'Main process exited, code=killed, status=9/KILL' },
      { timestamp_ms: 2000, unit: 'kernel', priority: 'warning', categories: ['oom'], message: 'Out of memory: Killed process 812 (node)' },
      { timestamp_ms: 3000, unit: 'api.service', priority: 'err', categories: ['restart_loop'], message: 'Scheduled restart job, restart counter is at 4' },
      { timestamp_ms: 4000, unit: 'disk-check.service', priority: 'info', categories: [], message: 'Daily check complete' },
    ],
    unit_summary: [
      { unit: 'api.service', event_count: 2, error_or_worse_count: 2, categories: ['restart_loop', 'service_failure'] },
      { unit: 'disk-check.service', event_count: 1, error_or_worse_count: 0, categories: [] },
      { unit: 'kernel', event_count: 1, error_or_worse_count: 0, categories: ['oom'] },
    ],
  },
  run({ events }) {
    const rank = { emerg: 0, alert: 1, crit: 2, err: 3, warning: 4, notice: 5, info: 6, debug: 7 };
    const timeline = events.map(item => ({ ...item, categories: rules.filter(([, pattern]) => pattern.test(item.message)).map(([name]) => name) }))
      .sort((a, b) => a.timestamp_ms - b.timestamp_ms || a.unit.localeCompare(b.unit));
    const groups = new Map();
    for (const item of timeline) {
      const group = groups.get(item.unit) ?? { unit: item.unit, event_count: 0, error_or_worse_count: 0, categories: new Set() };
      group.event_count++;
      if (rank[item.priority] <= rank.err) group.error_or_worse_count++;
      item.categories.forEach(name => group.categories.add(name));
      groups.set(item.unit, group);
    }
    const unit_summary = [...groups.values()].sort((a, b) => a.unit.localeCompare(b.unit))
      .map(item => ({ ...item, categories: [...item.categories].sort() }));
    const incidents = timeline.filter(item => rank[item.priority] <= rank.err || item.categories.length);
    return { summary: { event_count: events.length,
      error_or_worse_count: timeline.filter(item => rank[item.priority] <= rank.err).length,
      affected_unit_count: new Set(incidents.map(item => item.unit)).size,
      classified_count: timeline.filter(item => item.categories.length).length,
      first_incident_ms: incidents[0]?.timestamp_ms ?? null }, timeline, unit_summary };
  },
};
