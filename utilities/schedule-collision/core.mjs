function requireValue(ok, message) { if (!ok) throw new Error(message); }
const copy = x => JSON.parse(JSON.stringify(x));
export const services = {
  'schedule-collision': {
    title:'Schedule Collision Analyzer',
    description:'Find overlaps among explicit recurring execution windows in UTC.',
    example:{start:0,end:3600,events:[{name:'backup',first:0,every:900,duration:120},{name:'deploy',first:60,every:1800,duration:90}]},
    run(x) {
      requireValue(Number.isSafeInteger(x.start)&&Number.isSafeInteger(x.end)&&x.end>x.start&&x.end-x.start<=604800,'Expected UTC seconds within seven days');
      requireValue(Array.isArray(x.events)&&x.events.length<=100,'Expected at most 100 events');
      const windows=[];
      for(const e of x.events){requireValue(e&&typeof e.name==='string'&&Number.isSafeInteger(e.first)&&Number.isSafeInteger(e.every)&&e.every>0&&Number.isSafeInteger(e.duration)&&e.duration>0&&e.duration<=604800,'Invalid event');
        let t=e.first+Math.max(0,Math.floor((x.start-e.duration-e.first)/e.every)+1)*e.every;
        for(;t<x.end;t+=e.every){requireValue(windows.length<3000,'Too many windows');windows.push({name:e.name,start:Math.max(t,x.start),end:Math.min(t+e.duration,x.end)});}
      }
      windows.sort((a,b)=>a.start-b.start);const collisions=[];
      for(let i=0;i<windows.length;i++)for(let j=i+1;j<windows.length&&windows[j].start<windows[i].end;j++){requireValue(collisions.length<10000,'Too many overlaps');collisions.push({first:windows[i].name,second:windows[j].name,start:windows[j].start,end:Math.min(windows[i].end,windows[j].end)});}
      return {windowCount:windows.length,collisions};
    }
  }
};
