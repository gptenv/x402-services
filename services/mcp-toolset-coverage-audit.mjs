import { z } from 'zod';

const tool = z.object({
  name: z.string().min(1).max(160),
  description: z.string().max(2000),
  input_fields: z.array(z.string().max(160)).max(100),
}).strict();

export default {
  slug: 'mcp-toolset-coverage-audit',
  name: 'MCP Toolset Coverage Audit',
  category: 'Agent systems',
  description: 'Map supplied agent tasks to MCP tool names, descriptions and input fields; reveal uncovered requirements, overlapping tools and unused tools without calling any server.',
  schema: z.object({
    tasks: z.array(z.object({ id: z.string().min(1).max(120), requirements: z.array(z.string().min(1).max(120)).min(1).max(30) }).strict()).min(1).max(100),
    tools: z.array(tool).min(1).max(200),
  }).strict(),
  example: {
    tasks: [
      { id: 'find-weather', requirements: ['forecast', 'location'] },
      { id: 'issue-refund', requirements: ['refund', 'transaction'] },
    ],
    tools: [
      { name: 'weather_forecast', description: 'Get a forecast for a location', input_fields: ['location', 'days'] },
      { name: 'refund_preview', description: 'Preview a refund for a transaction', input_fields: ['transaction_id', 'amount'] },
      { name: 'weather_now', description: 'Get current weather at a location', input_fields: ['location'] },
    ],
  },
  expected: {
    task_coverage: [
      { task_id: 'find-weather', matched_tools: ['weather_forecast', 'weather_now'], uncovered_requirements: [] },
      { task_id: 'issue-refund', matched_tools: ['refund_preview'], uncovered_requirements: [] },
    ],
    overlapping_tool_pairs: [['weather_forecast', 'weather_now']],
    unused_tools: [],
    summary: { task_count: 2, tool_count: 3, covered_tasks: 2, uncovered_requirement_count: 0, overlapping_pair_count: 1, unused_tool_count: 0 },
  },
  run({ tasks, tools }) {
    const folded = tools.map(item => ({ ...item, searchable: `${item.name} ${item.description} ${item.input_fields.join(' ')}`.toLowerCase() }));
    const task_coverage = tasks.map(task => {
      const matches = folded.map(item => ({ item, terms: task.requirements.filter(term => item.searchable.includes(term.toLowerCase())) }))
        .filter(candidate => candidate.terms.length);
      const covered = new Set(matches.flatMap(candidate => candidate.terms.map(term => term.toLowerCase())));
      return { task_id: task.id, matched_tools: matches.map(candidate => candidate.item.name),
        uncovered_requirements: task.requirements.filter(term => !covered.has(term.toLowerCase())) };
    });
    const usage = new Map(folded.map(item => [item.name, 0]));
    const pairs = [];
    for (let left = 0; left < folded.length; left++) for (let right = left + 1; right < folded.length; right++) {
      const shared = [...new Set(tasks.flatMap(task => task.requirements.map(term => term.toLowerCase())))]
        .filter(term => folded[left].searchable.includes(term) && folded[right].searchable.includes(term));
      if (shared.length) pairs.push([folded[left].name, folded[right].name]);
    }
    for (const row of task_coverage) for (const name of row.matched_tools) usage.set(name, usage.get(name) + 1);
    const unused_tools = [...usage].filter(([, count]) => count === 0).map(([name]) => name);
    const uncovered_requirement_count = task_coverage.reduce((sum, row) => sum + row.uncovered_requirements.length, 0);
    return { task_coverage, overlapping_tool_pairs: pairs, unused_tools,
      summary: { task_count: tasks.length, tool_count: tools.length,
        covered_tasks: task_coverage.filter(row => !row.uncovered_requirements.length).length,
        uncovered_requirement_count, overlapping_pair_count: pairs.length, unused_tool_count: unused_tools.length } };
  },
};
