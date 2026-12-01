import { z } from 'zod';

const id = z.string().min(1).max(80);

export default {
  slug: "filming-shot-coverage",
  name: "Filming Shot Coverage",
  category: "Creative production",
  description: "Compare marked takes against a shot list and identify scenes still missing required coverage.",
  schema: z.object({
    shots: z.array(z.object({ id, scene: id, min_usable_takes: z.number().int().min(1).max(50) }).strict()).max(200),
    takes: z.array(z.object({ id, shot: id, status: z.enum(['usable', 'review', 'reject']) }).strict()).max(500),
  }).strict(),
  example: {"shots":[{"id":"wide","scene":"S1","min_usable_takes":1},{"id":"insert","scene":"S1","min_usable_takes":2}],"takes":[{"id":"A","shot":"wide","status":"usable"},{"id":"B","shot":"insert","status":"review"},{"id":"C","shot":"unknown","status":"usable"}]},
  expected: {"ready_scenes":[],"missing":[{"shot":"insert","scene":"S1","usable":0,"shortfall":2,"reviewable":1}],"unlisted_takes":["C"]},
  run({ shots, takes }) {
    const totals = new Map(shots.map(shot => [shot.id, { usable: 0, review: 0, reject: 0 }]));
    if (totals.size !== shots.length || new Set(takes.map(take => take.id)).size !== takes.length) {
      throw new Error('Shot IDs and take IDs must each be unique.');
    }
    const unlisted_takes = [];
    for (const take of takes) {
      const counts = totals.get(take.shot);
      if (counts) counts[take.status]++;
      else unlisted_takes.push(take.id);
    }
    const missing = shots.flatMap(shot => {
      const { usable, review } = totals.get(shot.id);
      const shortfall = shot.min_usable_takes - usable;
      return shortfall > 0 ? [{ shot: shot.id, scene: shot.scene, usable, shortfall, reviewable: review }] : [];
    });
    const incomplete = new Set(missing.map(shot => shot.scene));
    const ready_scenes = [...new Set(shots.map(shot => shot.scene))].filter(scene => !incomplete.has(scene));
    return { ready_scenes, missing, unlisted_takes };
  },
};
