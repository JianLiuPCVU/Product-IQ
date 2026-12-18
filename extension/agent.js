import {identifyProduct,productKey} from './core.js';
import {describeIncoming,createDebugBuffer,isDevelopmentInstall} from './agent-debug.js';
import {normalizeQuestions,normalizeSuggestions,renderQuestions,renderSuggestions} from './agent-interactions.js';
import {validReportId,decodeReport,renderAgentReport} from './agent-report.js';
import {historyOwner,historyKey,activeKey,readHistory,newRecord,restoreRecord} from './agent-history.js';
import {addTip} from './tooltip.js';
import {thinking} from './thinking.js';
import {agentBase,agentRegion,sessionIdFromText,chatPayload,productPrompt,agentSocketUrl,agentHeaders,parseAgentEvent} from './agent-protocol.js';

const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
const button=(label,cls)=>{const b=el('button',label,cls);b.type='button';return b};
// Deliberately render an allowlisted Markdown subset using DOM text nodes only.
// No HTML, external resources, executable links, or business action cards.
function inline(parent,text){
 const re=/(\*\*[^*\n]+\*\*|\*[^*\n]+\*|`[^`\n]+`)/g;let at=0;
 for(const m of text.matchAll(re)){parent.append(document.createTextNode(text.slice(at,m.index)));const n=m[0].startsWith('**')?2:1;parent.append(el(n===2?'strong':m[0].startsWith('*')?'em':'code',m[0].slice(n,-n)));at=m.index+m[0].length}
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
export function installAgent({api,getContext,onAccountChanged}){
 const workspace=document.getElementById('workspace'),insights=el('div'),nav=el('nav',null,'agent-nav');
 const insightTab=button('Product Insights'),agentTab=button('Agent');
 nav.setAttribute('aria-label','Product IQ modules');nav.append(insightTab,agentTab);
 insights.append(...Array.from(workspace.children));const view=el('section',null,'agent-view');view.hidden=true;workspace.append(nav,insights,view);
 const bar=el('div',null,'agent-bar'),state=el('span','Ready','agent-state'),newChat=button('New chat','agent-secondary');
 const history=button('History','agent-secondary'),historyList=el('div',null,'agent-history');historyList.hidden=true;history.setAttribute('aria-expanded','false');
 const debugButton=button('Debug','agent-secondary');debugButton.hidden=true;let debugAllowed=false;debugButton.setAttribute('aria-expanded','false');
 bar.append(state,debugButton,history,newChat);
 addTip(history,()=>['Chat history','View and reopen conversations saved on this browser.']);addTip(newChat,()=>['New chat','Start a new conversation. The current one stays in History.']);
 let ctxProduct=null;const ctxShown=()=>attach.checked?'Sharing “'+ctxProduct+'”':'Product context off';
 const ctx=el('label',null,'agent-context'),attach=el('input'),ctxText=el('span','Checking current product…');attach.type='checkbox';attach.checked=true;ctx.append(attach,ctxText);attach.addEventListener('change',()=>{if(ctxProduct)ctxText.textContent=ctxShown()});
 const warning=el('small','Use read-only questions. Business action cards are not supported.','agent-note');
 const debugPanel=el('section',null,'agent-debug');debugPanel.hidden=true;
 const captureLabel=el('label',null,'agent-debug-label'),capture=el('input');capture.type='checkbox';captureLabel.append(capture,el('span','Capture incoming messages'));
 const textLabel=el('label',null,'agent-debug-label'),includeText=el('input');includeText.type='checkbox';includeText.disabled=true;textLabel.append(includeText,el('span','Include answer text fragments'));
 const debugInfo=el('small','Capture is local and temporary. Logs may contain business data. Do not share without reviewing and redacting.','agent-note');
 const debugCount=el('small','0 entries','agent-note'),debugText=el('textarea'),debugActions=el('div',null,'agent-debug-actions'),copyDebug=button('Copy log','agent-secondary'),clearDebug=button('Clear','agent-secondary'),debugStatus=el('small','','agent-note');
 debugText.readOnly=true;debugText.rows=9;debugText.setAttribute('aria-label','Captured Agent messages');debugActions.append(copyDebug,clearDebug);debugPanel.append(captureLabel,textLabel,debugInfo,debugCount,debugText,debugActions,debugStatus);
 const scroller=el('div',null,'agent-scroll');const log=el('div',null,'agent-log');log.setAttribute('role','log');log.setAttribute('aria-live','off');
 const form=el('form',null,'agent-form'),input=el('textarea'),send=button('Send'),notice=el('small','','agent-note');
 input.rows=3;input.placeholder='Ask Pacvue Agent…';input.setAttribute('aria-label','Message to Pacvue Agent');send.type='submit';const stop=button('■ Stop','agent-stop');stop.hidden=true;form.append(input,send,stop);scroller.append(historyList,debugPanel,log);warning.classList.add('agent-readonly');const ctxRow=el('div',null,'agent-ctx-row'),info=button('i','agent-info');info.setAttribute('aria-label','Agent limitations: '+warning.textContent);ctxRow.append(ctx,info);view.append(bar,ctxRow,warning,scroller,notice,form);
 addTip(info,()=>['Read-only questions','Ask about data and insights. Business action cards (changing bids, budgets or campaigns) are not supported here.']);
 addTip(ctx,()=>[attach.checked?'Product context included':'Product context off',(ctxProduct||ctxText.textContent)+(attach.checked?'. Untick to ask without it.':'. Tick to include it in your question.')]);
 let selected=false,generation=0,busy=false,session=null,socket=null,socketToken=null,turn=null,timeout=null,contextSerial=0,clientId=crypto.randomUUID(),identity=null,invalidSession=false,abort=null;
 const tz=()=>Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC';
 let owner=null,records=[],record=null,loading=false,historyError='';
 let activeInteractions=[];
 function deactivateInteractions(){for(const item of activeInteractions)item.setEnabled(false);activeInteractions=[]}
 function draftFromCard(text){if(busy||loading||!eligible()||invalidSession||!selected)return;if(input.value.trim()&&input.value.trim()!==text){showNotice('Finish or clear your existing draft before using a card.');input.focus();return}input.value=text;input.focus();showNotice('Review the message and click Send. Only query data; do not request changes.')}
 function appendInteractions(parent,t,active){const questions=normalizeQuestions(t.questions),suggestions=normalizeSuggestions(t.suggestions);if(questions){const ui=renderQuestions(parent,questions,draftFromCard);if(active&&t.status==='await_input')activeInteractions.push(ui)}if(suggestions){const ui=renderSuggestions(parent,suggestions,draftFromCard);if(active&&t.status==='completed')activeInteractions.push(ui)}}
 const reportRequests=new Set();
 function cancelReports(){for(const c of reportRequests)c.abort();reportRequests.clear()}
 function reportCard(parent,id,auto=false){if(!validReportId(id))return;const card=el('section',null,'agent-report-card'),heading=el('strong','Agent report'),body=el('div'),status=el('small','Report data is retrieved from Pacvue when opened.','agent-note'),load=button('Load report','agent-secondary');card.append(heading,status,load,body);parent.append(card);const key=accountKey(),sid=session;
  const current=()=>key===accountKey()&&session===sid&&eligible()&&card.isConnected;
  load.onclick=async()=>{if(!current()||load.disabled)return;load.disabled=true;status.textContent='Loading report…';const c=new AbortController();reportRequests.add(c);try{await api.ready();if(!current()||c.signal.aborted)return;const token=api.session.accessToken,platform=api.session.platform;const res=await fetch(agentBase(platform)+'api/agent/GetDataById',{method:'POST',credentials:'omit',headers:{...agentHeaders(token,tz(),clientId,platform),'Content-Type':'application/json'},body:JSON.stringify({id,type:'custom_card'}),signal:AbortSignal.any([c.signal,AbortSignal.timeout(30000)])});if(!res.ok)throw Error('Report request failed (HTTP '+res.status+').');const raw=await res.text();if(raw.length>4000000)throw Error('Report exceeds preview size limit.');const data=decodeReport(JSON.parse(raw));if(!current()||c.signal.aborted)return;renderAgentReport(body,data,markdown);status.textContent='';load.hidden=true;debugEvent('REPORT','Report loaded · '+data.report.charts.length+' chart definitions');scroll()}catch(e){if(current()&&!c.signal.aborted){status.textContent='Unable to load report. '+(e?.message||'Please retry.').replace(/(?:wss|https):\/\/\S+/gi,'[redacted URL]');load.textContent='Retry report'}}finally{reportRequests.delete(c);if(current())load.disabled=false}};
  if(auto)load.click();
 }
 const debugBuffer=createDebugBuffer();let debugFrame=0;
 function renderDebug(){debugFrame=0;debugCount.textContent=debugBuffer.size+' entries'+(debugBuffer.dropped?' · '+debugBuffer.dropped+' older entries omitted':'');debugText.value=debugBuffer.text();copyDebug.disabled=!debugBuffer.size;clearDebug.disabled=!debugBuffer.size;}
 function scheduleDebug(){if(!debugPanel.hidden&&!debugFrame)debugFrame=requestAnimationFrame(renderDebug)}
 function debugEvent(type,payload){if(!debugAllowed||!capture.checked)return;debugBuffer.add(type,payload);scheduleDebug()}
 function resetDebug(){capture.checked=false;includeText.checked=false;includeText.disabled=true;debugPanel.hidden=true;debugButton.setAttribute('aria-expanded','false');if(debugFrame)cancelAnimationFrame(debugFrame);debugFrame=0;debugBuffer.clear();debugStatus.textContent='';renderDebug()}
 debugButton.onclick=()=>{if(!debugAllowed||!eligible())return;debugPanel.hidden=!debugPanel.hidden;debugButton.setAttribute('aria-expanded',String(!debugPanel.hidden));if(!debugPanel.hidden){renderDebug();showTools()}};
 capture.onchange=()=>{if(!debugAllowed||!eligible()){capture.checked=false;includeText.checked=false;includeText.disabled=true;return}includeText.disabled=!capture.checked;if(!capture.checked)includeText.checked=false;debugStatus.textContent=capture.checked?'Capture enabled for this chat.':'Capture paused.'};
 clearDebug.onclick=()=>{debugBuffer.clear();debugStatus.textContent='';renderDebug()};
 copyDebug.onclick=async()=>{const g=generation;try{await navigator.clipboard.writeText(debugBuffer.text());if(g===generation)debugStatus.textContent='Copied. Review and redact before sharing.'}catch{if(g===generation){debugText.focus();debugText.select();debugStatus.textContent='Press Ctrl+C to copy the selected log.'}}};
 const accountKey=()=>api.session?(historyOwner(api.session)||JSON.stringify([api.session.platform,api.session.userName??null])):null;
 const eligible=()=>!!agentRegion(api.session?.platform);
 function controls(){for(const item of activeInteractions)item.setEnabled(!busy&&!loading&&eligible()&&!invalidSession);send.disabled=busy||loading||!eligible()||invalidSession;stop.hidden=!(busy&&turn?.sent);stop.disabled=stop.hidden||!eligible();send.hidden=!stop.hidden;debugButton.hidden=!debugAllowed;debugButton.disabled=!debugAllowed||!eligible();input.disabled=loading||!eligible()||invalidSession;newChat.disabled=busy||loading||!eligible();history.disabled=busy||loading||!eligible()||!owner;const status=!eligible()?'US and EU accounts only':loading?'Loading history…':busy?'Working…':invalidSession?'Start a new chat':socket?.readyState===WebSocket.OPEN?'Connected':session?'Ready · saved session':'Ready',idle=/^(Ready|Connected|Working)/.test(status),name=record?.title||'';state.textContent=idle?(name||'New chat'):status;state.dataset.kind=idle?'title':'status';state.title=idle&&name?name:'';}
 let follow=true;
 scroller.addEventListener('scroll',()=>{if(selected)follow=scroller.scrollHeight-scroller.clientHeight-scroller.scrollTop<48});
 function scroll(force=false){if(force)follow=true;if(selected&&follow)scroller.scrollTop=scroller.scrollHeight}
 function showTools(){follow=false;scroller.scrollTop=0}
 function showNotice(s){notice.textContent=[historyError,s].filter(Boolean).join(' ')}
 function toggleHistory(open){historyList.hidden=!open;history.setAttribute('aria-expanded',String(open));if(open){renderHistory();showTools()}}
 function contextTip(node){addTip(node,()=>['Context for this question',node.textContent.replace(/^Context:\s*/,'')])}
 const IDEAS=['Summarize how this product is performing','Why did sales change vs. the previous period?','Check inventory risk for this product'],GENERAL_IDEAS=['How is my overall business performing?','Which products drove the biggest sales change recently?','Which products are at risk of running out of stock?'];let hasProduct=false;
 function setIdeas(box){box.replaceChildren(el('strong','Some ideas'));for(const q of hasProduct?IDEAS:GENERAL_IDEAS){const b=button(q,'agent-idea');b.onclick=()=>draftFromCard(q);box.append(b)}}
 function welcome(){const wrap=el('div',null,'agent-empty agent-welcome'),head=el('div',null,'agent-welcome-head'),ideas=el('div',null,'agent-ideas');head.append(el('h2','Welcome to Pacvue Agent'),el('p','Ask a question about your business or the current product.'));setIdeas(ideas);wrap.append(head,ideas);return wrap}
 function historyGroup(ts){const now=new Date(),start=new Date(now.getFullYear(),now.getMonth(),now.getDate()).getTime(),day=864e5,t=Number(ts)||0;return t>=start?'Today':t>=start-6*day?'Last 7 Days':t>=start-29*day?'Last 30 Days':'Older'}
 function renderHistory(){const back=el('strong','Chat History');back.setAttribute('role','button');back.tabIndex=0;back.setAttribute('aria-label','Back to chat');back.onclick=()=>toggleHistory(false);back.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();toggleHistory(false)}};historyList.replaceChildren(back);if(!records.length)historyList.append(el('small','No saved conversations on this browser.'));let group='';for(const r of records){const g=historyGroup(r.updatedAt);if(g!==group){group=g;historyList.append(el('div',g,'agent-history-group'))}const item=button(r.title||'Untitled chat','agent-history-item');item.title=r.title||'Untitled chat';item.setAttribute('aria-pressed',String(session===r.id));item.append(el('small',new Date(r.updatedAt).toLocaleString()));item.onclick=()=>{if(!busy&&!loading)chooseHistory(r)};historyList.append(item)}}
 async function persist(r,key){if(!key||!r)return;const snapshot=structuredClone(r);await chrome.storage.local.set({[historyKey(key,r.id)]:snapshot});if(owner===key){records=[snapshot,...records.filter(x=>x.id!==snapshot.id)].sort((a,b)=>b.updatedAt-a.updatedAt);if(!historyList.hidden)renderHistory()}}
 async function setActive(key,id){if(key)await chrome.storage.local.set({[activeKey(key)]:id})}
 // Copy button under the latest answer only; copies the answer as plain text.
 function markCopy(assistant,answer){log.querySelectorAll('.agent-copy').forEach(b=>b.remove());if(!answer.textContent.trim())return;const b=el('button',null,'agent-copy');b.type='button';b.setAttribute('aria-label','Copy');let copied=false;addTip(b,()=>[copied?'Copied':'Copy']);b.onclick=async()=>{try{await navigator.clipboard.writeText(answer.innerText.trim());copied=true;b.dataset.copied='true';setTimeout(()=>{copied=false;delete b.dataset.copied},1500)}catch{showNotice('Could not copy. Select the text and copy it manually.')}};(assistant.querySelector('.agent-reports')||assistant.querySelector('.agent-note')||answer).after(b)}
 function appendSaved(t,active=false){const user=el('div',null,'agent-user');const savedContext=el('small',t.context);user.append(el('div',t.question),savedContext);contextTip(savedContext);const assistant=el('article',null,'agent-assistant'),answer=el('div',null,'agent-answer');assistant.append(el('strong','Pacvue Agent','agent-name'),answer,el('small',t.note||(!t.answer&&t.status==='completed'?'No text answer returned.':''),'agent-note'));markdown(answer,t.answer);log.append(user,assistant);if(Array.isArray(t.reportIds)){const reports=el('div',null,'agent-reports');assistant.append(reports);for(const id of [...new Set(t.reportIds)].slice(0,10))reportCard(reports,id)}markCopy(assistant,answer);appendInteractions(assistant,t,active)}
 function restore(r){record=restoreRecord(r);session=record.id;invalidSession=!!record.invalid;log.replaceChildren();record.turns.forEach((t,i)=>appendSaved(t,i===record.turns.length-1));scroll(true);controls()}
 async function chooseHistory(r){reset();const g=generation,key=owner;loading=true;controls();restore(r);toggleHistory(false);try{await setActive(key,r.id)}catch{if(g===generation)showNotice('Could not save the active conversation.')}finally{if(g===generation){loading=false;controls();input.focus()}}}
 async function loadHistory(key,g){try{const all=await chrome.storage.local.get(null);if(g!==generation||owner!==key)return;const result=readHistory(all,key);records=result.records;if(result.active){restore(result.active);select(true)}}catch{if(g===generation)historyError='Local history could not be loaded.'}finally{if(g===generation){loading=false;controls();showNotice('')}}}
 function close(){const old=socket;socket=null;socketToken=null;if(old){old.onmessage=null;old.onclose=null;old.onerror=null;try{old.close()}catch{}}}
 async function finish(message,failed=false,stopped=false,awaitInput=false){clearTimeout(timeout);timeout=null;const g=generation,key=owner,t=turn;turn=null;controls();if(t){if(t.frame)cancelAnimationFrame(t.frame);if(stopped)t.think.pause();else if(failed)t.think.fail();else if(awaitInput)t.think.wait();else t.think.complete();markdown(t.answer,t.text);markCopy(t.answer.parentElement,t.answer);t.status.textContent=message||(!t.text&&!t.reportIds.length&&!t.questions&&!t.suggestions?'No text answer returned.':'');if(t.saved&&record){t.saved.answer=t.text;t.saved.status=stopped?'stopped':awaitInput?'await_input':failed?'error':'completed';t.saved.reportIds=[...t.reportIds];t.saved.questions=t.questions;t.saved.suggestions=t.suggestions;t.saved.note=t.status.textContent;record.invalid=invalidSession;record.updatedAt=Date.now();try{await persist(record,key)}catch{if(g===generation)showNotice('Could not save this reply locally. Keep this panel open if you need the result.')}}}if(g!==generation)return;busy=false;if(t)appendInteractions(t.interactions,{questions:t.questions,suggestions:t.suggestions,status:stopped?'stopped':failed?'error':awaitInput?'await_input':'completed'},!stopped&&!failed);controls();if(t&&!stopped&&!failed&&!awaitInput){for(const id of t.reportIds)reportCard(t.reports,id,true)}else if(t){for(const id of t.reportIds)reportCard(t.reports,id)}scroll()}
 function reset(){deactivateInteractions();follow=true;cancelReports();resetDebug();generation++;abort?.abort();abort=null;clearTimeout(timeout);timeout=null;close();session=null;record=null;busy=false;loading=false;if(turn?.frame)cancelAnimationFrame(turn.frame);turn?.think.dispose();turn=null;invalidSession=false;log.replaceChildren(welcome());input.value='';toggleHistory(false);showNotice('');identity=accountKey();controls()}
 function sync(){const key=accountKey(),nextOwner=historyOwner(api.session);if(!key||identity!==key||owner!==nextOwner){reset();owner=nextOwner;records=[];historyError=key&&!owner?'Local history unavailable: verified account IDs are missing.':'';showNotice('');if(owner){loading=true;loadHistory(owner,generation)}}if(!key)select(false);controls()}
 function select(agent){selected=agent;document.body.classList.toggle('agent-mode',agent);insights.hidden=agent;view.hidden=!agent;insightTab.setAttribute('aria-pressed',String(!agent));agentTab.setAttribute('aria-pressed',String(agent));if(agent){refreshContext();scroll()}}
 async function readContext(){
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});const product=identifyProduct(tab?.url||'');const known=getContext();
  return {product,range:product&&productKey(product)===productKey(known.product)&&known.authorized?{...known.range}:null}
 }
 async function refreshContext(){const serial=++contextSerial;try{const c=await readContext();if(serial!==contextSerial)return;const p=c.product;attach.disabled=!p;if(hasProduct!==!!p){hasProduct=!!p;log.querySelectorAll('.agent-ideas').forEach(setIdeas)}ctxProduct=p?(p.retailer+' '+p.countryCode+' · '+p.id+(c.range?' · '+c.range.start+' to '+c.range.end:'')):null;ctxText.textContent=p?ctxShown():'No product page · general chat'}catch{if(serial===contextSerial){attach.disabled=true;if(hasProduct){hasProduct=false;log.querySelectorAll('.agent-ideas').forEach(setIdeas)}ctxProduct=null;ctxText.textContent='Current product unavailable'}}}
 function arm(g){clearTimeout(timeout);timeout=setTimeout(()=>{if(g!==generation||!busy)return;close();finish('No response for 5 minutes. The server may still be working; no automatic resend.',true)},300000)}
 function receive(event,g,ws){
  if(g!==generation||socket!==ws||!busy||!turn)return;
  if(debugAllowed&&capture.checked){const result=describeIncoming(event.data,{includeText:includeText.checked,secrets:[api.session?.accessToken,api.session?.refreshToken,socketToken]});debugEvent('IN '+result.type,result.payload)}
  let m;try{m=parseAgentEvent(event.data,session)}catch{invalidSession=true;close();finish('Invalid response or session mismatch. Start a new chat.',true);return}
  arm(g);
  if(m.kind==='step'){
   const data=m.content;turn.think.step(typeof data.step==='string'?data.step:'Working',data.status,typeof data.content==='string'?data.content:'');
  }else if(m.kind==='text'){
   turn.text+=m.content;const t=turn;if(!t.frame)t.frame=requestAnimationFrame(()=>{t.frame=0;if(turn===t){markdown(t.answer,t.text);scroll()}});
  }else if(m.kind==='report'||m.kind==='report_plan'){
   if(m.content)turn.text+=m.content;
   if(m.kind==='report'&&!turn.reportIds.includes(m.id)&&turn.reportIds.length<10)turn.reportIds.push(m.id);
   if(m.kind==='report_plan')turn.reportPlan=true;
   if(m.content){const t=turn;if(!t.frame)t.frame=requestAnimationFrame(()=>{t.frame=0;if(turn===t){markdown(t.answer,t.text);scroll()}})}
  }else if(m.kind==='interaction'){
   if(m.content)turn.text+=m.content;
   if(m.questions)turn.questions=m.questions;
   if(m.suggestions)turn.suggestions=m.suggestions;
  }else if(m.kind==='unsupported'){
   turn.unsupported=true;turn.status.textContent='An interactive or unknown Agent response was omitted. No action was executed by this plugin.';
  }else if(m.kind==='end'){
   const msg=turn.unsupported?'Interactive content was omitted. No action was executed by this plugin.':'';
   if(m.status==='await_input'){finish((turn.reportPlan?'Report plan ready. Reply to confirm or revise it.':turn.questions?'Choose your answers or reply in the message box.':'Agent is waiting for your input.')+(msg?' '+msg:''),false,false,true)}else finish(m.completed?msg:'Agent did not complete this turn. '+msg,!m.completed||!!msg);
  }
  scroll()
 }
 async function connect(token,zone,g){
  const platform=api.session?.platform,socketKey=platform+'|'+token;
  if(socket?.readyState===WebSocket.OPEN&&socketToken===socketKey)return socket;
  close();const ws=new WebSocket(agentSocketUrl(token,zone,platform));socket=ws;socketToken=socketKey;
  await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{reject(Error('Agent connection timed out.'));try{ws.close()}catch{}},15000);
   ws.onopen=()=>{clearTimeout(timer);resolve()};
   ws.onerror=()=>{clearTimeout(timer);reject(Error('Agent connection failed. Check login and network.'))};
   ws.onclose=()=>{clearTimeout(timer);reject(Error('Agent connection closed before ready.'))};
  });
  if(g!==generation||socket!==ws){try{ws.close()}catch{}throw Error('Chat changed.')}
  debugEvent('CONNECTION','WebSocket opened');
  ws.onmessage=e=>receive(e,g,ws);
  ws.onerror=()=>{if(socket===ws&&g===generation){debugEvent('CONNECTION','WebSocket error');close();if(busy)finish('Agent connection error. Your message may have been processed; no automatic resend.',true);else controls()}};
  ws.onclose=e=>{if(socket===ws&&g===generation){debugEvent('CONNECTION','WebSocket closed · code '+e.code);socket=null;socketToken=null;if(busy)finish('Agent disconnected. Your message may have been processed; no automatic resend.',true);else controls()}};
  return ws
 }
 form.onsubmit=e=>{e.preventDefault();submitQuestion(input.value.trim())};
 async function submitQuestion(question,override=null){
  if(!question||busy||loading||!eligible()||invalidSession)return;
  const g=generation,include=attach.checked;deactivateInteractions();busy=true;controls();showNotice('');
  abort=new AbortController();const signal=abort.signal;
  if(log.querySelector('.agent-empty'))log.replaceChildren();
  const user=el('div',null,'agent-user');user.append(el('div',question));const contextLine=el('small');user.append(contextLine);contextTip(contextLine);
  log.querySelectorAll('.think-retry').forEach(b=>b.disabled=true);const assistant=el('article',null,'agent-assistant'),think=thinking({onRetry:()=>{if(log.lastElementChild===assistant)draftFromCard(question)}}),answer=el('div',null,'agent-answer'),status=el('small','Preparing connection…','agent-note');
  const reports=el('div',null,'agent-reports'),interactions=el('div',null,'agent-interactions');assistant.append(el('strong','Pacvue Agent','agent-name'),think.root,answer,status,reports,interactions);log.querySelectorAll('.agent-copy').forEach(b=>b.remove());log.append(user,assistant);turn={text:'',think,answer,status,reports,interactions,questions:null,suggestions:null,reportIds:[],reportPlan:false,frame:0,unsupported:false,sent:false};input.value='';scroll(true);
  try{
   const c=override||(include?await readContext():{product:null,range:null});if(g!==generation)return;
   contextLine.textContent=c.product?'Context: '+c.product.retailer+' '+c.product.countryCode+' · '+c.product.id+(c.range?' · '+c.range.start+' to '+c.range.end:''):'';
   await api.ready();if(g!==generation)return;
   if(!eligible()||identity!==accountKey())throw Error('Account changed. Start a new chat.');
   const token=api.session.accessToken,zone=tz(),platform=api.session.platform;
   if(!session){
    const response=await fetch(agentBase(platform)+'api/id_generator/GetSessionId',{credentials:'omit',headers:agentHeaders(token,zone,clientId,platform),signal:AbortSignal.any([signal,AbortSignal.timeout(30000)])});
    if(!response.ok)throw Error('Agent session request failed (HTTP '+response.status+').');
    const id=sessionIdFromText(await response.text());if(g!==generation)return;session=id;
   }
   const ws=await connect(token,zone,g);if(g!==generation)return;
   if(!eligible()||identity!==accountKey())throw Error('Account changed. Start a new chat.');
   if(owner){if(!record)record=newRecord(session,question);const entry={question,context:contextLine.textContent,answer:'',status:'pending',note:''};record.turns.push(entry);record.updatedAt=Date.now();turn.saved=entry;try{await persist(record,owner);await setActive(owner,session)}catch{throw Error('Local history could not be saved. Message was not sent. Storage may be full.')}if(g!==generation)return;if(!eligible()||identity!==accountKey())throw Error('Account changed. Start a new chat.');}
   status.textContent='';ws.send(chatPayload(session,productPrompt(question,c.product,c.range)));turn.sent=true;debugEvent('OUT Chat','Message sent; prompt and authentication not recorded.');arm(g);controls();
  }catch(err){if(g!==generation)return;close();finish(err?.name==='TimeoutError'?'Agent request timed out.':(err?.message||'Agent request failed.').replace(/(?:wss|https):\/\/\S+/gi,'[redacted URL]'),true)}
 };
 stop.onclick=()=>{if(!busy||!turn?.sent||stop.disabled)return;generation++;abort?.abort();abort=null;debugEvent('STOP','User stopped receiving; closing WebSocket. Server cancellation not confirmed.');close();finish('Stopped receiving. Partial reply kept. The server may still be processing this request.',false,true);input.focus()};
 history.onclick=()=>toggleHistory(historyList.hidden);
 newChat.onclick=async()=>{if(busy||loading)return;reset();const g=generation,key=owner;loading=true;controls();try{await setActive(key,null)}catch{if(g===generation)showNotice('Could not save the new chat selection.')}finally{if(g===generation){loading=false;controls();refreshContext();input.focus()}}};
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!historyList.hidden){toggleHistory(false);history.focus()}});
 input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();if(!send.disabled)form.requestSubmit()}});
 insightTab.onclick=()=>select(false);agentTab.onclick=()=>select(true);
 chrome.tabs.onActivated.addListener(()=>{if(selected)refreshContext()});
 chrome.tabs.onUpdated.addListener((id,change,tab)=>{if(selected&&tab.active&&change.url)refreshContext()});
 window.addEventListener('pagehide',()=>{generation++;cancelReports();abort?.abort();close()});
 // Clear the visible conversation if another panel signs out or changes account.
 chrome.storage.onChanged.addListener((changes,area)=>{if(area!=='local'||!changes.session)return;const next=changes.session.newValue;if(api.session&&owner&&(!next||historyOwner(next)!==owner)){onAccountChanged?.()}});
 async function openInsight(r,key){
  if(busy||loading||input.value.trim()||!eligible()||!owner||owner!==key||accountKey()!==key)return false;
  if(session===r.id){select(true);return true}
  const existing=records.find(x=>x.id===r.id);
  if(existing){await chooseHistory(existing);if(owner!==key||session!==r.id)return false;select(true);return true}
  const g=generation;loading=true;controls();
  try{await persist(r,key);if(g!==generation||accountKey()!==key)return false;await setActive(key,r.id);if(g!==generation||accountKey()!==key)return false;reset();restore(r);select(true);return true}
  finally{if(g===generation){loading=false;controls()}}
 }
 function startFromInsights(question,c){
  if(busy||loading||input.value.trim()||!eligible()||!owner||accountKey()!==owner)return false;
  reset();select(true);submitQuestion(question,c);return true;
 }
 reset();select(false);isDevelopmentInstall().then(allowed=>{debugAllowed=allowed;controls()});return {sync,reset,refreshContext,openInsight,startFromInsights};
}
