import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Api} from '../api.js';

// Shared chrome.storage.local for several side panels (one Api instance per browser window).
function installStorage(initial){
 const store={...initial};
 globalThis.chrome={storage:{local:{
  get:async key=>({[key]:structuredClone(store[key])}),
  set:async obj=>{Object.assign(store,structuredClone(obj))},
  remove:async key=>{delete store[key]}
 }}};
 return store;
}
// Mock refresh service: refresh tokens are single-use, like the real service.
function installRefreshServer({delay=0}={}){
 const used=new Set(),calls=[];let n=0;
 globalThis.fetch=async url=>{
  const rt=new URL(url).searchParams.get('refreshToken');calls.push(rt);
  if(delay)await new Promise(r=>setTimeout(r,delay));
  if(used.has(rt)||!rt.startsWith('rt'))return {ok:true,json:async()=>({code:200,data:null})};
  used.add(rt);n++;
  return {ok:true,json:async()=>({code:200,data:{accessToken:'at'+n,refreshToken:'rt-new'+n,expiresIn:36000,tokenType:'Bearer'}})};
 };
 return calls;
}
const user={userId:7,clientId:9};
const expired=(rt='rt1')=>({platform:'US',accessToken:'old',refreshToken:rt,tokenType:'Bearer',expiresAt:Date.now()-1000,analyticsUser:user,userName:'u'});
async function panel(store){const api=new Api();api.refreshRecheckMs=30;await api.init();return api}

test('a second panel adopts the session refreshed by the first panel instead of reusing the stale refresh token',async()=>{
 const store=installStorage({session:expired()}),calls=installRefreshServer();
 const a=await panel(store),b=await panel(store);
 await a.ready();
 assert.equal(store.session.accessToken,'at1');
 await b.ready();
 assert.deepEqual(calls,['rt1']);
 assert.equal(b.session.accessToken,'at1');
 assert.equal(b.session.analyticsUser.userId,7);
 assert.equal(store.session.refreshToken,'rt-new1');
});

test('simultaneous refresh in two panels keeps the user signed in',async()=>{
 const store=installStorage({session:expired()});installRefreshServer({delay:10});
 const a=await panel(store),b=await panel(store);
 await Promise.all([a.ready(),b.ready()]);
 assert.ok(store.session,'stored session must survive');
 assert.equal(a.session.accessToken,store.session.accessToken);
 assert.equal(b.session.accessToken,store.session.accessToken);
});

test('a genuinely expired refresh token still signs out',async()=>{
 const store=installStorage({session:expired('bad')});installRefreshServer();
 const a=await panel(store);
 await assert.rejects(a.ready(),/Session expired/);
 assert.equal(store.session,undefined);
 assert.equal(a.session,null);
});

test('sign-out in another window is followed without calling refresh',async()=>{
 const store=installStorage({session:expired()}),calls=installRefreshServer();
 const a=await panel(store);delete store.session;
 await assert.rejects(a.ready(),/Session expired/);
 assert.deepEqual(calls,[]);
});

test('a different account stored by another window is neither adopted nor cleared',async()=>{
 const store=installStorage({session:expired()}),calls=installRefreshServer();
 const a=await panel(store);
 store.session={...expired('rt-other'),expiresAt:Date.now()+3600000,analyticsUser:{userId:8,clientId:9}};
 await assert.rejects(a.ready(),/Account changed/);
 assert.equal(a.session,null);
 assert.equal(store.session.refreshToken,'rt-other');
 assert.deepEqual(calls,[]);
});

test('refresh still works for a single panel and keeps identity metadata',async()=>{
 const store=installStorage({session:expired()});installRefreshServer();
 const a=await panel(store),epoch=a.epoch;
 await a.ready();
 assert.equal(a.session.accessToken,'at1');
 assert.equal(a.session.userName,'u');
 assert.ok(a.epoch>epoch);
 assert.equal(store.session.refreshToken,'rt-new1');
});
