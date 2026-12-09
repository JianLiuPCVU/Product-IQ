import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildRequest,normalize,validateRange,fetchSource} from '../data.js';
const product={asin:'B012345678',countryCode:'US'},range={start:'2026-08-05',end:'2026-08-18'};
test('all sources replace product, marketplace, dates and use authenticated request',async()=>{
 for(const name of ['History Sales','Realtime Sales','History Inventory','Realtime Inventory','Price Tracker']){
 let called=false;const api={request:async(path,body,signal)=>{called=true;assert.equal(body.startDate,range.start);assert.equal(body.endDate,range.end);assert.equal(body.uniqueTimeZone,8);assert.equal(signal,'test');if(name==='Price Tracker'){assert.equal(body.asin,product.asin);assert.equal(body.countryCode,'US');assert.deepEqual(body.date,[range.start,range.end]);return{xAxis:[],dataList:[]}}assert.deepEqual(body.searchKeys,[product.asin]);assert.deepEqual(body.productValue.searchKeys,[product.asin]);assert.deepEqual(body.markets||body.market,['US']);return{xAxis:[]}}};api.requestMarketPerformance=api.request;await fetchSource(api,name,product,range,8,'test');assert.ok(called);
 }
});
test('series preserve zero and null, match axis, ignore compare data',()=>{assert.deepEqual(normalize('History Sales',{xAxis:['a','b','c'],orderedUnits:{periodData:[0,null],compareData:[99,99]}})[0].points,[{time:'a',value:0},{time:'b',value:null},{time:'c',value:null}]);assert.equal(normalize('History Inventory',{xAxis:['a'],woc:[26]})[0].points[0].value,26)});
test('seller series use shared irregular axis',()=>{const rows=normalize('Price Tracker',{xAxis:['00:00','01:02'],dataList:[{seller:'Amazon',sellerId:'a',priceChangeData:[20,21]}]});assert.deepEqual(rows[0].points,[{time:'00:00',value:20},{time:'01:02',value:21}])});
test('reject invalid ranges and malformed responses',()=>{assert.throws(()=>validateRange('2026-08-18','2026-08-05'));assert.throws(()=>validateRange('',''));assert.throws(()=>normalize('History Sales',{}));assert.throws(()=>buildRequest('missing',product,range,8))});

test('detail payload keeps dates consistent and rejects mismatched product data',async()=>{const {buildDetailRequest,fetchDetail}=await import('../data.js');const body=buildDetailRequest(product,range,8);assert.deepEqual(body.date,[body.startDate,body.endDate]);assert.equal(body.asin,body.asins);assert.equal(body.countryCode,'US');await assert.rejects(fetchDetail({request:async()=>({asin:'OTHERASIN1'})},product,range,8),/different ASIN/);const detail=await fetchDetail({request:async(path,payload)=>{assert.equal(path,'/asinDetail/getAsinDetail');assert.equal(payload.asin,product.asin);return{asin:product.asin,title:'Test product',salesPrice:0}}},product,range,8);assert.equal(detail.salesPrice,0)});
