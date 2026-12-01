import { z } from 'zod';

const id = z.string().min(1).max(80);
const day = z.number().int().min(0).max(100000);

export default {
  slug: "loan-return-renewal-audit",
  name: "Library Loan Renewal Audit",
  category: "Community operations",
  description: "Evaluate renewal requests against holds, due dates, renewal caps and a caller-defined loan extension policy.",
  schema: z.object({
    today: day, extension_days: day.min(1).max(365), max_renewals: z.number().int().min(0).max(50),
    loans: z.array(z.object({
      id, title: id, due_day: day, renewals: z.number().int().min(0).max(50),
    }).strict()).max(200),
    holds: z.array(id).max(200), requests: z.array(id).max(200),
  }).strict(),
  example: {"today":10,"extension_days":7,"max_renewals":2,"loans":[{"id":"L1","title":"T1","due_day":11,"renewals":1},{"id":"L2","title":"T2","due_day":11,"renewals":0}],"holds":["T2"],"requests":["L1","L2","L1"]},
  expected: {"decisions":[{"id":"L1","renewed":true,"due_day":18,"renewals":2},{"id":"L2","renewed":false,"reason":"active_hold"},{"id":"L1","renewed":false,"reason":"duplicate_request"}]},
  run({ today, extension_days, max_renewals, loans, holds, requests }) {
    const lookup = new Map(loans.map(loan => [loan.id, loan]));
    if (lookup.size !== loans.length) throw new Error('Loan IDs must be unique.');
    const queued = new Set(holds);
    const seen = new Set();
    const decisions = requests.map(id => {
      if (seen.has(id)) return { id, renewed: false, reason: 'duplicate_request' };
      seen.add(id);
      const loan = lookup.get(id);
      if (!loan) return { id, renewed: false, reason: 'unknown_loan' };
      if (loan.due_day < today) return { id, renewed: false, reason: 'overdue' };
      if (queued.has(loan.title)) return { id, renewed: false, reason: 'active_hold' };
      if (loan.renewals >= max_renewals) return { id, renewed: false, reason: 'renewal_limit' };
      return { id, renewed: true, due_day: loan.due_day + extension_days, renewals: loan.renewals + 1 };
    });
    return { decisions };
  },
};
