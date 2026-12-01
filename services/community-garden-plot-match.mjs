import { z } from 'zod';

const id = z.string().min(1).max(80);

export default {
  slug: "community-garden-plot-match",
  name: "Community Garden Plot Match",
  category: "Community operations",
  description: "Maximize the number of households assigned to acceptable garden plots, using the supplied preference order during matching.",
  schema: z.object({
    plots: z.array(id).max(120),
    applicants: z.array(z.object({ id, ranked_plots: z.array(id).max(120) }).strict()).max(120),
  }).strict(),
  example: {"plots":["east","west"],"applicants":[{"id":"first","ranked_plots":["east","west"]},{"id":"second","ranked_plots":["east"]},{"id":"third","ranked_plots":["east"]}]},
  expected: {"assignments":[{"applicant":"first","plot":"west","preference_rank":2},{"applicant":"second","plot":"east","preference_rank":1}],"unmatched":["third"]},
  run({ plots, applicants }) {
    const known = new Set(plots);
    if (known.size !== plots.length || new Set(applicants.map(row => row.id)).size !== applicants.length ||
      applicants.some(row => new Set(row.ranked_plots).size !== row.ranked_plots.length ||
        row.ranked_plots.some(plot => !known.has(plot)))) {
      throw new Error('Plot and applicant IDs must be unique, and each preference must name a distinct known plot.');
    }
    const occupants = new Map();
    const assign = (applicant, visited) => {
      for (const plot of applicant.ranked_plots) {
        if (visited.has(plot)) continue;
        visited.add(plot);
        const occupant = occupants.get(plot);
        if (!occupant || assign(occupant, visited)) {
          occupants.set(plot, applicant);
          return true;
        }
      }
      return false;
    };
    for (const applicant of applicants) assign(applicant, new Set());
    const assigned = new Map([...occupants].map(([plot, applicant]) => [applicant.id, plot]));
    const assignments = [];
    const unmatched = [];
    for (const applicant of applicants) {
      const plot = assigned.get(applicant.id);
      if (plot) assignments.push({ applicant: applicant.id, plot, preference_rank: applicant.ranked_plots.indexOf(plot) + 1 });
      else unmatched.push(applicant.id);
    }
    return { assignments, unmatched };
  },
};
