import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Api} from '../api.js';
test('market lookup sends authenticated bodyless POST; default GET and POST unchanged',async()=>{
 const api=new Api(),calls=[];
 api.session={platform:'US',accessToken:'mock',expiresAt:Date.now()+3600000};
 const originalFetch=globalThis.fetch;
 globalThis.fetch=async(url,options)=>{
  calls.push({url,...options});
  return {ok:true,json:async()=>({code:200,data:url.endsWith('/accountManage/market/search')?[{name:'US',marketAccountList:[{vendorGroupId:'101'}]}]:{}})};
 };
 try{
  await api.requestMarketPerformance('/Inventory/getInventoryForecastPageChart',{market:['US']});
  await api.request('/exampleGet',undefined);
  await api.request('/examplePost',{a:1});
  assert.deepEqual(calls.map(c=>c.method),['POST','POST','GET','POST']);
  assert.equal(calls[0].body,undefined);
  assert.equal(calls[0].headers.Authorization,'Bearer mock');
  assert.ok(calls[0].url.endsWith('/commerce-admin-newui/accountManage/market/search'));
  assert.deepEqual(JSON.parse(calls[1].body).vendorGroupIds,['101']);
  assert.equal(calls[2].body,undefined);
  assert.deepEqual(JSON.parse(calls[3].body),{a:1});
 }finally{globalThis.fetch=originalFetch}
});
test('market lookup HTTP failure is visible and prevents inventory query',async()=>{
 const api=new Api(),calls=[];
 api.session={platform:'US',accessToken:'mock',expiresAt:Date.now()+3600000};
 const originalFetch=globalThis.fetch;
 globalThis.fetch=async(url,options)=>{calls.push({url,method:options.method});return {ok:false,status:405}};
 try{
  await assert.rejects(api.requestMarketPerformance('/Inventory/getInventoryForecastPageChart',{market:['US']}),/HTTP 405/);
  assert.equal(calls.length,1);
  assert.equal(calls[0].method,'POST');
 }finally{globalThis.fetch=originalFetch}
});
