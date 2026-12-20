function requireValue(ok, message) { if (!ok) throw new Error(message); }
const copy = x => JSON.parse(JSON.stringify(x));
export const services = {
  'oci-platform-coverage': {
    title:'OCI Platform Coverage',
    description:'Compare image manifest platforms against required deployment targets.',
    example:{required:['linux/amd64','linux/arm64'],manifests:[{os:'linux',architecture:'amd64'}]},
    run(x) {
      requireValue(Array.isArray(x.required)&&Array.isArray(x.manifests)&&x.required.length<=500&&x.manifests.length<=500,'Expected platform and manifest arrays');
      const available=new Set(x.manifests.map(m=>{requireValue(m&&typeof m.os==='string'&&typeof m.architecture==='string','Invalid manifest platform');return [m.os,m.architecture,m.variant].filter(Boolean).join('/');}));
      requireValue(x.required.every(p=>typeof p==='string'&&/^[\w.-]+\/[\w.-]+(?:\/[\w.-]+)?$/.test(p)),'Invalid required platform');
      const required=[...new Set(x.required)],missing=required.filter(p=>!available.has(p));
      return {available:[...available],missing,covered:missing.length===0,extra:[...available].filter(p=>!required.includes(p))};
    }
  },

};
