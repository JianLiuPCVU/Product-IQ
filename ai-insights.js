import {AGENT_BASE,agentHeaders,agentSocketUrl,sessionIdFromText,chatPayload,parseAgentEvent,productPrompt} from './agent-protocol.js';
import {historyOwner,newRecord} from './agent-history.js';
import {productKey} from './core.js';
export const QUICK_QUESTIONS=["How is this product performing?","What's driving the sales changes?","What opportunities should I focus on?"];
export function insightKey(owner,s){return JSON.stringify([owner,productKey(s.product),s.range.start,s.range.end,s.mode,s.compare])}
export function quickPrompt(s){
 return 'Give a FAST, concise, read-only product performance interpretation using ONLY the supplied Product IQ metric snapshot. Do not call tools, query data, look up accounts, create reports/charts, ask clarifying questions, or make changes. Do not attempt a comprehensive analysis. Identify the most meaningful observation and at most 2-3 practical considerations. No unsupported causal claims; distinguish hypotheses from facts. Missing metrics are unavailable, not zero. Do not infer changes without comparison data; if coverage is incomplete, say so. Respect the stated metric aggregation and units. Respond in English, with exactly these two sections:\nBRIEF:\nA concise 40-60 word plain-text paragraph (shorter if little data).\nDETAILS:\nAt most 3 short Markdown bullets explaining the brief and any limitations. No other sections.\n\nProduct IQ metric snapshot (already authorized and loaded by the extension):\n'+JSON.stringify({retailer:s.product.retailer,market:s.product.countryCode,productId:s.product.id,range:s.range,mode:s.mode,comparison:s.comparison,metrics:s.metrics,unavailableSources:s.unavailableSources});
}
export function splitInsight(text){
 const m=text.match(/(?:^|\n)\s*(?:#{1,6}\s*)?\*{0,2}BRIEF\*{0,2}\s*:\s*\*{0,2}\s*([\s\S]*?)(?:\n\s*(?:#{1,6}\s*)?\*{0,2}DETAILS\*{0,2}\s*:\s*\*{0,2}\s*|$)/i);
 const brief=(m?.[1]||text.trim().split(/\n\s*\n/)[0]||'').replace(/^\s*#{1,6}\s+/gm,'').replace(/\*\*/g,'').replace(/\s+/g,' ').trim();
 const words=brief.split(/\s+/);return words.length>65?words.slice(0,65).join(' ')+'…':brief;
}
async function runQuick(api,owner,s,signal){
 const guard=()=>{if(signal.aborted||historyOwner(api.session)!==owner)throw new DOMException('Aborted','AbortError')};
 await api.ready();guard();const token=api.session.accessToken,tz=Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC',client=crypto.randomUUID();
 const r=await fetch(AGENT_BASE+'api/id_generator/GetSessionId',{headers:agentHeaders(token,tz,client),credentials:'omit',signal});
 if(!r.ok)throw Error('Unable to start AI analysis (HTTP '+r.status+').');
 const id=sessionIdFromText(await r.text());guard();
 const text=await new Promise((resolve,reject)=>{
  let ws,done=false,answer='';
  const finish=(error,value)=>{if(done)return;done=true;signal.removeEventListener('abort',cancel);if(ws){ws.onopen=ws.onmessage=ws.onerror=ws.onclose=null;try{ws.close()}catch{}}error?reject(error):resolve(value)};
  const cancel=()=>finish(new DOMException('Aborted','AbortError'));
  signal.addEventListener('abort',cancel,{once:true});
  try{guard();ws=new WebSocket(agentSocketUrl(token,tz));}catch(e){finish(e);return}
  ws.onopen=()=>{try{guard();ws.send(chatPayload(id,quickPrompt(s)))}catch(e){finish(e)}};
  ws.onmessage=e=>{try{guard();const event=parseAgentEvent(e.data,id);
   if(event.kind==='text'||event.kind==='interaction'){answer+=event.content||'';if(answer.length>20000)throw Error('AI response exceeded preview limit.');if(event.questions)throw Error('AI requested clarification. Use Ask AI instead.')}
   else if(['report','report_plan','unsupported'].includes(event.kind))throw Error('AI returned an unsupported response for quick analysis.');
   else if(event.kind==='end'){if(!event.completed||!answer.trim())throw Error('AI did not return a completed summary.');finish(null,answer)}
  }catch(e){finish(e)}};
  ws.onerror=()=>finish(Error('AI connection failed.'));ws.onclose=()=>finish(Error('AI connection closed before the summary completed.'));
 });
 guard();
 const record=newRecord(id,'Quick product analysis · '+s.product.id);
 record.turns.push({question:'Quick product analysis (AI Insights)',context:s.product.retailer+' '+s.product.countryCode+' · '+s.product.id+' · '+s.range.start+' to '+s.range.end+' · '+s.mode,answer:text,status:'completed',note:'Generated from the Product IQ data snapshot.',reportIds:[]});
 return {brief:splitInsight(text),record,createdAt:Date.now()};
}
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
const btn=(text,cls)=>{const e=el('button',text,cls);e.type='button';return e};
export function installAIInsights({api,agent,container,getSnapshot}){
 const header=el('div',null,'aii-header'),title=el('strong','✦ AI Insights'),toggleLabel=el('label',null,'aii-toggle'),toggle=el('input'),content=el('div',null,'aii-content'),note=el('small','','aii-note');
 toggle.type='checkbox';toggle.checked=true;toggle.setAttribute('aria-label','Automatically analyze loaded product data');toggleLabel.append(toggle,el('span','Auto'));header.append(title,toggleLabel);container.append(header,content,note);
 let enabled=true,initialized=false,current=null,key=null,request=null,result=null,failed=null,account=null,timer=null,opening=false;
 const cache=new Map(),ttl=5*60*1000;
 function cancel(){clearTimeout(timer);timer=null;if(request){request.abort();request=null}}
 function manual(s){content.replaceChildren(el('strong','Ask AI','aii-ask'));for(const question of QUICK_QUESTIONS){const b=btn(question+' ↗','aii-question');b.disabled=!s||!s.product||!historyOwner(api.session)||opening;b.onclick=async()=>{if(opening)return;opening=true;try{const ok=await agent.startFromInsights(question,{product:s.product,range:s.range});if(!ok)note.textContent='Finish your current Agent reply or clear your draft before starting a new chat.'}finally{opening=false}};content.append(b)}}
 function render(){
  container.hidden=!current?.product||api.session?.platform!=='US';if(container.hidden)return;toggle.checked=enabled;note.textContent='';
  if(!initialized){content.replaceChildren(el('p','Loading AI Insights preferences…'));return}
  if(!account){content.replaceChildren(el('p','AI Insights requires a verified account.'));return}
  if(!enabled){manual(current);return}
  if(result){const details=btn('View details →','aii-link');details.disabled=opening;details.onclick=async()=>{if(opening)return;const expected=key,r=result,owner=account;opening=true;details.disabled=true;try{if(expected!==key||owner!==historyOwner(api.session))return;const ok=await agent.openInsight(r.record,owner);if(!ok&&expected===key)note.textContent='Finish your current Agent reply or clear your draft before opening this analysis.'}catch{if(expected===key)note.textContent='Could not open the analysis. Please retry.'}finally{opening=false;if(expected===key)details.disabled=false}};
   content.replaceChildren(el('p',result.brief),details);note.textContent=current.range.start+' to '+current.range.end+' · '+current.mode+(current.compare!=='None'?' · '+current.compare:'')+' · AI-generated';return}
  if(failed){const retry=btn('Retry','aii-link');retry.onclick=()=>{failed=null;update()};content.replaceChildren(el('p',failed),retry);return}
  content.replaceChildren(el('p',!current.ready?'Waiting for product metrics…':!current.metrics.length?'No available performance data to analyze.':request?'Analyzing product performance…':'Preparing AI analysis…'));
 }
 function update(){
  const s=getSnapshot(),owner=historyOwner(api.session),next=s?.product&&owner?insightKey(owner,s):null;
  if(owner!==account){cancel();cache.clear();account=owner;key=null;result=null;failed=null}
  if(next!==key){cancel();key=next;result=null;failed=null}
  current=s;
  if(!initialized||!enabled||!next||!s?.ready||!s.metrics.length){if(!enabled||!next||!s?.ready){cancel();if(!s?.ready)result=null}render();return}
  const saved=cache.get(next);if(saved&&Date.now()-saved.createdAt<ttl){result=saved;render();return}
  if(result||failed||request||timer){render();return}
  // Coalesce rapid product/date/mode changes; only one background analysis per panel.
  timer=setTimeout(async()=>{timer=null;const snapshot=getSnapshot();if(!enabled||key!==next||historyOwner(api.session)!==owner||!snapshot?.ready||!snapshot.metrics.length||insightKey(owner,snapshot)!==next)return;
   const c=new AbortController();request=c;render();
   try{const item=await runQuick(api,owner,snapshot,AbortSignal.any([c.signal,AbortSignal.timeout(90000)]));if(request!==c||key!==next||historyOwner(api.session)!==owner)return;result=item;cache.set(next,item);while(cache.size>12)cache.delete(cache.keys().next().value)}
   catch(e){if(request===c&&!c.signal.aborted&&key===next&&historyOwner(api.session)===owner)failed='Quick analysis unavailable. Try again or turn Auto off to Ask AI.'}
   finally{if(request===c){request=null;render()}}
  },700);render();
 }
 toggle.onchange=()=>{enabled=toggle.checked;chrome.storage.local.set({aiInsightsAuto:enabled}).catch(()=>{});if(!enabled){cancel();failed=null}update()};
 chrome.storage.local.get('aiInsightsAuto').then(v=>{enabled=v.aiInsightsAuto!==false;initialized=true;update()},()=>{initialized=true;enabled=true;update()});
 window.addEventListener('pagehide',cancel);
 return {update,clear(){cancel();current=null;key=null;result=null;failed=null;render()}};
}
