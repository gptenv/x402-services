function requireValue(ok, message) { if (!ok) throw new Error(message); }
const copy = x => JSON.parse(JSON.stringify(x));
export const services = {
  'json-patch-preview': {
    title:'JSON Patch Preview',
    description:'Preview JSON Patch changes against a supplied document with operation level errors.',
    example:{document:{version:1},patch:[{op:'test',path:'/version',value:1},{op:'replace',path:'/version',value:2}]},
    run(x) {
      requireValue(Object.hasOwn(x,'document')&&Array.isArray(x.patch)&&x.patch.length<=500,'Expected document and patch');
      let doc=copy(x.document); const applied=[];
      function tokens(p){requireValue(typeof p==='string'&&(p===''||p.startsWith('/'))&&!/~(?![01])/u.test(p),'Invalid JSON Pointer');return p===''?[]:p.slice(1).split('/').map(t=>t.replace(/~1/g,'/').replace(/~0/g,'~'));}
      function equal(a,b){if(a===b)return true;if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;const k=Object.keys(a);return k.length===Object.keys(b).length&&k.every(t=>Object.hasOwn(b,t)&&equal(a[t],b[t]));}
      function key(o,k,add){requireValue(o!==null&&typeof o==='object','Path parent is not a container');if(Array.isArray(o)){if(k==='-'&&add)return o.length;requireValue(/^(0|[1-9]\d*)$/.test(k),'Invalid array index');const n=Number(k);requireValue(n<o.length||(add&&n===o.length),'Array index out of bounds');return n;}return k;}
      function read(ts){let o=doc;for(const t of ts){const k=key(o,t,false);requireValue(Object.hasOwn(o,k),'Missing path');o=o[k];}return o;}
      function change(ts,op,val){if(!ts.length){requireValue(op!=='remove','Root removal is unsupported');doc=copy(val);return;}const o=read(ts.slice(0,-1)),k=key(o,ts.at(-1),op==='add');if(op!=='add')requireValue(Object.hasOwn(o,k),'Missing path');if(Array.isArray(o)){if(op==='add')o.splice(k,0,copy(val));else if(op==='remove')o.splice(k,1);else o[k]=copy(val);}else if(op==='remove')delete o[k];else Object.defineProperty(o,k,{value:copy(val),writable:true,enumerable:true,configurable:true});}
      for(const [i,p] of x.patch.entries())try{
        requireValue(p&&['add','remove','replace','test','copy','move'].includes(p.op),'Unsupported operation');
        const ts=tokens(p.path);
        if(p.op==='test'){requireValue(Object.hasOwn(p,'value')&&equal(read(ts),p.value),'Test failed');}
        else if(p.op==='copy'||p.op==='move'){const from=tokens(p.from);requireValue(!(p.op==='move'&&ts.length>from.length&&from.every((v,j)=>v===ts[j])),'Cannot move into descendant');const v=copy(read(from));if(p.op==='move'&&JSON.stringify(from)===JSON.stringify(ts)){}else{if(p.op==='move')change(from,'remove');change(ts,'add',v);}}
        else {requireValue(p.op==='remove'||Object.hasOwn(p,'value'),'Missing value');change(ts,p.op,p.value);}
        applied.push(i);
      }catch(e){return {success:false,failedOperation:i,error:e.message,applied,partialDocument:doc};}
      return {success:true,applied,document:doc};
    }
  },

};
