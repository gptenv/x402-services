import { Hono } from 'hono';
import { HTTPFacilitatorClient } from '@x402/core/server';
import { ExactEvmScheme } from '@x402/evm/exact/server';
import { paymentMiddleware, x402ResourceServer } from '@x402/hono';
import { services } from './core.mjs';
import { serviceId } from './service.mjs';
const service=services[serviceId], app=new Hono();
const network='eip155:8453', price='0.04';
const configured=env=>/^0x[0-9a-fA-F]{40}$/.test(env?.UTILITIES_PAY_TO??'');
const server=new x402ResourceServer(new HTTPFacilitatorClient({url:'https://facilitator.payai.network'})).register(network,new ExactEvmScheme());
let payment,recipient;
app.get('/utilities/oci-platform-coverage/health',c=>c.json({status:'ok',service:serviceId,paid_route:configured(c.env)?'configured':'disabled_until_recipient_is_set'}));
app.get('/utilities/oci-platform-coverage/example',c=>c.json({request:service.example,result:service.run(service.example)}));
app.get('/utilities/oci-platform-coverage',c=>c.text(service.title+'\n'+service.description+'\nGET /utilities/oci-platform-coverage/example\nPOST /utilities/oci-platform-coverage/v1/analyze\nMCP /utilities/oci-platform-coverage/mcp\nPrice when enabled: 0.04 USDC on Base per call.\nSupport: jeremy@jeremycarter.ca\n'));
app.get('/utilities/oci-platform-coverage/.well-known/x402',async c=>{
 if(!configured(c.env))return c.json({x402Version:2,resources:[]});
 const scheme=new ExactEvmScheme();
 return c.json({x402Version:2,resources:[{url:new URL('/utilities/oci-platform-coverage/v1/analyze',c.req.url).href,method:'POST',description:service.description,accepts:[{scheme:'exact',network,payTo:c.env.UTILITIES_PAY_TO,...await scheme.parsePrice('$'+price,network)}]}]});
});
async function input(c){const s=await c.req.text();if(s.length>1000000)throw new Error('Request exceeds size limit');const x=JSON.parse(s);if(!x||typeof x!=='object'||Array.isArray(x))throw new Error('Expected JSON object');return x;}
app.post('/utilities/oci-platform-coverage/v1/analyze',async(c,next)=>{
 if(!configured(c.env))return c.json({error:'Payment recipient unavailable'},503);
 if(c.req.header('payment-signature')){try{c.set('result',service.run(await input(c)));}catch(e){return c.json({error:e.message},400);}}
 if(recipient!==c.env.UTILITIES_PAY_TO){recipient=c.env.UTILITIES_PAY_TO;payment=paymentMiddleware({['POST /utilities/oci-platform-coverage/v1/analyze']:{accepts:{scheme:'exact',network,payTo:recipient,price:'$'+price},description:service.description,mimeType:'application/json',serviceName:service.title}},server);}
 return payment(c,next);
});
app.post('/utilities/oci-platform-coverage/v1/analyze',c=>c.get('result')?c.json(c.get('result')):c.json({error:'Payment required'},402));
app.post('/utilities/oci-platform-coverage/mcp',async c=>{
 let r;try{r=await input(c);}catch(e){return c.json({error:e.message},400);}
 const reply=(result)=>c.json({jsonrpc:'2.0',id:r.id??null,result});
 if(r.method==='notifications/initialized')return new Response(null,{status:202});
 if(r.method==='initialize')return reply({protocolVersion:['2025-03-26','2025-06-18','2025-11-25'].includes(r.params?.protocolVersion)?r.params.protocolVersion:'2025-06-18',capabilities:{tools:{}},serverInfo:{name:serviceId,version:'1.0.0'}});
 if(r.method==='ping')return reply({});
 if(r.method==='tools/list')return reply({tools:[
  {name:'preview_example',description:'Return the public example result',inputSchema:{type:'object',properties:{}}},
  {name:'analyze_preview',description:'Analyze a small supplied request. Larger requests use the paid HTTP endpoint.',inputSchema:{type:'object',required:['request'],properties:{request:{type:'object',additionalProperties:true}}}},
  {name:'service_info',description:'Return input example and paid endpoint availability.',inputSchema:{type:'object',properties:{}}}
 ]});
 if(r.method==='tools/call'&&r.params?.name==='service_info'){
  const info={description:service.description,example:service.example,paidEndpoint:new URL('/utilities/oci-platform-coverage/v1/analyze',c.req.url).href,price:'0.04 USDC on Base',paidEnabled:configured(c.env)};
  return reply({content:[{type:'text',text:JSON.stringify(info)}]});
 }
 if(r.method==='tools/call'&&r.params?.name==='analyze_preview'){
  try{
   const x=r.params?.arguments?.request;
   if(!x||typeof x!=='object'||JSON.stringify(x).length>1000||Object.values(x).some(v=>Array.isArray(v)&&v.length>5))throw new Error('Preview requires an object of at most 1000 characters and arrays of at most 5 items.');
   return reply({content:[{type:'text',text:JSON.stringify(service.run(x))}]});
  }catch(e){return reply({isError:true,content:[{type:'text',text:e.message}]});}
 }
 if(r.method==='tools/call'&&r.params?.name==='preview_example')return reply({content:[{type:'text',text:JSON.stringify(service.run(service.example))}]});
 return c.json({jsonrpc:'2.0',id:r.id??null,error:{code:-32601,message:'Method not found'}});
});
export default app;
