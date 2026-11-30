import test from 'node:test';
import assert from 'node:assert/strict';
import {quickPrompt,splitInsight,insightKey,extractQuickFollowups,streamingBrief,quickStepLabel,stockTrend,quickFailureCode} from '../ai-insights.js';
const s={product:{retailer:'amazon',countryCode:'US',id:'B01ABC'},range:{start:'2026-11-22',end:'2026-11-28'},mode:'History',compare:'None',comparison:null,metrics:[{metric:'Ordered Revenue',value:'$12',comparison:null}],unavailableSources:[]};
test('snapshot-only prompt specifies no tools and missing comparisons',()=>{const p=quickPrompt(s);assert.match(p,/Do not call tools/);assert.match(p,/Missing metrics are unavailable/);assert.match(p,/Ordered Revenue: \$12/);assert.match(p,/B01ABC/)});
test('brief extraction and fallback',()=>{assert.equal(splitInsight('BRIEF:\nSales increased.\nDETAILS:\n- Check traffic.'),'Sales increased.');assert.equal(splitInsight('**BRIEF:** A short note.\n**DETAILS:** Extra text'),'A short note.');assert.equal(splitInsight('Plain text.\n\nMore details.'),'Plain text.')});
test('cache is separated by account and context',()=>{assert.notEqual(insightKey('a',s),insightKey('b',s));assert.notEqual(insightKey('a',s),insightKey('a',{...s,compare:'YoY'}))});

test('native suggestions preferred, textual fallback removed from answer',()=>{
 const t='BRIEF:\nSales are stable.\nDETAILS:\n- Review costs.\nFOLLOWUPS:\n- What are the cost drivers?\n- How did sales change?';
 assert.deepEqual(extractQuickFollowups(t,[]).suggestions.map(x=>x.question),['What are the cost drivers?','How did sales change?']);
 assert.ok(!extractQuickFollowups(t,[]).answer.includes('FOLLOWUPS'));
 assert.equal(extractQuickFollowups(t,[{question:'Native?',answerMessage:'Native answer'}]).suggestions[0].answerMessage,'Native answer');
});

test('stream only brief, suppress partial section headings',()=>{
 assert.deepEqual(streamingBrief('BRI'),{text:'',complete:false});
 assert.deepEqual(streamingBrief('BRIEF:\nSales are'),{text:'Sales are',complete:false});
 assert.deepEqual(streamingBrief('BRIEF:\nSales are stable.\nDET'),{text:'Sales are stable.',complete:false});
 assert.deepEqual(streamingBrief('BRIEF:\nSales are stable.\nDETAILS:\n- Review costs.'),{text:'Sales are stable.',complete:true});
 assert.deepEqual(streamingBrief('**BRIEF:** Sales are stable.\n**DETAILS:** Check costs.'),{text:'Sales are stable.',complete:true});
 assert.equal(quickStepLabel({content:{step:'Thinking',content:'internal detail'}}),'Thinking');
});

test('triage prompt prioritizes action and uncertainty',()=>{
 const prompt=quickPrompt(s);
 assert.match(prompt,/business verdict and a specific next action/);
 assert.match(prompt,/Do not recap the metrics/);
 assert.match(prompt,/invent a problem/);
});
test('stock trend uses chronological valid observations, not summed inventory',()=>{
 const row={key:'highlyAvailableInventory',points:[{time:'2026-11-28',value:20000},{time:'2026-11-22',value:28000},{time:'2026-11-21',value:null}]};
 assert.deepEqual(stockTrend(row),{first:{time:'2026-11-22',value:28000},last:{time:'2026-11-28',value:20000},changePct:-28.6,observations:2});
 assert.equal(stockTrend({...row,key:'orderedUnits'}),null);
 assert.equal(stockTrend({...row,points:[row.points[0]]}),null);
 assert.equal(stockTrend({...row,points:[{time:'2026-11-22',value:0},row.points[0]]}).changePct,null);
});

test('retailer context matches successful manual prompt format',()=>{
 for(const [retailer,id,label] of [['amazon','B01ABC','ASIN'],['walmart','14584700257','Walmart Product ID'],['target','12345678','TCIN']]){
  const prompt=quickPrompt({...s,product:{retailer,id,countryCode:'US'}});
  assert.ok(prompt.includes(label+': '+id));
  assert.match(prompt,/Period: 2026-11-22 to 2026-11-28/);
  assert.ok(!prompt.includes('"productId"'));
  if(retailer!=='amazon')assert.ok(!prompt.includes('ASIN'));
 }
});
test('server rejection is not a valid summary',()=>{
 assert.equal(quickFailureCode('⚠️ **Request Not Supported**: This request cannot be processed at this time.',undefined),'request_not_supported');
 assert.equal(quickFailureCode('A question','await_input'),'await_input');
});
