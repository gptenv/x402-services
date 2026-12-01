import { z } from 'zod';

const id = z.string().min(1).max(80);

export default {
  slug: "voluntary-meeting-motion-log",
  name: "Meeting Motion Log",
  category: "Community operations",
  description: "Summarize a meeting’s motion states and flag out-of-order submissions, seconds and dispositions.",
  schema: z.object({
    events: z.array(z.object({
      motion: id, action: z.enum(['submit', 'second', 'carry', 'reject', 'defer', 'resume', 'withdraw']),
    }).strict()).max(400),
  }).strict(),
  example: {"events":[{"motion":"A","action":"submit"},{"motion":"A","action":"carry"},{"motion":"A","action":"second"},{"motion":"A","action":"carry"},{"motion":"B","action":"submit"}]},
  expected: {"motions":[{"motion":"A","status":"carried"},{"motion":"B","status":"submitted"}],"issues":[{"event":2,"motion":"A","status":"submitted","action":"carry"}]},
  run({ events }) {
    const transitions = {
      submit: { new: 'submitted' },
      second: { submitted: 'seconded' },
      carry: { seconded: 'carried' },
      reject: { seconded: 'rejected' },
      defer: { seconded: 'deferred' },
      resume: { deferred: 'seconded' },
      withdraw: { submitted: 'withdrawn', seconded: 'withdrawn', deferred: 'withdrawn' },
    };
    const state = new Map();
    const issues = [];
    for (const [index, { motion, action }] of events.entries()) {
      const status = state.get(motion) ?? 'new';
      const next = transitions[action][status];
      if (next) state.set(motion, next);
      else issues.push({ event: index + 1, motion, status, action });
    }
    return { motions: [...state].map(([motion, status]) => ({ motion, status })), issues };
  },
};
