import { z } from 'zod';

const id = z.string().min(1).max(60);

export default {
  slug: "club-ranked-choice-tally",
  name: "Club Ranked Choice Tally",
  category: "Community operations",
  description: "Replay single-winner ranked ballots round by round and report exhausted ballots or an elimination tie.",
  schema: z.object({
    candidates: z.array(id).min(2).max(20),
    ballots: z.array(z.object({ ranks: z.array(id).min(1).max(20), count: z.number().int().min(1).max(100000) }).strict()).max(400),
  }).strict(),
  example: {"candidates":["A","B","C"],"ballots":[{"ranks":["A"],"count":4},{"ranks":["B"],"count":3},{"ranks":["C","B"],"count":2}]},
  expected: {"status":"winner","winner":"B","rounds":[{"counts":[{"candidate":"A","votes":4},{"candidate":"B","votes":3},{"candidate":"C","votes":2}],"exhausted":0,"eliminated":"C"},{"counts":[{"candidate":"A","votes":4},{"candidate":"B","votes":5}],"exhausted":0,"eliminated":null}]},
  run({ candidates, ballots }) {
    const continuing = new Set(candidates);
    if (continuing.size !== candidates.length || ballots.some(({ ranks }) =>
      new Set(ranks).size !== ranks.length || ranks.some(id => !continuing.has(id)))) {
      throw new Error('Candidates must be unique and each ballot may rank a known candidate once.');
    }
    const rounds = [];
    while (continuing.size) {
      const tally = new Map([...continuing].map(candidate => [candidate, 0]));
      let exhausted = 0;
      let active = 0;
      for (const ballot of ballots) {
        const choice = ballot.ranks.find(candidate => continuing.has(candidate));
        if (choice === undefined) exhausted += ballot.count;
        else {
          tally.set(choice, tally.get(choice) + ballot.count);
          active += ballot.count;
        }
      }
      const counts = [...tally].map(([candidate, votes]) => ({ candidate, votes }));
      const round = { counts, exhausted, eliminated: null };
      rounds.push(round);
      const leader = counts.find(row => row.votes * 2 > active);
      if (leader) return { status: 'winner', winner: leader.candidate, rounds };
      if (!active) return { status: 'no_active_ballots', winner: null, rounds };
      const minimum = Math.min(...tally.values());
      const lowest = counts.filter(row => row.votes === minimum).map(row => row.candidate);
      if (lowest.length > 1) return { status: 'elimination_tie', winner: null, tied: lowest, rounds };
      round.eliminated = lowest[0];
      continuing.delete(round.eliminated);
    }
    return { status: 'no_active_ballots', winner: null, rounds };
  },
};
