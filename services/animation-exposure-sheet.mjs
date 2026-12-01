import { z } from 'zod';

const id = z.string().min(1).max(80);
const frame = z.number().int().min(1).max(100000);

export default {
  slug: "animation-exposure-sheet",
  name: "Animation Exposure Sheet",
  category: "Creative production",
  description: "Build compact frame ranges for animation layers from cel changes, including initial gaps and explicit clears.",
  schema: z.object({
    frame_count: frame,
    layers: z.array(z.object({
      id, changes: z.array(z.object({ frame, cel: id.nullable() }).strict()).max(120),
    }).strict()).max(40),
  }).strict(),
  example: {"frame_count":8,"layers":[{"id":"ink","changes":[{"frame":3,"cel":"a"},{"frame":5,"cel":"a"},{"frame":7,"cel":null}]},{"id":"bg","changes":[{"frame":1,"cel":"room"}]}]},
  expected: {"layers":[{"id":"ink","exposures":[{"first_frame":1,"last_frame":2,"cel":null},{"first_frame":3,"last_frame":6,"cel":"a"},{"first_frame":7,"last_frame":8,"cel":null}]},{"id":"bg","exposures":[{"first_frame":1,"last_frame":8,"cel":"room"}]}]},
  run({ frame_count, layers }) {
    if (new Set(layers.map(layer => layer.id)).size !== layers.length) throw new Error('Layer IDs must be unique.');
    return { layers: layers.map(layer => {
      if (new Set(layer.changes.map(change => change.frame)).size !== layer.changes.length ||
        layer.changes.some(change => change.frame > frame_count)) {
        throw new Error('Changes must name distinct frames within each layer.');
      }
      const exposures = [];
      let first_frame = 1;
      let cel = null;
      for (const change of [...layer.changes].sort((a, b) => a.frame - b.frame)) {
        if (change.cel === cel) continue;
        if (change.frame > first_frame) exposures.push({ first_frame, last_frame: change.frame - 1, cel });
        first_frame = change.frame;
        cel = change.cel;
      }
      exposures.push({ first_frame, last_frame: frame_count, cel });
      return { id: layer.id, exposures };
    }) };
  },
};
