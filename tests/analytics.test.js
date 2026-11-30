import test from 'node:test';
import assert from 'node:assert/strict';
import {propertiesFor,identityFor,createAnalytics} from '../analytics.js';
import {AnalyticsQueue,installAnalytics} from '../analytics-worker.js';
const storage = () => {let data={};return {get:async()=>structuredClone(data),set:async next=>{data=structuredClone({...data,...next})}}};
function fixture(transport) {let id=0;const sent=[];const store=storage();const q=new AnalyticsQueue({storage:store,version:'3.1.0',uuid:()=>`id-${++id}`,transport:async (...args)=>{sent.push(JSON.parse(args[1].body));return transport?transport(...args):{ok:true,status:200}}});return {q,sent,store};}
test('schema injects platform/version/category, strips reserved fields and sensitive values',()=>{
 const p=propertiesFor('Change Selected Metrics',{platform:'commerce',category:'Wrong',Retailer:'Target','Performance Mode':'History',Mode:'Vendor',Tab:'Sales',Entry:'Direct','Sub Tab':'Inventory','Page Type':'Detail','Feature Module':'Sales',email:'secret',url:'https://private/',accessToken:'secret','Selected Metrics':['saleAmount','secret','onHandQuantity'],'Selected Count':99},'3.1.0');
 assert.deepEqual(p,{category:'Experience',platform:'product_iq','Extension Version':'3.1.0',Retailer:'Target','Performance Mode':'History','Selected Metrics':['saleAmount','onHandQuantity'],'Selected Count':2});
 assert.equal(propertiesFor('Arbitrary secret event'),null);
 assert.deepEqual(propertiesFor('Open Side Panel',{},'3.1.0'),{category:'Browse',platform:'product_iq','Extension Version':'3.1.0'});
});
test('identify uses original padded ID and minimal traits; CN never groups; invalid IDs rejected',()=>{
 assert.deepEqual(identityFor({userId:12,clientId:34,mail:'private',userName:'private'},'US'),{userId:'00012',traits:{Userid:'12','Server Region':'COM',ClientID:'34'},groupId:'34'});
 assert.equal(identityFor({userId:12,clientId:34},'CN').groupId,undefined);
 assert.equal(identityFor({userId:'private@email'},'US'),null);
});
test('queue serializes identity before events; identify/group dedup; logout rotates anonymous ID',async()=>{
 const {q,sent}=fixture();
 await Promise.all([q.handle({kind:'identify',user:{userId:12,clientId:34},region:'US'}),q.handle({kind:'track',event:'Login Success'})]);
 assert.deepEqual(sent.flatMap(s=>s.batch.map(x=>x.type)),['identify','group','track']);
 const first=sent[0].batch[0];assert.equal(sent[1].batch[0].userId,'00012');
 await q.handle({kind:'identify',user:{userId:12,clientId:34},region:'US'});assert.equal(sent.length,2);
 await q.handle({kind:'reset'});await q.handle({kind:'track',event:'Open Side Panel'});
 assert.equal(sent.at(-1).batch[0].userId,undefined);assert.notEqual(sent.at(-1).batch[0].anonymousId,first.anonymousId);
 assert.equal(sent.at(-1).batch[0].context.page,undefined);
});
test('retry keeps message IDs, caps attempts, and network failure cannot reject behavior',async()=>{
 const {q,sent,store}=fixture(async()=>{throw Error('offline')});
 await q.handle({kind:'track',event:'Click Refresh'});await q.handle({kind:'flush'});await q.handle({kind:'flush'});await q.handle({kind:'flush'});
 assert.equal(sent.length,3);assert.equal(new Set(sent.map(s=>s.batch[0].messageId)).size,1);
 assert.equal((await store.get()).productIqAnalytics.queue.length,0);
});
test('client tolerates unavailable runtime and reports explicit events only',()=>{
 const messages=[];const client=createAnalytics({sendMessage:m=>{messages.push(m);return Promise.resolve()}},()=>({retailer:'amazon',mode:'Real Time'}));
 client.track('Click Refresh');client.track('Open Side Panel',{},false);
 assert.equal(messages[0].properties.Retailer,'Amazon');assert.equal(messages[1].properties.Retailer,undefined);
 assert.doesNotThrow(()=>createAnalytics(undefined,()=>({})).track('Click Refresh'));
});
test('worker accepts telemetry only from its own side panel',()=>{
 let listener;const api={runtime:{id:'self',getManifest:()=>({version:'3.1.0'}),getURL:p=>`chrome-extension://self/${p}`,onMessage:{addListener:f=>listener=f}},storage:{local:storage()}};
 installAnalytics(api);
 assert.equal(listener({action:'PRODUCT_IQ_ANALYTICS'},{id:'other',url:api.runtime.getURL('panel.html')},()=>{}),undefined);
 assert.equal(listener({action:'PRODUCT_IQ_ANALYTICS'},{id:'self',url:'https://example.com'},()=>{}),undefined);
});
test('default transport preserves native fetch global receiver instead of using queue as receiver',async()=>{
 const original=globalThis.fetch;let called=false;
 globalThis.fetch=async function(){assert.equal(this,globalThis,'browser fetch requires the global receiver');called=true;return {ok:true,status:200}};
 try {
   const store=storage();let id=0;
   const q=new AnalyticsQueue({storage:store,version:'3.1.1',uuid:()=>String(++id)});
   await q.handle({kind:'track',event:'Open Side Panel'});
   const state=(await store.get()).productIqAnalytics;
   assert.equal(called,true);assert.equal(state.queue.length,0);assert.equal(state.lastDelivery.status,'Accepted');assert.equal(state.lastDelivery.httpStatus,200);
 } finally {globalThis.fetch=original;}
});
test('failed delivery diagnostics record only a bounded error type, never error text',async()=>{
 const {q,store}=fixture(async()=>{throw new TypeError('private URL and token must not be saved')});
 await q.handle({kind:'track',event:'Click Refresh'});
 const state=(await store.get()).productIqAnalytics;
 assert.equal(state.lastDelivery.errorType,'TypeError');assert.equal(state.lastDelivery.status,'Request Failed');
 assert.equal(JSON.stringify(state).includes('private URL'),false);
});
