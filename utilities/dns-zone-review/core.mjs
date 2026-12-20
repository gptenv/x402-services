function requireValue(ok, message) { if (!ok) throw new Error(message); }
const copy = x => JSON.parse(JSON.stringify(x));
export const services = {
  'dns-zone-review': {
    title: 'DNS Zone Change Review',
    description: 'Compare DNS record inventories and flag potentially disruptive changes.',
    example: {before:[{name:'example.org',type:'A',value:'192.0.2.1',ttl:300}],after:[{name:'example.org',type:'A',value:'192.0.2.2',ttl:300}]},
    run(x) {
      function index(rows) {
        requireValue(Array.isArray(rows)&&rows.length<=2000,'Expected at most 2000 records');
        const m=new Map();
        for(const r of rows) {
          requireValue(r&&typeof r.name==='string'&&typeof r.type==='string'&&typeof r.value==='string'&&Number.isInteger(r.ttl)&&r.ttl>=0,'Invalid DNS record');
          const name=r.name.toLowerCase().replace(/\.$/,''),type=r.type.toUpperCase();
          const key=JSON.stringify([name,type,r.value]); requireValue(!m.has(key),'Duplicate record');
          m.set(key,{name,type,value:r.value,ttl:r.ttl});
        } return m;
      }
      const a=index(x.before),b=index(x.after);
      const removed=[...a].filter(([k])=>!b.has(k)).map(([,v])=>v);
      const added=[...b].filter(([k])=>!a.has(k)).map(([,v])=>v);
      const ttlChanges=[...b].filter(([k,v])=>a.has(k)&&a.get(k).ttl!==v.ttl).map(([k,v])=>({record:v,previousTtl:a.get(k).ttl}));
      const review=removed.filter(r=>['NS','MX','SOA','DS','DNSKEY'].includes(r.type)).map(r=>({reason:'Removal of delegation, mail or DNS security record',record:r}));
      return {added,removed,ttlChanges,review};
    }
  },

};
