import { z } from 'zod';

const id=z.string().min(1).max(80);

export default {
  slug: 'package-serial-containment',
  name: 'Package Serial Containment',
  category: 'Warehouse',
  description: 'Expand a pallet or carton hierarchy into item serials, then flag duplicate containers, duplicated serials, unmanifested scans and missing items.',
  schema: z.object({
    root:id,
    packages:z.array(z.object({
      id,children:z.array(id).max(50),serials:z.array(id).max(100),
    }).strict()).min(1).max(150),
    scans:z.array(id).max(500),
  }).strict(),
  example: {root:'pallet',packages:[{id:'pallet',children:['outer','extra'],serials:[]},{id:'outer',children:['inner'],serials:['b']},{id:'inner',children:[],serials:['a']},{id:'extra',children:['inner'],serials:['b','c']}],scans:['a','a','x','b']},
  expected: {manifest_serials:3,matched_serials:2,missing_serials:['c'],unmanifested_scans:['x'],duplicate_scans:['a'],duplicate_serials:['b'],repeated_packages:['inner']},
  run({ root, packages, scans }) {
    const byId = new Map(packages.map(row=>[row.id,row]));
    if (byId.size!==packages.length) throw new Error('Package definitions must have unique IDs.');
    const visited = new Set();
    const active = new Set();
    const manifested = new Set();
    const repeated_packages = new Set();
    const duplicate_serials = new Set();
    const visit = id=>{
      if (active.has(id)) throw new Error('A cycle exists in the selected package hierarchy.');
      if (visited.has(id)) {
        repeated_packages.add(id);
        return;
      }
      const row = byId.get(id);
      if (!row) throw new Error('The selected package hierarchy references an undefined package.');
      visited.add(id);
      active.add(id);
      for (const serial of row.serials) {
        if (manifested.has(serial)) duplicate_serials.add(serial);
        manifested.add(serial);
      }
      for (const child of row.children) visit(child);
      active.delete(id);
    };
    visit(root);
    const scanned = new Set();
    const duplicate_scans = new Set();
    const unmanifested_scans = new Set();
    for (const serial of scans) {
      if (scanned.has(serial)) duplicate_scans.add(serial);
      if (!manifested.has(serial)) unmanifested_scans.add(serial);
      scanned.add(serial);
    }
    const missing_serials = [...manifested].filter(serial=>!scanned.has(serial));
    return {
      manifest_serials:manifested.size,matched_serials:manifested.size-missing_serials.length,missing_serials,
      unmanifested_scans:[...unmanifested_scans],duplicate_scans:[...duplicate_scans],
      duplicate_serials:[...duplicate_serials],repeated_packages:[...repeated_packages],
    };
  },
};
