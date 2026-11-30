import {identifyProduct,productKey} from './core.js';
import {AGENT_BASE,sessionIdFromText,chatPayload,productPrompt,agentSocketUrl,agentHeaders,parseAgentEvent} from './agent-protocol.js';

const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
const button=(label,cls)=>{const b=el('button',label,cls);b.type='button';return b};
// Deliberately render an allowlisted Markdown subset using DOM text nodes only.
// No HTML, external resources, executable links, or business action cards.
function inline(parent,text){
 const re=/(\*\*[^*\n]+\*\*|`[^`\n]+`)/g;let at=0;
 for(const m of text.matchAll(re)){parent.append(document.createTextNode(text.slice(at,m.index)));parent.append(el(m[0].startsWith('**')?'strong':'code',m[0].slice(m[0].startsWith('**')?2:1,m[0].startsWith('**')?-2:-1)));at=m.index+m[0].length}
 parent.append(document.createTextNode(text.slice(at)));
}
function markdown(target,raw){
 const root=document.createDocumentFragment(),lines=raw.split(/\r?\n/);let i=0;
 const cells=s=>s.trim().replace(/^\|/,'').replace(/\|$/,'').split('|').map(x=>x.trim());
 while(i<lines.length){
  const line=lines[i];if(!line.trim()){i++;continue}
  if(/^\s*```/.test(line)){let code=[];i++;while(i<lines.length&&!/^\s*```/.test(lines[i]))code.push(lines[i++]);if(i<lines.length)i++;root.append(el('pre',code.join('\n')));continue}
  if(line.includes('|')&&i+1<lines.length&&/^\s*\|?\s*:?-{3,}/.test(lines[i+1])&&cells(lines[i+1]).every(x=>/^:?-{3,}:?$/.test(x))){
   const wrap=el('div',null,'agent-table-wrap'),table=el('table'),head=el('thead'),body=el('tbody'),row=el('tr');
   const cols=cells(line);for(const v of cols){const c=el('th');inline(c,v);row.append(c)}head.append(row);i+=2;
   while(i<lines.length&&lines[i].includes('|')&&lines[i].trim()){const r=el('tr');for(const v of cells(lines[i++])){const c=el('td');inline(c,v);r.append(c)}body.append(r)}table.append(head,body);wrap.append(table);root.append(wrap);continue
  }
  const heading=line.match(/^(#{1,6})\s+(.+)$/);if(heading){const h=el('h'+Math.min(6,heading[1].length+2));inline(h,heading[2]);root.append(h);i++;continue}
  const item=line.match(/^\s*([-*]|\d+\.)\s+(.+)$/);
  if(item){const ordered=/\d/.test(item[1]),list=el(ordered?'ol':'ul');while(i<lines.length){const m=lines[i].match(/^\s*([-*]|\d+\.)\s+(.+)$/);if(!m||/\d/.test(m[1])!==ordered)break;const li=el('li');inline(li,m[2]);list.append(li);i++}root.append(list);continue}
  const p=el('p');inline(p,line);root.append(p);i++;
 }
 target.replaceChildren(root);
}
export function installAgent({api,getContext}){
 const workspace=document.getElementById('workspace'),insights=el('div'),nav=el('nav',null,'agent-nav');
 const insightTab=button('Product Insights'),agentTab=button('Pacvue Agent');
 nav.setAttribute('aria-label','Product IQ modules');nav.append(insightTab,agentTab);
 insights.append(...Array.from(workspace.children));const view=el('section',null,'agent-view');view.hidden=true;workspace.append(nav,insights,view);
 const bar=el('div',null,'agent-bar'),state=el('span','Ready','agent-state'),newChat=button('New chat','agent-secondary');
 const disconnect=button('Disconnect (test)','agent-secondary');
 bar.append(state,disconnect,newChat);
 const ctx=el('label',null,'agent-context'),attach=el('input'),ctxText=el('span','Checking current product…');attach.type='checkbox';attach.checked=true;ctx.append(attach,ctxText);
 const warning=el('small','US Preview · Use read-only questions. Business action cards are not supported.','agent-note');
 const log=el('div',null,'agent-log');log.setAttribute('role','log');log.setAttribute('aria-live','off');
 const form=el('form',null,'agent-form'),input=el('textarea'),send=button('Send'),notice=el('small','','agent-note');
 input.rows=3;input.placeholder='Ask Pacvue Agent…';input.setAttribute('aria-label','Message to Pacvue Agent');send.type='submit';form.append(input,send);view.append(bar,ctx,warning,log,notice,form);
 let selected=false,generation=0,busy=false,session=null,socket=null,socketToken=null,turn=null,timeout=null,contextSerial=0,clientId=crypto.randomUUID(),identity=null,invalidSession=false,abort=null;
 const tz=()=>Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC';
 const accountKey=()=>api.session?JSON.stringify([api.session.platform,api.session.userName??null]):null;
 const eligible=()=>api.session?.platform==='US';
 function controls(){send.disabled=busy||!eligible()||invalidSession;input.disabled=!eligible()||invalidSession;newChat.disabled=busy||!eligible();disconnect.disabled=busy||!eligible()||invalidSession||!session||socket?.readyState!==WebSocket.OPEN;state.textContent=!eligible()?'US accounts only':busy?'Working…':invalidSession?'Start a new chat':socket?.readyState===WebSocket.OPEN?'Connected':'Ready';}
 function scroll(){if(selected)log.scrollTop=log.scrollHeight}
 function showNotice(s){notice.textContent=s}
 function close(){const old=socket;socket=null;socketToken=null;if(old){old.onmessage=null;old.onclose=null;old.onerror=null;try{old.close()}catch{}}}
 function finish(message,failed=false){clearTimeout(timeout);timeout=null;busy=false;if(turn){if(turn.frame){cancelAnimationFrame(turn.frame);turn.frame=0}markdown(turn.answer,turn.text);if(failed)turn.status.textContent=message;else if(!turn.text)turn.status.textContent='No text answer returned.';else turn.status.textContent=message||'';turn=null}controls();scroll()}
 function reset(){generation++;abort?.abort();abort=null;clearTimeout(timeout);timeout=null;close();session=null;busy=false;if(turn?.frame)cancelAnimationFrame(turn.frame);turn=null;invalidSession=false;log.replaceChildren(el('p','Ask a question about your business or the current product.','agent-empty'));input.value='';showNotice('');identity=accountKey();controls()}
 function sync(){const key=accountKey();if(!key||identity!==key)reset();if(!key){select(false)}controls()}
 function select(agent){selected=agent;insights.hidden=agent;view.hidden=!agent;insightTab.setAttribute('aria-pressed',String(!agent));agentTab.setAttribute('aria-pressed',String(agent));if(agent){refreshContext();scroll()}}
 async function readContext(){
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});const product=identifyProduct(tab?.url||'');const known=getContext();
  return {product,range:product&&productKey(product)===productKey(known.product)&&known.authorized?{...known.range}:null}
 }
 async function refreshContext(){const serial=++contextSerial;try{const c=await readContext();if(serial!==contextSerial)return;const p=c.product;attach.disabled=!p;ctxText.textContent=p?('Include current product: '+p.retailer+' '+p.countryCode+' · '+p.id+(c.range?' · '+c.range.start+' to '+c.range.end:'')+(p.retailer!=='amazon'?' (retailer context unverified)':'')):'No product page · general chat'}catch{if(serial===contextSerial){attach.disabled=true;ctxText.textContent='Current product unavailable'}}}
 function arm(g){clearTimeout(timeout);timeout=setTimeout(()=>{if(g!==generation||!busy)return;close();finish('No response for 5 minutes. The server may still be working; no automatic resend.',true)},300000)}
 function receive(event,g,ws){
  if(g!==generation||socket!==ws||!busy||!turn)return;
  let m;try{m=parseAgentEvent(event.data,session)}catch{invalidSession=true;close();finish('Invalid response or session mismatch. Start a new chat.',true);return}
  arm(g);
  if(m.kind==='step'){
   const data=m.content,label=typeof data.step==='string'?data.step:'Working',content=typeof data.content==='string'?data.content:'';
   let row=turn.step;
   if(!row||row.label!==label||row.done){const box=el('div',null,'agent-step');const title=el('strong'),detail=el('small');box.append(title,detail);turn.steps.append(box);row=turn.step={label,box,title,detail,done:false}}
   row.title.textContent=(data.status==='finish'?'✓ ':data.status==='fail'?'! ':'• ')+label;
   if(content)row.detail.textContent=content;
   row.done=data.status==='finish'||data.status==='fail';
  }else if(m.kind==='text'){
   turn.text+=m.content;const t=turn;if(!t.frame)t.frame=requestAnimationFrame(()=>{t.frame=0;if(turn===t){markdown(t.answer,t.text);scroll()}});
  }else if(m.kind==='unsupported'){
   turn.unsupported=true;turn.status.textContent='An interactive or unknown Agent response was omitted. No action was executed by this plugin.';
  }else if(m.kind==='end'){
   const msg=turn.unsupported?'Interactive content was omitted. No action was executed by this plugin.':'';
   finish(m.completed?msg:'Agent did not complete this turn. '+msg,!m.completed||!!msg);
  }
  scroll()
 }
 async function connect(token,zone,g){
  if(socket?.readyState===WebSocket.OPEN&&socketToken===token)return socket;
  close();const ws=new WebSocket(agentSocketUrl(token,zone));socket=ws;socketToken=token;
  await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{reject(Error('Agent connection timed out.'));try{ws.close()}catch{}},15000);
   ws.onopen=()=>{clearTimeout(timer);resolve()};
   ws.onerror=()=>{clearTimeout(timer);reject(Error('Agent connection failed. Check login and network.'))};
   ws.onclose=()=>{clearTimeout(timer);reject(Error('Agent connection closed before ready.'))};
  });
  if(g!==generation||socket!==ws){try{ws.close()}catch{}throw Error('Chat changed.')}
  ws.onmessage=e=>receive(e,g,ws);
  ws.onerror=()=>{if(socket===ws&&g===generation){close();if(busy)finish('Agent connection error. Your message may have been processed; no automatic resend.',true);else controls()}};
  ws.onclose=()=>{if(socket===ws&&g===generation){socket=null;socketToken=null;if(busy)finish('Agent disconnected. Your message may have been processed; no automatic resend.',true);else controls()}};
  return ws
 }
 form.onsubmit=async e=>{
  e.preventDefault();const question=input.value.trim();if(!question||busy||!eligible()||invalidSession)return;
  const g=generation,include=attach.checked;busy=true;controls();showNotice('');
  abort=new AbortController();const signal=abort.signal;
  if(log.querySelector('.agent-empty'))log.replaceChildren();
  const user=el('div',null,'agent-user');user.append(el('div',question));const contextLine=el('small');user.append(contextLine);
  const assistant=el('article',null,'agent-assistant'),steps=el('div',null,'agent-steps'),answer=el('div',null,'agent-answer'),status=el('small','Preparing connection…','agent-note');
  assistant.append(el('strong','Pacvue Agent','agent-name'),steps,answer,status);log.append(user,assistant);turn={text:'',steps,answer,status,step:null,frame:0,unsupported:false};input.value='';scroll();
  try{
   const c=include?await readContext():{product:null,range:null};if(g!==generation)return;
   contextLine.textContent=c.product?'Context: '+c.product.retailer+' '+c.product.countryCode+' · '+c.product.id+(c.range?' · '+c.range.start+' to '+c.range.end:''):'';
   await api.ready();if(g!==generation)return;
   if(!eligible()||identity!==accountKey())throw Error('Account changed. Start a new chat.');
   const token=api.session.accessToken,zone=tz();
   if(!session){
    const response=await fetch(AGENT_BASE+'api/id_generator/GetSessionId',{credentials:'omit',headers:agentHeaders(token,zone,clientId),signal:AbortSignal.any([signal,AbortSignal.timeout(30000)])});
    if(!response.ok)throw Error('Agent session request failed (HTTP '+response.status+').');
    const id=sessionIdFromText(await response.text());if(g!==generation)return;session=id;
   }
   const ws=await connect(token,zone,g);if(g!==generation)return;
   if(!eligible()||identity!==accountKey())throw Error('Account changed. Start a new chat.');
   status.textContent='';ws.send(chatPayload(session,productPrompt(question,c.product,c.range)));arm(g);
  }catch(err){if(g!==generation)return;close();finish(err?.name==='TimeoutError'?'Agent request timed out.':(err?.message||'Agent request failed.').replace(/(?:wss|https):\/\/\S+/gi,'[redacted URL]'),true)}
 };
 disconnect.onclick=()=>{if(disconnect.disabled||busy||!session)return;close();controls();showNotice('Test: WebSocket disconnected. Session ID retained. Send a follow-up to reconnect.');input.focus()};
 newChat.onclick=()=>{if(busy)return;reset();refreshContext();input.focus()};
 input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();if(!send.disabled)form.requestSubmit()}});
 insightTab.onclick=()=>select(false);agentTab.onclick=()=>select(true);
 chrome.tabs.onActivated.addListener(()=>{if(selected)refreshContext()});
 chrome.tabs.onUpdated.addListener((id,change,tab)=>{if(selected&&tab.active&&change.url)refreshContext()});
 window.addEventListener('pagehide',()=>{generation++;abort?.abort();close()});
 reset();select(false);return {sync,reset,refreshContext};
}
