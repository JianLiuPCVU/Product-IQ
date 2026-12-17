import {regions} from './core.js';
// Retain only marketplace-to-ID mapping, not vendor names/codes.
export function marketVendorGroups(rows){
 if(!Array.isArray(rows))throw Error('Marketplace scope response is invalid.');
 const map=new Map();
 for(const row of rows){
  if(typeof row?.name!=='string'||!row.name.trim()||!Array.isArray(row.marketAccountList))throw Error('Marketplace scope response is invalid.');
  const market=row.name.trim().toUpperCase(),ids=map.get(market)||new Set();
  for(const account of row.marketAccountList){
   const raw=account?.vendorGroupId;
   if(!((typeof raw==='string'&&/^[0-9]+$/.test(raw)&&!/^0+$/.test(raw))||(Number.isSafeInteger(raw)&&raw>0)))throw Error('Marketplace vendor group is invalid.');
   ids.add(String(raw));
  }
  map.set(market,ids);
 }
 return new Map([...map].map(([market,ids])=>[market,[...ids]]));
}
export class Api {
 constructor(){this.session=null;this.refreshing=null;this.epoch=0;this.marketScope=null;this.refreshRecheckMs=1500}
 async init(){this.session=(await chrome.storage.local.get('session')).session||null}
 async clear(){this.epoch++;this.marketScope=null;this.session=null;await chrome.storage.local.remove('session')}
 async raw(platform,path,{body,user=true,auth=false,signal,service='amazon',method}={}){const root=regions[platform];if(!root)throw Error('Please select a server region.');const headers={'Content-Type':auth?'application/json':'application/json;charset=UTF-8'};if(auth)headers.Authorization=`${this.session.tokenType||'Bearer'} ${this.session.accessToken}`;else headers.productline='commerce';let response;try{response=await fetch((user?root.user:this.serviceRoot(platform,service))+path,{method:method??(body?'POST':'GET'),headers,body:body?JSON.stringify(body):undefined,signal:signal?AbortSignal.any([signal,AbortSignal.timeout(60000)]):AbortSignal.timeout(30000),credentials:'omit'})}catch(e){if(e.name==='AbortError')throw e;throw Error(e.name==='TimeoutError'?'Request timed out. Please retry.':'Unable to connect. Check your network and server region.')}
 if(!response.ok)throw Error(`Request failed (HTTP ${response.status}).`);return response.json()}
 async login(platform,username,password){return this.raw(platform,'/Login/v2',{body:{username,password}})}
 async choose(platform,token,userId,{sso=false}={}){return this.raw(platform,'/Login/onceTokenLogin',{body:sso?{token,userId,IsSSO:true}:{token,userId}})}
 // Web-session SSO handoff. The user signs in on the Pacvue website (password, Pacvue Okta or client SSO such as
 // /login/colgate). The browser's Pacvue web session (cookie) is used once to get a one-time cross auth code, which
 // is exchanged for an extension token in legacy token mode. The code and tokens are never logged.
 async webSessionLogin(platform){
  const root=regions[platform];if(!root?.account)throw Error('Please select a server region.');
  const call=async(url,options)=>{let response;try{response=await fetch(url,{...options,signal:AbortSignal.timeout(30000)})}catch(e){throw Error(e?.name==='TimeoutError'?'Request timed out. Please retry.':'Unable to connect. Check your network and server region.')}return response};
  const missing=()=>Object.assign(Error('No Pacvue website session found. Sign in on the Pacvue website first.'),{code:'web-session-missing'});
  const first=await call(root.account+'/User/crossAuthCode',{method:'GET',credentials:'include',headers:{productline:'commerce'}});
  if(first.status===401||first.status===403)throw missing();
  if(!first.ok)throw Error(`Request failed (HTTP ${first.status}).`);
  const r=await first.json().catch(()=>null);
  if(r?.code===401)throw missing();
  if(r?.code!==200||typeof r.data!=='string'||!r.data.trim())throw Error(r?.msg||'Unable to start Pacvue website sign-in. Please retry.');
  const second=await call(root.account+'/login/byCrossAuthCodev2?'+new URLSearchParams({authCode:r.data}),{method:'GET',credentials:'omit',headers:{productline:'commerce'}});
  if(!second.ok)throw Error(second.status===401?'Pacvue website sign-in expired. Please retry.':`Request failed (HTTP ${second.status}).`);
  const result=await second.json().catch(()=>null);
  if(!result||typeof result!=='object')throw Error('Pacvue website sign-in returned an unrecognized response.');
  if(result.code===200&&result.data?.isError)throw Error(result.data.errorDescription||result.data.error||'Pacvue website sign-in failed. Please retry.');
  return result;
 }
 async save(platform,data,metadata=null){if(!data?.accessToken)throw Error(data?.msg||'Login did not return an access token.');this.epoch++;this.marketScope=null;this.session={platform,accessToken:data.accessToken,tokenType:data.tokenType||'Bearer',refreshToken:data.refreshToken,expiresAt:Date.now()+Number(data.expiresIn||0)*1000-300000,...(metadata?{analyticsUser:metadata.analyticsUser,userName:metadata.userName}:{})};await chrome.storage.local.set({session:this.session})}
 // Refresh tokens are single-use: a successful refresh returns a new refresh token and invalidates the old one.
 // Every browser window has its own side panel (own Api instance) sharing one stored session, so a panel must not
 // refresh with a stale token or sign everyone out after another panel already refreshed. Before refreshing, adopt
 // a newer stored session of the same account; after a failed refresh, re-check storage before signing out.
 sameAccount(a,b){if(!a||!b||a.platform!==b.platform)return false;const x=a.analyticsUser,y=b.analyticsUser;if(x?.userId==null||y?.userId==null)return true;return String(x.userId)===String(y.userId)&&String(x.clientId)===String(y.clientId)}
 async storedSession(){try{if(typeof chrome==='undefined'||!chrome.storage?.local)return undefined;return (await chrome.storage.local.get('session')).session||null}catch{return undefined}}
 adopt(stored){this.epoch++;this.marketScope=null;this.session=stored}
 dropForOtherAccount(){this.epoch++;this.marketScope=null;this.session=null;return Error('Account changed in another window. Please sign in again.')}
 async ready(){if(!this.session)throw Error('Please sign in.');if(Date.now()<this.session.expiresAt)return;if(!this.refreshing){const session=this.session,epoch=this.epoch;this.refreshing=(async()=>{
  const guard=()=>{if(epoch!==this.epoch)throw Error('Account changed. Please retry.')};
  let base=session;const before=await this.storedSession();guard();
  if(before===null){await this.clear();throw Error('Session expired. Please sign in again.')}
  if(before&&before.refreshToken!==session.refreshToken){if(!this.sameAccount(before,session))throw this.dropForOtherAccount();if(Date.now()<before.expiresAt){this.adopt(before);return}base=before}
  const r=await this.raw(base.platform,'/Login/refreshToken?'+new URLSearchParams({refreshToken:base.refreshToken}));guard();
  if(!r.data?.accessToken){
   for(const wait of [0,this.refreshRecheckMs]){if(wait)await new Promise(res=>setTimeout(res,wait));const after=await this.storedSession();guard();
    if(after===undefined)break;if(after===null)break;
    if(after.refreshToken!==base.refreshToken){if(!this.sameAccount(after,base))throw this.dropForOtherAccount();if(Date.now()<after.expiresAt){this.adopt(after);return}}}
   await this.clear();throw Error('Session expired. Please sign in again.')}
  await this.save(base.platform,r.data,base)})().finally(()=>{this.refreshing=null})}return this.refreshing}
 serviceRoot(platform,service){const base=regions[platform]?.data;if(!base)throw Error('Invalid server region.');const routes={amazon:'/commerce-admin-newui',walmart:'/commerce-walmart-ventures-api',target:'/commerce-target'};if(!routes[service])throw Error('Unknown retailer service.');return new URL(routes[service],base).href}
 async request(path,body,signal,user=false){return this.requestService('amazon',path,body,signal,user)}
 async requestService(service,path,body,signal,user=false,expectedEpoch=null,method){await this.ready();if(signal?.aborted)throw new DOMException('Aborted','AbortError');if(expectedEpoch!==null&&expectedEpoch!==this.epoch)throw Error('Account changed. Please retry.');const epoch=this.epoch,session=this.session;const r=await this.raw(session.platform,path,{body,signal,user,auth:true,service,method});if(epoch!==this.epoch)throw Error('Account changed. Please retry.');if(r.code!==200)throw Error(r.msg||'The server could not complete this request.');return r.data}
 // Shared lookup within the active account epoch; do not tie its lifetime
 // to any one product's abort signal. A failed lookup is never cached.
 async requestMarketPerformance(path,body,signal){
  await this.ready();
  const epoch=this.epoch;
  const guard=()=>{if(signal?.aborted)throw new DOMException('Aborted','AbortError');if(epoch!==this.epoch||!this.session)throw Error('Account changed. Please retry.')};
  guard();
  const markets=body.markets??body.market;
  if(!Array.isArray(markets)||markets.length!==1||typeof markets[0]!=='string'||!markets[0].trim())throw Error('Performance query requires one marketplace.');
  const market=markets[0].trim().toUpperCase();
  let scope=this.marketScope;
  if(!scope||scope.epoch!==epoch){
   scope={epoch,promise:null};
   this.marketScope=scope;
   scope.promise=this.requestService('amazon','/accountManage/market/search',undefined,undefined,false,epoch,'POST').then(marketVendorGroups).catch(error=>{
    if(this.marketScope===scope)this.marketScope=null;
    throw error;
   });
  }
  let mapping;
  try{mapping=await scope.promise}catch(error){guard();const status=/^Request failed \(HTTP (\d{3})\)\.$/.exec(error?.message||'')?.[1];throw Error('Unable to resolve marketplace scope'+(status?' (HTTP '+status+')':'')+'. Please retry.')}
  guard();
  const ids=mapping.get(market);
  if(!ids?.length)throw Error('No vendor groups available for this marketplace.');
  return this.requestService('amazon',path,{...body,vendorGroupIds:[...ids]},signal,false,epoch);
 }
 async sso(platform,code){const redirect=chrome.identity.getRedirectURL('okta'),random=()=>{const a=crypto.getRandomValues(new Uint8Array(32));return btoa(String.fromCharCode(...a)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=/g,'')},verifier=random(),state=random(),digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)),challenge=btoa(String.fromCharCode(...new Uint8Array(digest))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=/g,'');const client='0oaj7atg8fTGeRGiW697';const url='https://withassembly.okta.com/oauth2/v1/authorize?'+new URLSearchParams({client_id:client,response_type:'code',scope:'openid offline_access profile email',redirect_uri:redirect,state,code_challenge_method:'S256',code_challenge:challenge});const result=await chrome.identity.launchWebAuthFlow({url,interactive:true});const params=new URL(result).searchParams;if(params.get('state')!==state)throw Error('SSO state verification failed.');if(!params.get('code'))throw Error(params.get('error_description')||'SSO authorization failed.');const token=await this.raw(platform,'/front/oauth2/v1/token',{user:false,body:{code:params.get('code'),redirect_uri:redirect,code_verifier:verifier,client_id:client,grant_type:'authorization_code'}});if(token.code!==200||!token.data?.access_token)throw Error(token.msg||'SSO token exchange failed.');return this.raw(platform,'/Login/oktaTokenLogin',{body:{code,oktaToken:token.data.access_token}})}
}
