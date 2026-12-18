import test from 'node:test';
import assert from 'node:assert/strict';
import {sessionIdFromText,chatPayload,productPrompt,agentSocketUrl,parseAgentEvent} from '../agent-protocol.js';
test('large session ID retains raw integer digits',()=>{
 const id=sessionIdFromText(' 24104841239461888\n');
 assert.ok(chatPayload(id,'hello').startsWith('{"SessionId":24104841239461888,'));
 assert.equal(JSON.parse(chatPayload(id,'a"b\n')).Messages[0].Content,'a"b\n');
 assert.throws(()=>sessionIdFromText('123,"x":1'));
});
test('context is optional and identifies market and product',()=>{
 assert.equal(productPrompt('hello',null),'hello');
 const p=productPrompt('question',{retailer:'amazon',countryCode:'US',id:'B0FZX226SL'},{start:'2026-11-23',end:'2026-11-29'});
 assert.match(p,/ASIN: B0FZX226SL/);assert.match(p,/Market: US/);assert.match(p,/2026-11-29/);
});
test('websocket auth and timezone are encoded',()=>{
 const u=new URL(agentSocketUrl('x+y/z','Asia/Tokyo','US'));
 assert.equal(u.searchParams.get('token'),'Bearer x+y/z');assert.equal(u.searchParams.get('timeZone'),'Asia/Tokyo');
});
test('incoming events and session isolation',()=>{
 const id='24104841239461888';const parse=x=>parseAgentEvent(JSON.stringify({sessionId:id,...x}),id);
 assert.deepEqual(parse({type:'text',content:'frag'}),{kind:'text',content:'frag'});
 assert.equal(parse({type:'end',turn_status:'completed'}).completed,true);
 assert.equal(parse({type:'action',content:{type:'campaign_budget'}}).kind,'unsupported');
 assert.equal(parse({type:'text',content:'x',report_data_id:'1'}).kind,'unsupported');
 assert.throws(()=>parse({sessionId:'other',type:'text',content:'x'}));
});

test('reports and plans have distinct events; await_input is not completed',()=>{const id='24104841239461888',reportId='a'.repeat(32),parse=x=>parseAgentEvent(JSON.stringify({sessionId:id,...x}),id);assert.deepEqual(parse({type:'text',content:'',report_data_id:reportId}),{kind:'report',id:reportId,content:''});assert.deepEqual(parse({type:'text',content:'plan',report_plan:true}),{kind:'report_plan',content:'plan'});assert.equal(parse({type:'end',turn_status:'await_input'}).status,'await_input');});

test('observed brand context progress envelope is ignored without consuming its payload',()=>{
 const id='24289411059220480',parse=x=>parseAgentEvent(JSON.stringify({sessionId:id,...x}),id);
 const metadata={type:'text',content:'',custom:{name:'enterprise.step.brand_context',value:{example:'not rendered'}}};
 assert.deepEqual(parse(metadata),{kind:'ignore'});
 assert.deepEqual(parse({type:'text',content:'BRIEF: Check inventory.'}),{kind:'text',content:'BRIEF: Check inventory.'});
 assert.equal(parse({type:'end',turn_status:'completed'}).completed,true);
 assert.throws(()=>parse({...metadata,sessionId:'other'}));
 for(const frame of [
  {...metadata,custom:{name:'enterprise.step.unknown',value:{}}},
  {...metadata,content:'Unexpected content'},
  {...metadata,type:'action'},
  {...metadata,type:'CUSTOM'},
  {...metadata,generated_sql:'select 1'},
  {...metadata,report_data_id:'a'.repeat(32)},
  {...metadata,report_plan:true},
  {...metadata,ask_user_question:{}},
  {...metadata,followup_suggestions:[]}
 ])assert.equal(parse(frame).kind,'unsupported');
});
