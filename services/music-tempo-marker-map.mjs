import { z } from 'zod';

const beat = z.number().min(0).max(1000000);

export default {
  slug: "music-tempo-marker-map",
  name: "Music Tempo Marker Map",
  category: "Creative production",
  description: "Convert beat markers to elapsed milliseconds across a piecewise constant tempo map.",
  schema: z.object({
    changes: z.array(z.object({ beat, bpm: z.number().min(10).max(500) }).strict()).min(1).max(200),
    markers: z.array(z.object({ id: z.string().min(1).max(80), beat }).strict()).max(200),
  }).strict(),
  example: {"changes":[{"beat":0,"bpm":120},{"beat":4,"bpm":60}],"markers":[{"id":"downbeat","beat":6},{"id":"pickup","beat":1.5}]},
  expected: {"markers":[{"id":"downbeat","elapsed_ms":4000},{"id":"pickup","elapsed_ms":750}]},
  run({ changes, markers }) {
    const ordered = [...changes].sort((a, b) => a.beat - b.beat);
    if (ordered[0].beat !== 0 || new Set(ordered.map(row => row.beat)).size !== ordered.length) {
      throw new Error('Tempo changes require unique beats and a change at beat zero.');
    }
    let elapsed = 0;
    const sections = ordered.map((change, index) => {
      const previous = ordered[index - 1];
      if (previous) elapsed += (change.beat - previous.beat) * 60000 / previous.bpm;
      return { ...change, elapsed };
    }).reverse();
    return { markers: markers.map(marker => {
      const section = sections.find(row => row.beat <= marker.beat);
      const elapsed_ms = Math.round(section.elapsed + (marker.beat - section.beat) * 60000 / section.bpm);
      return { id: marker.id, elapsed_ms };
    }) };
  },
};
