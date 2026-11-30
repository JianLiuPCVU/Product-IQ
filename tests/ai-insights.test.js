import test from 'node:test';
import assert from 'node:assert/strict';
import {quickPrompt,splitInsight,insightKey,extractQuickFollowups} from '../ai-insights.js';
const s={product:{retailer:'amazon',countryCode:'US',id:'B01ABC'},range:{start:'2026-11-22',end:'2026-11-28'},mode:'History',compare:'None',comparison:null,metrics:[{metric:'Ordered Revenue',value:'$12',comparison:null}],unavailableSources:[]};
test('snapshot-only prompt specifies no tools and missing comparisons',()=>{const p=quickPrompt(s);assert.match(p,/Do not call tools/);assert.match(p,/Missing metrics are unavailable/);assert.match(p,/"value":"\$12"/);assert.match(p,/B01ABC/)});
test('brief extraction and fallback',()=>{assert.equal(splitInsight('BRIEF:\nSales increased.\nDETAILS:\n- Check traffic.'),'Sales increased.');assert.equal(splitInsight('**BRIEF:** A short note.\n**DETAILS:** Extra text'),'A short note.');assert.equal(splitInsight('Plain text.\n\nMore details.'),'Plain text.')});
test('cache is separated by account and context',()=>{assert.notEqual(insightKey('a',s),insightKey('b',s));assert.notEqual(insightKey('a',s),insightKey('a',{...s,compare:'YoY'}))});

test('native suggestions preferred, textual fallback removed from answer',()=>{
 const t='BRIEF:\nSales are stable.\nDETAILS:\n- Review costs.\nFOLLOWUPS:\n- What are the cost drivers?\n- How did sales change?';
 assert.deepEqual(extractQuickFollowups(t,[]).suggestions.map(x=>x.question),['What are the cost drivers?','How did sales change?']);
 assert.ok(!extractQuickFollowups(t,[]).answer.includes('FOLLOWUPS'));
 assert.equal(extractQuickFollowups(t,[{question:'Native?',answerMessage:'Native answer'}]).suggestions[0].answerMessage,'Native answer');
});
