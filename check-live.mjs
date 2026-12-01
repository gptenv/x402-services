import assert from 'node:assert/strict';
import { validateDiscoveryExtension } from '@x402/extensions/bazaar';
import { services } from './catalog.mjs';

const host = 'https://gptenv-x402-catalog.defcronyke.workers.dev';
const baseline = 'https://release-data-qa.defcronyke.workers.dev/.well-known/x402';
const ua = 'gptenv-x402-Operations/1.0';
const usdc = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';
async function request(url, body) {
  const headers = {'User-Agent':ua};
  if (body !== undefined) headers['Content-Type']='application/json';
  const response = await fetch(url, {method:body===undefined?'GET':'POST',headers,
    body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
  return [response,await response.json()];
}
const [old,catalog,api,declaration,agent] = await Promise.all([
  baseline,host+'/.well-known/x402',host+'/openapi.json',host+'/.well-known/paycheck.json',
  host+'/.well-known/agent.json',
].map(async url=>{
  const [res,data] = await request(url);
  assert.equal(res.status,200,url);
  return data;
}));
const addresses = new Set(old.resources.flatMap(route=>route.accepts.map(offer=>offer.payTo.toLowerCase())));
assert.equal(addresses.size,1);
const recipient = [...addresses][0];
assert.equal(catalog.resources.length,services.length+1);
assert.equal(Object.keys(api.paths).length,services.length+1);
assert.equal(Object.keys(declaration.requests).length,services.length);
assert(declaration.tests['/invoice-three-way-match/v1/check']?.length === 1);
assert(Buffer.byteLength(JSON.stringify(declaration)) <= 48_000);
assert.deepEqual(declaration.payTo.map(value=>value.toLowerCase()),[recipient]);
const resources = new Map(catalog.resources.map(item=>[item.url,item]));
assert.equal(resources.size,services.length+1);
assert.equal(agent.origin,new URL(host).hostname);
assert.equal(agent.payout_address.toLowerCase(),recipient);
assert.deepEqual(agent.payments.x402.networks.map(({network,asset,contract})=>[network,asset,contract.toLowerCase()]),
  [['base','USDC',usdc]]);
assert.equal(agent.intents.length,resources.size);
assert.equal(new Set(agent.intents.map(intent=>intent.endpoint)).size,resources.size);
for (const intent of agent.intents) {
  const resource = resources.get(host+intent.endpoint);
  assert(resource,intent.endpoint);
  assert.deepEqual([intent.method,intent.price.amount,intent.price.currency,intent.price.network],
    [resource.method,Number(resource.price_usdc),'USDC','base'],intent.endpoint);
}
const downloadPath = '/commerce-kit/v1/download';
const kit = resources.get(host+downloadPath);
assert.equal(kit.method,'GET');
assert.equal(kit.price_usdc,'49.00');
assert.equal(api.paths[downloadPath].get['x-payment-info'].price.amount,'49.00');
const [kitResponse,kitQuote] = await request(kit.url);
assert.equal(kitResponse.status,402);
assert.equal(kitResponse.headers.has('Content-Disposition'),false);
assert.equal(kitResponse.headers.has('Payment-Required'),true);
assert.equal(kitQuote.resource.url,kit.url);
assert.equal(kitQuote.accepts.length,1);
const [kitOffer] = kitQuote.accepts;
assert.deepEqual([kitOffer.network,kitOffer.amount,kitOffer.asset.toLowerCase(),kitOffer.payTo.toLowerCase()],
  ['eip155:8453','49000000',usdc,recipient]);

for (let index=0;index<services.length;index+=5) {
  await Promise.all(services.slice(index,index+5).map(async service=>{
    const path = '/'+service.slug+'/v1/check';
    const item = resources.get(host+path);
    assert.equal(item.method,'POST',service.slug);
    assert.equal(item.checkout_url,host+'/'+service.slug+'/buy',service.slug);
    assert.equal(item.example_checkout_url,item.checkout_url+'?sample=1',service.slug);
    assert.deepEqual(item.probe_body,service.example,service.slug);
    assert.deepEqual(declaration.requests[path].body,service.example,service.slug);
    assert.equal(api.paths[path].post['x-payment-info'].price.amount,'0.04',service.slug);
    const [response,example] = await request(item.example_url);
    assert.equal(response.status,200,service.slug);
    assert.deepEqual(example,{request:service.example,result:service.expected},service.slug);
    if (declaration.tests[path]) {
      assert.equal(declaration.tests[path].length,1,service.slug);
      const [knownAnswer] = declaration.tests[path];
      assert.equal(knownAnswer.method,'POST',service.slug);
      assert.deepEqual(knownAnswer.body,example.request,service.slug);
      assert(knownAnswer.expect.length >= 1 && knownAnswer.expect.length <= 3,service.slug);
      for (const check of knownAnswer.expect) {
        const keys = check.path.slice(2).replace(/\[(\d+)\]/g,'.$1').split('.');
        assert.equal(keys.reduce((value,key)=>value?.[key],example.result),check.equals,service.slug);
      }
    }
    const [probe,quote] = await request(item.url,example.request);
    assert.equal(probe.status,402,service.slug);
    assert(probe.headers.has('Payment-Required'),service.slug);
    assert.equal(quote.x402Version,2,service.slug);
    assert.equal(quote.resource.url,item.url,service.slug);
    assert.equal(quote.accepts.length,1,service.slug);
    const discovery = quote.extensions?.bazaar;
    assert.equal(validateDiscoveryExtension(discovery).valid,true,service.slug);
    assert.equal(discovery.info.input.method,'POST',service.slug);
    assert.deepEqual(discovery.info.input.body,service.example,service.slug);
    const [offer] = quote.accepts;
    assert.deepEqual([offer.network,offer.amount,offer.asset.toLowerCase(),offer.payTo.toLowerCase()],
      ['eip155:8453','40000',usdc,recipient],service.slug);
    const checkout = await fetch(item.example_checkout_url,{headers:{'User-Agent':ua},signal:AbortSignal.timeout(10000)});
    assert.equal(checkout.status,200,service.slug);
    const page = await checkout.text();
    assert(page.includes('data-endpoint="'+item.url+'"') && page.includes('data-amount="40000"'),service.slug);
    assert(page.includes('The free example is loaded.'),service.slug);
  }));
}
console.log(JSON.stringify({checked_at:new Date().toISOString(),verified_services:services.length,
  amount_micros:40000,verified_example_checkouts:services.length,verified_downloads:1,download_amount_micros:49000000,
  network:'eip155:8453',matches_published_recipient:true,signed_payments_sent:0}));
