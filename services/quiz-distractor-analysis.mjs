import { z } from 'zod';

const option = z.string().min(1).max(60);
const count = z.number().int().min(0).max(1000000);

export default {
  slug: "quiz-distractor-analysis",
  name: "Quiz Distractor Analysis",
  category: "Education",
  description: "Summarize answer-choice selection rates, omitted responses and distractors that fail a minimum selection threshold.",
  schema: z.object({
    responses: count.min(1), correct: option,
    distractor_min_percent: z.number().min(0).max(100),
    choices: z.array(z.object({ option, selections: count }).strict()).min(2).max(20),
  }).strict(),
  example: {"responses":20,"correct":"b","distractor_min_percent":10,"choices":[{"option":"a","selections":1},{"option":"b","selections":14},{"option":"c","selections":3}]},
  expected: {"omitted":2,"correct_percent":70,"choices":[{"option":"a","percent":5,"underselected":true},{"option":"b","percent":70,"underselected":false},{"option":"c","percent":15,"underselected":false}]},
  run({ responses, correct, distractor_min_percent, choices }) {
    const selections = new Map(choices.map(row => [row.option, row.selections]));
    if (selections.size !== choices.length || !selections.has(correct)) {
      throw new Error('Choice labels must be unique and include the correct choice.');
    }
    const omitted = responses - choices.reduce((sum, row) => sum + row.selections, 0);
    if (omitted < 0) throw new Error('Choice counts cannot exceed total responses.');
    const percentFor = count => Number((100 * count / responses).toFixed(2));
    return { omitted, correct_percent: percentFor(selections.get(correct)), choices: choices.map(row => ({
      option: row.option,
      percent: percentFor(row.selections),
      underselected: row.option !== correct && 100 * row.selections / responses < distractor_min_percent,
    })) };
  },
};
