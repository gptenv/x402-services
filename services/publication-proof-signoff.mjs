import { z } from 'zod';

const id = z.string().min(1).max(80);
const revision = z.number().int().min(1).max(100000);

export default {
  slug: "publication-proof-signoff",
  name: "Publication Proof Signoff",
  category: "Publishing",
  description: "Find which publication components can ship by reconciling required reviewer approvals against the current proof revision.",
  schema: z.object({
    proofs: z.array(z.object({ id, revision, reviewers: z.array(id).min(1).max(20) }).strict()).max(100),
    reviews: z.array(z.object({
      proof: id, reviewer: id, revision, decision: z.enum(['approved', 'changes_requested']),
    }).strict()).max(500),
  }).strict(),
  example: {"proofs":[{"id":"cover","revision":2,"reviewers":["art","editor"]},{"id":"text","revision":1,"reviewers":["editor"]}],"reviews":[{"proof":"cover","reviewer":"art","revision":1,"decision":"approved"},{"proof":"cover","reviewer":"editor","revision":2,"decision":"changes_requested"},{"proof":"text","reviewer":"editor","revision":1,"decision":"approved"}]},
  expected: {"ready":["text"],"blocked":[{"id":"cover","missing":["art"],"changes_requested":["editor"]}],"ignored_reviews":[{"row":1,"reason":"outdated_revision"}]},
  run({ proofs, reviews }) {
    const lookup = new Map(proofs.map(proof => [proof.id, { ...proof, latest: new Map() }]));
    if (lookup.size !== proofs.length || proofs.some(proof => new Set(proof.reviewers).size !== proof.reviewers.length)) {
      throw new Error('Proof IDs and their required reviewer lists must be unique.');
    }
    const ignored_reviews = [];
    for (const [index, review] of reviews.entries()) {
      const proof = lookup.get(review.proof);
      let reason = null;
      if (!proof) reason = 'unknown_proof';
      else if (!proof.reviewers.includes(review.reviewer)) reason = 'unrequired_reviewer';
      else if (review.revision < proof.revision) reason = 'outdated_revision';
      else if (review.revision > proof.revision) reason = 'future_revision';
      else proof.latest.set(review.reviewer, review.decision);
      if (reason) ignored_reviews.push({ row: index + 1, reason });
    }
    const ready = [];
    const blocked = [];
    for (const proof of lookup.values()) {
      const missing = proof.reviewers.filter(id => !proof.latest.has(id));
      const changes_requested = proof.reviewers.filter(id => proof.latest.get(id) === 'changes_requested');
      if (missing.length || changes_requested.length) blocked.push({ id: proof.id, missing, changes_requested });
      else ready.push(proof.id);
    }
    return { ready, blocked, ignored_reviews };
  },
};
