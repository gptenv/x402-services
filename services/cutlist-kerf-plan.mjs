import { z } from 'zod';

export default {
  slug: "cutlist-kerf-plan",
  name: "Cutlist Kerf Plan",
  category: "Fabrication",
  description: "Pack pieces onto stock lengths with one saw kerf between cuts and report retained offcuts.",
  schema: z.object({stock_mm:z.number().int().positive().max(100000),kerf_mm:z.number().int().min(0).max(1000),pieces:z.array(z.object({id:z.string().min(1).max(60),mm:z.number().int().positive().max(100000)})).min(1).max(200)}).strict(),
  example: {"stock_mm":1000,"kerf_mm":3,"pieces":[{"id":"top","mm":600},{"id":"side","mm":397},{"id":"leg","mm":396}]},
  expected: {"stocks":[{"pieces":["top","side"],"offcut_mm":0},{"pieces":["leg"],"offcut_mm":604}],"unplaced":[],"method":"first-fit-decreasing"},
  run({stock_mm,kerf_mm,pieces}) {
  if(new Set(pieces.map(piece=>piece.id)).size!==pieces.length) throw new Error('Piece IDs must be unique.');
  const stocks=[];
  const unplaced=[];
  for(const piece of [...pieces].sort((a,b)=>b.mm-a.mm)){
    if(piece.mm>stock_mm){unplaced.push(piece.id);continue;}
    const stock=stocks.find(row=>row.offcut_mm>=piece.mm+kerf_mm);
    if(stock){stock.pieces.push(piece.id);stock.offcut_mm-=piece.mm+kerf_mm;}
    else stocks.push({pieces:[piece.id],offcut_mm:stock_mm-piece.mm});
  }
  return {stocks,unplaced,method:'first-fit-decreasing'};
},
};
