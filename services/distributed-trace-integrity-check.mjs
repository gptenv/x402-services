import { z } from 'zod';

const spanId = z.string().min(1).max(80);
const time = z.number().int().min(-8.64e15).max(8.64e15);
const span = z.object({
  id: spanId,
  parent_id: spanId.nullable(),
  service: z.string().min(1).max(120),
  operation: z.string().min(1).max(160),
  start_ms: time,
  end_ms: time,
}).strict();

export default {
  slug: 'distributed-trace-integrity-check',
  name: 'Distributed Trace Integrity Check',
  category: 'Reliability engineering',
  description: 'Check parent-child span references, cycles, durations and clock-skew-adjusted containment in a supplied distributed trace; returns precise integrity findings without retaining trace data.',
  schema: z.object({
    allowed_clock_skew_ms: z.number().int().min(0).max(60000),
    spans: z.array(span).min(1).max(1000),
  }).strict(),
  example: {
    allowed_clock_skew_ms: 50,
    spans: [
      { id: 'gateway', parent_id: null, service: 'edge', operation: 'GET /orders', start_ms: 1000, end_ms: 5000 },
      { id: 'auth', parent_id: 'gateway', service: 'identity', operation: 'authorize', start_ms: 900, end_ms: 1800 },
      { id: 'db', parent_id: 'gateway', service: 'orders', operation: 'load rows', start_ms: 2100, end_ms: 5600 },
      { id: 'queue', parent_id: 'missing-parent', service: 'orders', operation: 'publish event', start_ms: 5700, end_ms: 5900 },
      { id: 'cycle-a', parent_id: 'cycle-b', service: 'worker-a', operation: 'step A', start_ms: 6000, end_ms: 6100 },
      { id: 'cycle-b', parent_id: 'cycle-a', service: 'worker-b', operation: 'step B', start_ms: 6050, end_ms: 6150 },
    ],
  },
  expected: {
    summary: { span_count: 6, root_count: 1, issue_count: 4, longest_span_id: 'gateway', longest_duration_ms: 4000 },
    issues: [
      { type: 'missing_parent', span_id: 'queue', parent_id: 'missing-parent' },
      { type: 'outside_parent_window', span_id: 'auth', parent_id: 'gateway', early_by_ms: 100, late_by_ms: 0 },
      { type: 'outside_parent_window', span_id: 'db', parent_id: 'gateway', early_by_ms: 0, late_by_ms: 600 },
      { type: 'parent_cycle', span_ids: ['cycle-a', 'cycle-b'] },
    ],
    spans: [
      { id: 'auth', parent_id: 'gateway', service: 'identity', operation: 'authorize', start_ms: 900, end_ms: 1800, duration_ms: 900, child_count: 0 },
      { id: 'gateway', parent_id: null, service: 'edge', operation: 'GET /orders', start_ms: 1000, end_ms: 5000, duration_ms: 4000, child_count: 2 },
      { id: 'db', parent_id: 'gateway', service: 'orders', operation: 'load rows', start_ms: 2100, end_ms: 5600, duration_ms: 3500, child_count: 0 },
      { id: 'queue', parent_id: 'missing-parent', service: 'orders', operation: 'publish event', start_ms: 5700, end_ms: 5900, duration_ms: 200, child_count: 0 },
      { id: 'cycle-a', parent_id: 'cycle-b', service: 'worker-a', operation: 'step A', start_ms: 6000, end_ms: 6100, duration_ms: 100, child_count: 1 },
      { id: 'cycle-b', parent_id: 'cycle-a', service: 'worker-b', operation: 'step B', start_ms: 6050, end_ms: 6150, duration_ms: 100, child_count: 1 },
    ],
  },
  run({ allowed_clock_skew_ms, spans }) {
    const byId = new Map();
    for (const item of spans) {
      if (byId.has(item.id)) throw new Error(`Duplicate span ID: ${item.id}`);
      byId.set(item.id, item);
    }
    const children = new Map(spans.map(item => [item.id, 0]));
    const issues = [];
    for (const item of spans) {
      if (item.end_ms < item.start_ms) {
        issues.push({ type: 'invalid_duration', span_id: item.id, start_ms: item.start_ms, end_ms: item.end_ms });
        continue;
      }
      if (item.parent_id === null) continue;
      const parent = byId.get(item.parent_id);
      if (!parent) {
        issues.push({ type: 'missing_parent', span_id: item.id, parent_id: item.parent_id });
        continue;
      }
      children.set(parent.id, children.get(parent.id) + 1);
      if (parent.end_ms < parent.start_ms) continue;
      const early = Math.max(0, parent.start_ms - item.start_ms);
      const late = Math.max(0, item.end_ms - parent.end_ms);
      if (early > allowed_clock_skew_ms || late > allowed_clock_skew_ms) {
        issues.push({ type: 'outside_parent_window', span_id: item.id, parent_id: parent.id,
          early_by_ms: early, late_by_ms: late });
      }
    }

    const state = new Map();
    const stack = [];
    const cycleKeys = new Set();
    for (const item of spans) {
      if (state.get(item.id) === 2) continue;
      let current = item.id;
      while (current && state.get(current) !== 2 && state.get(current) !== 1) {
        state.set(current, 1);
        stack.push(current);
        const currentSpan = byId.get(current);
        current = currentSpan?.parent_id && byId.has(currentSpan.parent_id) ? currentSpan.parent_id : null;
      }
      if (current && state.get(current) === 1) {
        const cycle = stack.slice(stack.lastIndexOf(current)).sort();
        const key = cycle.join('\0');
        if (!cycleKeys.has(key)) {
          cycleKeys.add(key);
          issues.push({ type: 'parent_cycle', span_ids: cycle });
        }
      }
      while (stack.length) state.set(stack.pop(), 2);
    }

    const ordered = [...spans].sort((a, b) => a.start_ms - b.start_ms || a.id.localeCompare(b.id));
    const rows = ordered.map(item => ({ ...item,
      duration_ms: item.end_ms >= item.start_ms ? item.end_ms - item.start_ms : null,
      child_count: children.get(item.id),
    }));
    const validDurations = rows.filter(item => item.duration_ms !== null)
      .sort((a, b) => b.duration_ms - a.duration_ms || a.id.localeCompare(b.id));
    issues.sort((a, b) => a.type.localeCompare(b.type) ||
      (a.span_id ?? a.span_ids?.[0] ?? '').localeCompare(b.span_id ?? b.span_ids?.[0] ?? ''));
    const longest = validDurations[0];
    return {
      summary: {
        span_count: spans.length,
        root_count: spans.filter(item => item.parent_id === null).length,
        issue_count: issues.length,
        longest_span_id: longest?.id ?? null,
        longest_duration_ms: longest?.duration_ms ?? null,
      },
      issues,
      spans: rows,
    };
  },
};
