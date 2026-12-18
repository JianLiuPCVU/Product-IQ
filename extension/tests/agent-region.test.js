import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {AGENT_BASE,AGENT_REGIONS,agentRegion,agentBase,agentSocketUrl,agentHeaders} from '../agent-protocol.js';
import {historyOwner} from '../agent-history.js';

test('US Agent endpoints are unchanged',()=>{
 assert.equal(AGENT_BASE,'https://api.pacvue.com/chatgpt-plugin/');
 assert.equal(agentBase('US'),AGENT_BASE);
 const u=new URL(agentSocketUrl('tok','Asia/Tokyo','US'));
 assert.equal(u.origin+u.pathname,'wss://api.pacvue.com/chatgpt-plugin/api/agent/paclawInsight');
 assert.equal(u.searchParams.get('region'),'us');
 assert.equal(agentHeaders('tok','UTC','c','US').Region,'us');
});

test('EU Agent uses the EU host, region=eu and Region header eu with the same protocol',()=>{
 assert.equal(agentBase('EU'),'https://api-eu.pacvue.com/chatgpt-plugin/');
 const u=new URL(agentSocketUrl('a+b/c','Europe/Paris','EU'));
 assert.equal(u.origin+u.pathname,'wss://api-eu.pacvue.com/chatgpt-plugin/api/agent/paclawInsight');
 assert.equal(u.searchParams.get('token'),'Bearer a+b/c');
 assert.equal(u.searchParams.get('productLine'),'commerce');
 assert.equal(u.searchParams.get('region'),'eu');
 assert.equal(u.searchParams.get('timeZone'),'Europe/Paris');
 const h=agentHeaders('tok','Europe/Paris','client','EU');
 assert.deepEqual(h,{...agentHeaders('tok','Europe/Paris','client','US'),Region:'eu'});
});

test('CN and unknown regions are not enabled and fail closed',()=>{
 for(const p of ['CN','XX',undefined,null,'__proto__','constructor']){
  assert.equal(agentRegion(p),null,String(p));
  assert.throws(()=>agentBase(p),/not available/);
  assert.throws(()=>agentSocketUrl('t','UTC',p),/not available/);
  assert.throws(()=>agentHeaders('t','UTC','c',p),/not available/);
 }
 assert.deepEqual(Object.keys(AGENT_REGIONS),['US','EU']);
});

test('local Agent history is allowed for EU and stays separated from US for the same ids',()=>{
 const user={userId:7,clientId:9};
 const us=historyOwner({platform:'US',analyticsUser:user}),eu=historyOwner({platform:'EU',analyticsUser:user});
 assert.ok(us&&eu);
 assert.notEqual(us,eu);
 assert.equal(historyOwner({platform:'CN',analyticsUser:user}),null);
 assert.equal(historyOwner({platform:'EU',analyticsUser:{userId:7}}),null);
});

test('Agent and AI Insights call sites pass the session region instead of hard-coding US',()=>{
 const agent=readFileSync(new URL('../agent.js',import.meta.url),'utf8');
 const insights=readFileSync(new URL('../ai-insights.js',import.meta.url),'utf8');
 for(const src of [agent,insights]){
  assert.ok(!src.includes('AGENT_BASE'),'no fixed US base');
  assert.ok(!/platform\s*[!=]==\s*'US'/.test(src),'no US-only check');
  assert.ok(!/agentSocketUrl\(token,(zone|tz)\)/.test(src),'socket URL gets the region');
 }
 assert.match(agent,/const eligible=\(\)=>!!agentRegion\(api\.session\?\.platform\);/);
 assert.match(agent,/agentHeaders\(token,zone,clientId,platform\)/);
 assert.match(insights,/agentHeaders\(token,tz,client,platform\)/);
});

test('EU Agent host is already covered by manifest host permissions',()=>{
 const manifest=JSON.parse(readFileSync(new URL('../manifest.json',import.meta.url),'utf8'));
 assert.ok(manifest.host_permissions.includes('https://api-eu.pacvue.com/*'));
});
