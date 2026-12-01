import { z } from 'zod';

const id = z.string().min(1).max(80);
const points = z.number().int().min(0).max(10000);

export default {
  slug: "rubric-moderation-queue",
  name: "Rubric Moderation Queue",
  category: "Education",
  description: "Prioritize assessment criteria for moderation when independent rubric scores disagree or are missing.",
  schema: z.object({
    criteria: z.array(z.object({ id, max_points: points.min(1), disagreement_points: points.min(1) }).strict()).min(1).max(75),
    first: z.array(z.object({ id, points }).strict()).max(75),
    second: z.array(z.object({ id, points }).strict()).max(75),
  }).strict(),
  example: {"criteria":[{"id":"evidence","max_points":10,"disagreement_points":2},{"id":"clarity","max_points":5,"disagreement_points":1}],"first":[{"id":"evidence","points":8},{"id":"clarity","points":4}],"second":[{"id":"evidence","points":5}]},
  expected: {"missing":[{"id":"clarity","reviewers":["second"]}],"disputed":[{"id":"evidence","first_points":8,"second_points":5,"difference":3}]},
  run({ criteria, first, second }) {
    const maxima = new Map(criteria.map(row => [row.id, row.max_points]));
    if (maxima.size !== criteria.length) throw new Error('Criterion IDs must be unique.');
    const indexScores = rows => {
      const scores = new Map();
      for (const row of rows) {
        if (scores.has(row.id) || !maxima.has(row.id) || row.points > maxima.get(row.id)) {
          throw new Error('Each assessment needs unique known criteria and scores within the rubric.');
        }
        scores.set(row.id, row.points);
      }
      return scores;
    };
    const firstScores = indexScores(first);
    const secondScores = indexScores(second);
    const missing = [];
    const disputed = [];
    for (const criterion of criteria) {
      const { id } = criterion;
      const first_points = firstScores.get(id);
      const second_points = secondScores.get(id);
      const reviewers = [];
      if (first_points === undefined) reviewers.push('first');
      if (second_points === undefined) reviewers.push('second');
      if (reviewers.length) {
        missing.push({ id, reviewers });
        continue;
      }
      const difference = Math.abs(first_points - second_points);
      if (difference >= criterion.disagreement_points) disputed.push({ id, first_points, second_points, difference });
    }
    return { missing, disputed: disputed.sort((a, b) => b.difference - a.difference) };
  },
};
