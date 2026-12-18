// Local-only Agent history. Require both server account identifiers; never use
// a display name, access token, or shared fallback bucket for persisted chats.
import {agentRegion} from './agent-protocol.js';
export function historyOwner(session){
 const u=session?.analyticsUser;
 const valid=v=>(typeof v==='string'&&v.trim()!=='')||(typeof v==='number'&&Number.isSafeInteger(v));
 if(!agentRegion(session?.platform)||!valid(u?.userId)||!valid(u?.clientId))return null;
 return encodeURIComponent(JSON.stringify([session.platform,String(u.userId),String(u.clientId)]));
}
const prefix=owner=>'agent.history.v1.'+owner+'.';
export const historyKey=(owner,id)=>prefix(owner)+'chat.'+id;
export const activeKey=owner=>prefix(owner)+'active';
export function isRecord(r){
 return !!r&&typeof r.id==='string'&&/^[1-9][0-9]*$/.test(r.id)&&typeof r.title==='string'&&Array.isArray(r.turns)&&r.turns.every(t=>t&&typeof t.question==='string'&&typeof t.context==='string'&&typeof t.answer==='string'&&typeof t.status==='string');
}
export function readHistory(all,owner){
 if(!owner)return {records:[],active:null};
 const start=prefix(owner)+'chat.';
 const records=Object.entries(all).filter(([k,v])=>k.startsWith(start)&&isRecord(v)&&k===historyKey(owner,v.id)).map(([,v])=>v).sort((a,b)=>Number(b.updatedAt||0)-Number(a.updatedAt||0));
 const id=all[activeKey(owner)];
 return {records,active:records.find(r=>r.id===id)||null};
}
export function newRecord(id,question,now=Date.now()){
 return {id,title:question.trim().replace(/\s+/g,' ').slice(0,90),createdAt:now,updatedAt:now,invalid:false,turns:[]};
}
export function restoreRecord(record){
 // An interrupted response is not automatically resent or assumed completed.
 return {...record,turns:record.turns.map(t=>t.status==='pending'?{...t,status:'interrupted',note:'The panel closed before this reply was saved. The server may still have processed it.'}:{...t})};
}
