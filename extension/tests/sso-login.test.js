import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Api} from '../api.js';
import {regions} from '../core.js';

const json=(body,status=200)=>({ok:status>=200&&status<300,status,json:async()=>body});
async function withFetch(handler,run){
 const original=globalThis.fetch,calls=[];
 globalThis.fetch=async(url,options={})=>{calls.push({url,...options});return handler(url,options,calls.length)};
 try{return await run(calls)}finally{globalThis.fetch=original}
}
const exchangeData={accessToken:'mock-access',refreshToken:'mock-refresh',expiresIn:3600,tokenType:'Bearer',isError:false};

test('web-session SSO uses the website cookie once, then exchanges the one-time code without cookies',async()=>{
 await withFetch((url)=>url.includes('/User/crossAuthCode')?json({code:200,data:'mock-code-123'}):json({code:200,data:exchangeData}),async calls=>{
  const result=await new Api().webSessionLogin('US');
  assert.equal(result.code,200);
  assert.equal(result.data.accessToken,'mock-access');
  assert.equal(calls.length,2);
  assert.equal(calls[0].url,'https://api.pacvue.com/user/api/User/crossAuthCode');
  assert.equal(calls[0].method,'GET');
  assert.equal(calls[0].credentials,'include');
  assert.equal(calls[0].headers.Authorization,undefined);
  const second=new URL(calls[1].url);
  assert.equal(second.origin+second.pathname,'https://api.pacvue.com/user/api/login/byCrossAuthCodev2');
  assert.equal(second.searchParams.get('authCode'),'mock-code-123');
  assert.equal(calls[1].credentials,'omit');
  assert.equal(calls[1].headers.productline,'commerce');
 });
});

test('missing website session is reported as web-session-missing and never calls the exchange',async()=>{
 for(const response of [json({},401),json({code:401,msg:'Unauthorized'})]){
  await withFetch(()=>response,async calls=>{
   await assert.rejects(new Api().webSessionLogin('US'),e=>e.code==='web-session-missing');
   assert.equal(calls.length,1);
  });
 }
});

test('web-session SSO uses each region website user service',async()=>{
 for(const [platform,root] of [['EU','https://api-eu.pacvue.com/user/api'],['CN','https://api.pacvue.cn/user/api']]){
  await withFetch(url=>url.includes('/User/crossAuthCode')?json({code:200,data:'c'}):json({code:200,data:exchangeData}),async calls=>{
   await new Api().webSessionLogin(platform);
   assert.ok(calls[0].url.startsWith(root+'/User/crossAuthCode'));
   assert.ok(calls[1].url.startsWith(root+'/login/byCrossAuthCodev2?'));
  });
 }
 await assert.rejects(new Api().webSessionLogin('XX'),/server region/);
});

test('invalid code, HTTP errors and isError exchange results fail visibly',async()=>{
 await withFetch(()=>json({code:200,data:''}),async calls=>{await assert.rejects(new Api().webSessionLogin('US'),/Unable to start Pacvue website sign-in/);assert.equal(calls.length,1)});
 await withFetch(()=>json({},500),async()=>{await assert.rejects(new Api().webSessionLogin('US'),/HTTP 500/)});
 await withFetch(url=>url.includes('/User/crossAuthCode')?json({code:200,data:'c'}):json({},401),async()=>{await assert.rejects(new Api().webSessionLogin('US'),/expired/)});
 await withFetch(url=>url.includes('/User/crossAuthCode')?json({code:200,data:'c'}):json({code:200,data:{isError:true,errorDescription:'Code already used'}}),async()=>{await assert.rejects(new Api().webSessionLogin('US'),/Code already used/)});
});

test('multi-account selection after SSO adds IsSSO; password flow body is unchanged',async()=>{
 await withFetch(()=>json({code:200,data:{}}),async calls=>{
  const api=new Api();
  await api.choose('US','t','42',{sso:true});
  await api.choose('US','t','42');
  assert.deepEqual(JSON.parse(calls[0].body),{token:'t',userId:'42',IsSSO:true});
  assert.deepEqual(JSON.parse(calls[1].body),{token:'t',userId:'42'});
  assert.ok(calls[0].url.endsWith('/Login/onceTokenLogin'));
 });
});

test('SSO hosts are already covered by manifest host permissions and sign-in pages are HTTPS',()=>{
 const manifest=JSON.parse(readFileSync(new URL('../manifest.json',import.meta.url),'utf8'));
 const allowed=manifest.host_permissions.map(p=>p.replace(/\*$/,''));
 for(const region of Object.values(regions)){
  assert.ok(allowed.some(p=>(region.account+'/').startsWith(p)),region.account);
  assert.equal(new URL(region.webLogin).protocol,'https:');
 }
 assert.deepEqual(manifest.permissions,['storage','tabs','sidePanel','identity']);
});

test('login panel exposes the SSO entry and waiting state',()=>{
 const html=readFileSync(new URL('../panel.html',import.meta.url),'utf8');
 for(const id of ['ssoSignIn','ssoWait','ssoContinue','ssoOpen','ssoBack'])assert.ok(html.includes(`id="${id}"`),id);
});

test('auto-continue only fires once a Pacvue tab has left sign-in and SSO redirect pages',async()=>{
 const {isWebSessionReadyUrl}=await import('../core.js');
 for(const url of ['https://product.pacvue.com/Home','https://groupm.pacvue.com/Commerce/Dashboard','https://producteurope.pacvue.com/','https://product.pacvue.cn/Home'])assert.equal(isWebSessionReadyUrl(url),true,url);
 for(const url of ['https://product.pacvue.com/login','https://product.pacvue.com/login/colgate','https://product.pacvue.com/loginoauth/colgate?code=x&state=y','https://product.pacvue.com/callback','https://product.pacvue.com/Home?authcode=abc&authType=SSO','https://colgate.okta.com/oauth2/v1/authorize','http://product.pacvue.com/Home','https://pacvue.com.evil.example/Home','not a url'])assert.equal(isWebSessionReadyUrl(url),false,url);
});
