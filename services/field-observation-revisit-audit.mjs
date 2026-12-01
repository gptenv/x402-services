import { z } from 'zod';

const id = z.string().min(1).max(60);
const day = z.number().int().min(0).max(100000);

export default {
  slug: "field-observation-revisit-audit",
  name: "Field Observation Revisit Audit",
  category: "Field operations",
  description: "Compare surveyed stations against a visit plan and flag visits that lack effort, fall outside their round, or are still missing.",
  schema: z.object({
    stations: z.array(id).min(1).max(120),
    rounds: z.array(z.object({
      id, first_day: day, last_day: day, min_effort_minutes: z.number().int().min(1).max(1440),
    }).strict()).min(1).max(30),
    observations: z.array(z.object({
      id, station: id, round: id, day, effort_minutes: z.number().int().min(0).max(1440),
    }).strict()).max(400),
  }).strict(),
  example: {"stations":["E","W"],"rounds":[{"id":"spring","first_day":5,"last_day":8,"min_effort_minutes":20}],"observations":[{"id":"1","station":"E","round":"spring","day":6,"effort_minutes":21},{"id":"2","station":"W","round":"spring","day":6,"effort_minutes":5}]},
  expected: {"rounds":[{"id":"spring","completed_stations":["E"],"missing_stations":["W"]}],"issues":[{"id":"2","reason":"insufficient_effort"}]},
  run({ stations, rounds, observations }) {
    const knownStations = new Set(stations);
    const byRound = new Map(rounds.map(round => [round.id, { ...round, complete: new Set() }]));
    if (knownStations.size !== stations.length || byRound.size !== rounds.length ||
      new Set(observations.map(row => row.id)).size !== observations.length ||
      rounds.some(round => round.first_day > round.last_day)) {
      throw new Error('IDs must be unique within each list and round dates must be ordered.');
    }
    const issues = [];
    for (const observation of observations) {
      const { id, station, day, effort_minutes } = observation;
      const round = byRound.get(observation.round);
      if (!round || !knownStations.has(station)) issues.push({ id, reason: 'unknown_station_or_round' });
      else if (day < round.first_day || day > round.last_day) issues.push({ id, reason: 'outside_round' });
      else if (effort_minutes < round.min_effort_minutes) issues.push({ id, reason: 'insufficient_effort' });
      else round.complete.add(station);
    }
    return { rounds: [...byRound.values()].map(round => ({
      id: round.id,
      completed_stations: stations.filter(station => round.complete.has(station)),
      missing_stations: stations.filter(station => !round.complete.has(station)),
    })), issues };
  },
};
