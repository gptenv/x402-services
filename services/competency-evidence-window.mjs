import { z } from 'zod';

const id = z.string().min(1).max(80);
const day = z.number().int().min(0).max(100000);
const percent = z.number().min(0).max(100);

export default {
  slug: "competency-evidence-window",
  name: "Competency Evidence Window",
  category: "Education",
  description: "Evaluate whether recent assessment evidence meets each competency’s score and distinct passing-day requirements.",
  schema: z.object({
    today: day,
    competencies: z.array(z.object({
      id, lookback_days: day.min(1).max(3650), min_score: percent, min_passing_days: day.min(1).max(100),
    }).strict()).max(100),
    evidence: z.array(z.object({ competency: id, day, score: percent }).strict()).max(500),
  }).strict(),
  example: {"today":20,"competencies":[{"id":"c1","lookback_days":7,"min_score":80,"min_passing_days":2},{"id":"c2","lookback_days":8,"min_score":70,"min_passing_days":1}],"evidence":[{"competency":"c1","day":11,"score":90},{"competency":"c1","day":14,"score":91},{"competency":"c1","day":14,"score":88},{"competency":"c2","day":20,"score":70}]},
  expected: {"competencies":[{"id":"c1","met":false,"passing_days":[14],"additional_days_needed":1},{"id":"c2","met":true,"passing_days":[20],"additional_days_needed":0}]},
  run({ today, competencies, evidence }) {
    const lookup = new Map(competencies.map(row => [row.id, { ...row, passing: new Set() }]));
    if (lookup.size !== competencies.length || evidence.some(row => row.day > today || !lookup.has(row.competency))) {
      throw new Error('Competency IDs must be unique and evidence must name a known competency on or before today.');
    }
    for (const { competency, day, score } of evidence) {
      const rule = lookup.get(competency);
      if (today - day < rule.lookback_days && score >= rule.min_score) rule.passing.add(day);
    }
    return { competencies: [...lookup.values()].map(({ id, passing, min_passing_days }) => ({
      id, met: passing.size >= min_passing_days, passing_days: [...passing].sort((a, b) => a - b),
      additional_days_needed: Math.max(0, min_passing_days - passing.size),
    })) };
  },
};
