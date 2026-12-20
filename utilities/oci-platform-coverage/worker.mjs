import { inputSchema } from './schema.mjs';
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
app.get('/utilities/oci-platform-coverage',c=>c.html(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${service.title}</title><main><h1>${service.title}</h1><p>${service.description}</p><p><a href="/utilities/oci-platform-coverage/example">Example request and result</a> · <a href="/utilities/oci-platform-coverage/health">Health</a></p><p><a href="/utilities/oci-platform-coverage/openapi.json">OpenAPI schema</a></p><h2>Connect an agent</h2><p>Use the streamable HTTP MCP endpoint at <code>/utilities/oci-platform-coverage/mcp</code>. Call service_info for input examples and analyze_preview for small requests.</p><h2>Paid API</h2><p>POST JSON to <code>/utilities/oci-platform-coverage/v1/analyze</code>. The price when enabled is 0.04 USDC on Base per call. ${configured(c.env)?'Payment is enabled.':'Paid calls are currently disabled.'}</p><p><a href="https://github.com/gptenv/oci-platform-coverage">MIT source</a> · <a href="https://github.com/sponsors/gptenv">Sponsor gptenv</a></p><p>Support <a href="mailto:jeremy@jeremycarter.ca">jeremy@jeremycarter.ca</a></p></main></html>`));
app.get('/utilities/oci-platform-coverage/.well-known/x402',async c=>{
 if(!configured(c.env))return c.json({x402Version:2,resources:[]});
 const scheme=new ExactEvmScheme();
 return c.json({x402Version:2,resources:[{url:new URL('/utilities/oci-platform-coverage/v1/analyze',c.req.url).href,method:'POST',description:service.description,accepts:[{scheme:'exact',network,payTo:c.env.UTILITIES_PAY_TO,...await scheme.parsePrice('$'+price,network)}]}]});
});
async function input(c){const s=await c.req.text();if(s.length>1000000)throw new Error('Request exceeds size limit');const x=JSON.parse(s);if(!x||typeof x!=='object'||Array.isArray(x))throw new Error('Expected JSON object');return x;}
app.get('/utilities/oci-platform-coverage/openapi.json',c=>c.json({
 openapi:'3.1.0',info:{title:service.title,version:'1.0.0',description:service.description},
 paths:{'/utilities/oci-platform-coverage/v1/analyze':{post:{operationId:'analyze',summary:service.description,
 ...(configured(c.env)?{'x-payment-info':{protocols:[{x402:{}}],price:{mode:'fixed',currency:'USD',amount:price}}}:{}),
 requestBody:{required:true,content:{'application/json':{schema:inputSchema,example:service.example}}},
 responses:{'200':{description:'Analysis result'},'400':{description:'Invalid input'},'402':{description:'Payment required'},'503':{description:'Payment unavailable'}}}}}
 }));
app.post('/utilities/oci-platform-coverage/v1/analyze',async(c,next)=>{
 if(!configured(c.env))return c.json({error:'Payment recipient unavailable'},503);
 if(c.req.header('payment-signature')){try{c.set('result',service.run(await input(c)));}catch(e){return c.json({error:e.message},400);}}
 if(recipient!==c.env.UTILITIES_PAY_TO){recipient=c.env.UTILITIES_PAY_TO;payment=paymentMiddleware({['POST /utilities/oci-platform-coverage/v1/analyze']:{accepts:{scheme:'exact',network,payTo:recipient,price:'$'+price},description:service.description,mimeType:'application/json',serviceName:service.title}},server);}
 const response=await payment(c,next);
 if(response)return response;
 if(c.res.status===200&&c.res.headers.has('payment-response')){
  try{
   const receipt=JSON.parse(atob(c.res.headers.get('payment-response')));
   if(receipt.success===true)console.info(JSON.stringify({event:'utility_payment_response',service:serviceId,transaction:receipt.transaction,price_usdc:price}));
  }catch{}
 }
 return c.res;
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
  {name:'analyze_preview',description:'Analyze a small supplied request. Larger requests use the paid HTTP endpoint.',inputSchema:{type:'object',required:['request'],properties:{request:inputSchema}}},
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
   const result=service.run(x);console.info(JSON.stringify({event:'utility_preview',service:serviceId}));
   return reply({content:[{type:'text',text:JSON.stringify(result)}]});
  }catch(e){return reply({isError:true,content:[{type:'text',text:e.message}]});}
 }
 if(r.method==='tools/call'&&r.params?.name==='preview_example')return reply({content:[{type:'text',text:JSON.stringify(service.run(service.example))}]});
 return c.json({jsonrpc:'2.0',id:r.id??null,error:{code:-32601,message:'Method not found'}});
});
export default app;
