import test from 'node:test';
import assert from 'node:assert/strict';
import {historyOwner,historyKey,activeKey,readHistory,newRecord,restoreRecord} from '../agent-history.js';
const owner=(userId,clientId)=>historyOwner({platform:'US',analyticsUser:{userId,clientId}});
test('history requires a complete server account identity',()=>{
 assert.equal(owner(1,undefined),null);assert.equal(owner(undefined,2),null);
 assert.equal(owner(1,2),owner('1','2'));assert.notEqual(owner(1,2),owner(1,3));
});
test('local history filters other users and accounts and restores the selected ID exactly',()=>{
 const a=owner(1,2),b=owner(1,3),c=owner(2,2);
 const one=newRecord('24104841239461888','First question',10),two=newRecord('24104841239461889','Second question',20);
 const all={[historyKey(a,one.id)]:one,[historyKey(a,two.id)]:two,[historyKey(b,two.id)]:two,[historyKey(c,two.id)]:two,[activeKey(a)]:one.id,session:{accessToken:'never read as chat'}};
 assert.deepEqual(readHistory(all,a).records.map(r=>r.id),[two.id,one.id]);
 assert.equal(readHistory(all,a).active.id,one.id);
 assert.equal(readHistory(all,b).records.length,1);
 assert.equal(readHistory(all,null).records.length,0);
});
test('interrupted turn is not restored as completed',()=>{
 const r=newRecord('24104841239461888','Question');
 r.turns.push({question:'Question',context:'',answer:'',status:'pending'});
 assert.equal(restoreRecord(r).turns[0].status,'interrupted');
 assert.equal(r.turns[0].status,'pending');
});
