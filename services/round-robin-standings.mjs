import { z } from 'zod';

const id = z.string().min(1).max(80);
const count = z.number().int().min(0).max(1000);

export default {
  slug: "round-robin-standings",
  name: "Round Robin Standings",
  category: "Event operations",
  description: "Build standings from completed round-robin matches using caller-defined points and goal-difference tiebreaks.",
  schema: z.object({
    teams: z.array(id).min(2).max(32),
    points: z.object({ win: count, draw: count, loss: count }).strict(),
    matches: z.array(z.object({ home: id, away: id, home_score: count, away_score: count }).strict()).max(496),
  }).strict(),
  example: {"teams":["A","B","C"],"points":{"win":3,"draw":1,"loss":0},"matches":[{"home":"A","away":"B","home_score":2,"away_score":1},{"home":"C","away":"B","home_score":0,"away_score":0}]},
  expected: {"standings":[{"rank":1,"team":"A","played":1,"points":3,"goals_for":2,"goal_difference":1},{"rank":2,"team":"C","played":1,"points":1,"goals_for":0,"goal_difference":0},{"rank":3,"team":"B","played":2,"points":1,"goals_for":1,"goal_difference":-1}],"remaining_matches":1},
  run({ teams, points, matches }) {
    if (!(points.win >= points.draw && points.draw >= points.loss)) {
      throw new Error('Points must be ordered from win through draw to loss.');
    }
    const table = new Map(teams.map(team => [team, { team, played: 0, points: 0, goals_for: 0, goal_difference: 0 }]));
    if (table.size !== teams.length) throw new Error('Team IDs must be unique.');
    const seen = new Set();
    for (const { home, away, home_score, away_score } of matches) {
      const key = JSON.stringify([home, away].sort());
      if (seen.has(key) || home === away || !table.has(home) || !table.has(away)) {
        throw new Error('Each match must pair two distinct known teams and may only be recorded once.');
      }
      seen.add(key);
      const update = (team, scored, conceded) => {
        const row = table.get(team);
        const outcome = scored > conceded ? 'win' : scored < conceded ? 'loss' : 'draw';
        row.played++;
        row.points += points[outcome];
        row.goals_for += scored;
        row.goal_difference += scored - conceded;
      };
      update(home, home_score, away_score);
      update(away, away_score, home_score);
    }
    const compare = (a, b) => b.points - a.points || b.goal_difference - a.goal_difference || b.goals_for - a.goals_for;
    const ordered = [...table.values()].sort(compare);
    let rank = 0;
    const standings = ordered.map((row, index) => {
      if (!index || compare(row, ordered[index - 1])) rank = index + 1;
      return { rank, ...row };
    });
    return { standings, remaining_matches: teams.length * (teams.length - 1) / 2 - seen.size };
  },
};
