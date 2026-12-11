import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Api,marketVendorGroups} from '../api.js';
import {fetchSource} from '../data.js';

const range={start:'2026-08-05',end:'2026-08-18'},p={asin:'B012345678',countryCode:'US'};
const lookup='/accountManage/market/search',inventory='/Inventory/getInventoryForecastPageChart';
const fixture=[
 {name:'US',marketAccountList:[{vendorGroupId:'101'},{vendorGroupId:102},{vendorGroupId:'101'}]},
 {name:'CA',marketAccountList:[{vendorGroupId:'201'}]},
 {name:'DE',marketAccountList:[]}
];
function mock(rows=fixture){
 const api=new Api(),calls=[];
 api.session={platform:'US',expiresAt:Date.now()+3600000};
 api.raw=async(platform,path,options)=>{
  calls.push({platform,path,body:options.body,method:options.method});
  return {code:200,data:path===lookup?rows:{xAxis:[],dataList:[],sellableOnHandUnits:[]}};
 };
 return {api,calls};
}
test('market mapping preserves all matching IDs as strings, deduplicates, and rejects malformed response',()=>{
 const m=marketVendorGroups(fixture);
 assert.deepEqual(m.get('US'),['101','102']);
 assert.deepEqual(m.get('CA'),['201']);
 assert.deepEqual(m.get('DE'),[]);
 assert.throws(()=>marketVendorGroups({}));
 assert.throws(()=>marketVendorGroups([{name:'US',marketAccountList:[{}]}]));
});
test('inventory queries use only matching market groups; concurrent queries share one lookup; other sources unchanged',async()=>{
 const {api,calls}=mock();
 await Promise.all([
  fetchSource(api,'History Inventory',p,range,8),
  fetchSource(api,'History Inventory',{...p,countryCode:'CA'},range,8,undefined,'W')
 ]);
 await fetchSource(api,'History Inventory',p,range,8,undefined,'M');
 await fetchSource(api,'Price Tracker',p,range,8);
 assert.equal(calls.filter(c=>c.path===lookup).length,1);
 assert.equal(calls[0].body,undefined);
 assert.equal(calls[0].method,'POST');
 const inv=calls.filter(c=>c.path===inventory);
 assert.deepEqual(inv.map(c=>c.body.vendorGroupIds),[['101','102'],['201'],['101','102']]);
 assert.deepEqual(inv.map(c=>c.body.market),[['US'],['CA'],['US']]);
 assert.deepEqual(inv.map(c=>c.body.dimension),['Daily','Weekly','Monthly']);
 assert.ok(inv.every(c=>c.body.needPurchase===true));
 assert.equal(calls.at(-1).body.vendorGroupIds,undefined);
});
test('missing or failed scope never sends unfiltered inventory and failed lookup can retry',async()=>{
 const {api,calls}=mock();
 for(const countryCode of ['DE','JP'])await assert.rejects(fetchSource(api,'History Inventory',{...p,countryCode},range,8),/No vendor groups/);
 assert.equal(calls.filter(c=>c.path===inventory).length,0);
 const bad=mock({});
 await assert.rejects(fetchSource(bad.api,'History Inventory',p,range,8),/resolve marketplace scope/);
 await assert.rejects(fetchSource(bad.api,'History Inventory',p,range,8),/resolve marketplace scope/);
 assert.deepEqual(bad.calls.map(c=>c.path),[lookup,lookup]);
});
test('account epoch change while scope is pending blocks old inventory and reloads scope for new account',async()=>{
 const {api,calls}=mock();
 let resolve,started;
 const entered=new Promise(r=>started=r);
 api.raw=async(platform,path,options)=>{
  calls.push({platform,path,body:options.body});
  if(path===lookup&&calls.filter(c=>c.path===lookup).length===1){started();return new Promise(r=>resolve=r)}
  return {code:200,data:path===lookup?[{name:'US',marketAccountList:[{vendorGroupId:'999'}]}]:{xAxis:[]}};
 };
 const old=fetchSource(api,'History Inventory',p,range,8);
 await entered;
 api.epoch++;api.marketScope=null;api.session={platform:'US',expiresAt:Date.now()+3600000};
 resolve({code:200,data:fixture});
 await assert.rejects(old,/Account changed/);
 await fetchSource(api,'History Inventory',p,range,8);
 assert.deepEqual(calls.filter(c=>c.path===inventory).map(c=>c.body.vendorGroupIds),[['999']]);
});
test('aborted caller does not send inventory or cancel another caller sharing the scope',async()=>{
 const {api,calls}=mock();
 const controller=new AbortController();
 let resolve,started;
 const entered=new Promise(r=>started=r);
 api.raw=async(platform,path,options)=>{
  calls.push({platform,path,body:options.body});
  if(path===lookup){started();return new Promise(r=>resolve=r)}
  return {code:200,data:{xAxis:[]}};
 };
 const old=fetchSource(api,'History Inventory',p,range,8,controller.signal);
 await entered;
 const next=fetchSource(api,'History Inventory',{...p,countryCode:'CA'},range,8);
 controller.abort();resolve({code:200,data:fixture});
 await assert.rejects(old,/Aborted/);
 await next;
 assert.equal(calls.filter(c=>c.path===lookup).length,1);
 assert.deepEqual(calls.filter(c=>c.path===inventory).map(c=>c.body.vendorGroupIds),[['201']]);
});

test('real-time inventory uses the same market scope as historical inventory and shares it with sales',async()=>{
 const {api,calls}=mock();
 const real='/Inventory/getHighlyAvailableInventoryPageChart';
 await Promise.all([
  fetchSource(api,'Realtime Inventory',p,range,8),
  fetchSource(api,'History Inventory',p,range,8)
 ]);
 await fetchSource(api,'Realtime Inventory',{...p,countryCode:'CA'},range,8,undefined,'H');
 await fetchSource(api,'Realtime Sales',p,range,8);
 assert.equal(calls.filter(c=>c.path===lookup).length,1);
 assert.deepEqual(calls.filter(c=>c.path===real).map(c=>c.body.vendorGroupIds),[['101','102'],['201']]);
 assert.deepEqual(calls.filter(c=>c.path===real).map(c=>c.body.market),[['US'],['CA']]);
 assert.ok(calls.filter(c=>c.path===real).every(c=>c.body.repSuggestionType==='4'&&!('needPurchase' in c.body)));
 assert.deepEqual(calls.filter(c=>c.path===inventory)[0].body.vendorGroupIds,['101','102']);
 assert.deepEqual(calls.at(-1).body.vendorGroupIds,['101','102']);
 await assert.rejects(fetchSource(api,'Realtime Inventory',{...p,countryCode:'DE'},range,8),/No vendor groups/);
 assert.equal(calls.filter(c=>c.path===real).length,2);
});

test('both sales endpoints scope exact marketplace with plural markets and preserve original comparison/grain fields',async()=>{
 const {api,calls}=mock();
 const hist='/sales/productSalesPerformance',real='/sales/realTimeSalesPerformance';
 await Promise.all([
  fetchSource(api,'History Sales',p,range,8,undefined,'W','PoP'),
  fetchSource(api,'Realtime Sales',{...p,countryCode:'CA'},range,8,undefined,'H','YoY'),
  fetchSource(api,'History Inventory',p,range,8),
  fetchSource(api,'Realtime Inventory',p,range,8)
 ]);
 assert.equal(calls.filter(c=>c.path===lookup).length,1);
 const h=calls.find(c=>c.path===hist).body,r=calls.find(c=>c.path===real).body;
 assert.deepEqual(h.vendorGroupIds,['101','102']);
 assert.deepEqual(r.vendorGroupIds,['201']);
 assert.deepEqual(h.markets,['US']);assert.deepEqual(r.markets,['CA']);
 assert.ok(!('market' in h)&&!('market' in r));
 assert.equal(h.tabPosition,'W');assert.equal(r.tabPosition,'H');
 assert.equal(h.isShowCompare,true);assert.equal(h.isCompareCustom,true);assert.equal(r.isCompareCustom,false);
 assert.equal(h.compareEndDate,'2026-08-04');assert.equal(r.compareStartDate,'2025-08-05');
 assert.deepEqual(h.searchKeys,[p.asin]);assert.deepEqual(r.productValue.searchKeys,[p.asin]);
 for(const source of ['History Sales','Realtime Sales'])await assert.rejects(fetchSource(api,source,{...p,countryCode:'DE'},range,8),/No vendor groups/);
 assert.equal(calls.filter(c=>c.path===hist||c.path===real).length,2);
});
