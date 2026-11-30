import test from 'node:test';
import assert from 'node:assert/strict';
import {describeIncoming,redactString,createDebugBuffer ,isDevelopmentInstall} from '../agent-debug.js';
test('debug redacts known tokens, auth fields, Bearer strings and URL secrets',()=>{
 const secret='test-secret+token';
 const raw=JSON.stringify({type:'action',content:{authorization:'private',refreshToken:'other-secret',nested:{note:'Bearer '+secret,url:'https://example.test/?token='+encodeURIComponent(secret),extra:'prefix '+secret}}});
 const s=describeIncoming(raw,{secrets:[secret]}).payload;
 for(const v of [secret,encodeURIComponent(secret),'private','other-secret'])assert.ok(!s.includes(v));
 assert.match(s,/\[redacted\]/);
 assert.ok(!redactString('Bearer another-token').includes('another-token'));
});
test('ordinary streaming text omitted by default, card fields preserved',()=>{
 const raw=JSON.stringify({type:'text',content:'business data',report_data_id:'123'});
 const out=describeIncoming(raw);
 assert.ok(!out.payload.includes('business data'));assert.match(out.payload,/report_data_id/);
 assert.match(describeIncoming(raw,{includeText:true}).payload,/business data/);
 assert.equal(describeIncoming('invalid secret').type,'invalid JSON');
 assert.ok(!describeIncoming('invalid secret').payload.includes('secret'));
});
test('buffer caps entries and can be cleared',()=>{
 const b=createDebugBuffer({maxEntries:2,maxChars:1000});
 b.add('first','aaa','time');b.add('second','bbb','time');b.add('third','ccc','time');
 assert.equal(b.size,2);assert.equal(b.dropped,1);assert.ok(!b.text().includes('aaa'));
 b.clear();assert.equal(b.text(),'');assert.equal(b.dropped,0);
});

test('debug is enabled only for unpacked development installs',async()=>{
 for(const installType of ['normal','admin','sideload','other',undefined]){
  assert.equal(await isDevelopmentInstall({getSelf:async()=>({installType})}),false);
 }
 assert.equal(await isDevelopmentInstall({getSelf:async()=>({installType:'development'})}),true);
 assert.equal(await isDevelopmentInstall({getSelf:async()=>{throw Error('unavailable')}}),false);
 assert.equal(await isDevelopmentInstall({}),false);
});
