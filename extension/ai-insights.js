import {agentBase,agentRegion,agentHeaders,agentSocketUrl,sessionIdFromText,chatPayload,parseAgentEvent,productPrompt} from './agent-protocol.js';
import {historyOwner,newRecord} from './agent-history.js';
import {productKey} from './core.js';
import {numeric,timeValue} from './metrics.js';
export const QUICK_QUESTIONS=["How is this product performing?","What's driving the sales changes?","What opportunities should I focus on?"];
export function insightKey(owner,s){return JSON.stringify([owner,productKey(s.product),s.range.start,s.range.end,s.mode,s.compare])}
// On-hand stock snapshots: never sum inventory.
const stockKeys=new Set(['highlyAvailableInventory','sellableOnHandUnits','overallOnHandUnits','onHandQuantity']);
export function stockTrend(row){
 if(!stockKeys.has(row?.key)||!Array.isArray(row.points))return null;
 const points=row.points.map(p=>({time:p.time,t:timeValue(p.time),value:numeric(p.value)})).filter(p=>p.t!==null&&p.value!==null&&p.value>=0).sort((a,b)=>a.t-b.t);
 const first=points[0],last=points.at(-1);
 if(!first||!last||first.t===last.t)return null;
 return {first:{time:first.time,value:first.value},last:{time:last.time,value:last.value},changePct:first.value>0?Math.round((last.value-first.value)/first.value*1000)/10:null,observations:points.length};
}
export function quickPrompt(s){
 const retailer={amazon:'Amazon',walmart:'Walmart',target:'Target'}[s.product.retailer];
 if(!retailer)throw Error('Unsupported retailer.');
 const lines=[
  'Based only on the following '+retailer+' product performance data, provide a brief business insight and recommend whether any action is needed.',
  'Period: '+s.range.start+' to '+s.range.end,
  'Data mode: '+s.mode,
  'Comparison: '+(s.comparison?s.compare+' ('+s.comparison.start+' to '+s.comparison.end+')':'None'),
  ...s.metrics.map(m=>{
   let line=m.metric+': '+m.value;
   if(m.basis)line+=' ('+m.basis+')';
   if(Number.isFinite(m.observations))line+='; valid observations: '+m.observations;
   if(m.comparison!=null)line+='; comparison: '+m.comparison;
   if(m.stockTrend){const t=m.stockTrend;line+='; first stock: '+t.first.value+' at '+t.first.time+'; last stock: '+t.last.value+' at '+t.last.time+(t.changePct==null?'':'; net stock change: '+t.changePct+'%')}
   return line;
  }),
  ...(s.unavailableSources?.length?['Unavailable sources: '+s.unavailableSources.join(', ')]:[]),
  '',
  'Do not query additional data or make changes. Do not call tools. Start with the business verdict and a specific next action, or say no immediate action is indicated. Do not recap the metrics or invent a problem. Missing metrics are unavailable, not zero. Recorded zeros may reflect reporting gaps. Avoid unsupported benchmarks, causal claims, profit conclusions from unlike metrics, or confirmed stockout predictions. Inventory coverage is an estimate at the observed sales pace; check inbound stock and lead time before recommending replenishment. Without comparisons, do not infer a trend from totals.',
  '',
  'Reply in English in this format:',
  'BRIEF: 18–35 words, verdict and next action.',
  'DETAILS: Up to two short bullets with evidence or uncertainty.',
  'FOLLOWUPS: Two relevant read-only questions (or native suggested-question cards). Do not execute them.'
 ];
 return productPrompt(lines.join('\n'),s.product,s.range);
}
export function quickFailureCode(text,status){
 if(/^\s*(?:⚠️?\s*)?(?:\*\*)?Request Not Supported(?:\*\*)?\s*:/i.test(text))return 'request_not_supported';
 if(status==='await_input')return 'await_input';
 return 'incomplete_response';
}
export function splitInsight(text){
 const m=text.match(/(?:^|\n)\s*(?:#{1,6}\s*)?\*{0,2}BRIEF\*{0,2}\s*:\s*\*{0,2}\s*([\s\S]*?)(?:\n\s*(?:#{1,6}\s*)?\*{0,2}DETAILS\*{0,2}\s*:\s*\*{0,2}\s*|$)/i);
 const brief=(m?.[1]||text.trim().split(/\n\s*\n/)[0]||'').replace(/^\s*#{1,6}\s+/gm,'').replace(/\*\*/g,'').replace(/\s+/g,' ').trim();
 const words=brief.split(/\s+/);return words.length>65?words.slice(0,65).join(' ')+'…':brief;
}
export function extractQuickFollowups(text,native){
 const match=/(?:^|\n)\s*(?:#{1,6}\s*)?\*{0,2}FOLLOWUPS\*{0,2}\s*:\s*\*{0,2}\s*([\s\S]*)$/i.exec(text);
 const suggestions=Array.isArray(native)&&native.length?native.slice(0,2):match?match[1].split(/\r?\n/).map(x=>x.trim().replace(/^(?:[-*]|\d+[.)])\s+/,'').trim()).filter(x=>x.length>0&&x.length<=300&&x.endsWith('?')).slice(0,2).map(question=>({question,answerMessage:question})):[];
 return {answer:match?text.slice(0,match.index).trim():text,suggestions};
}
// Display only the public step label, never the detailed internal step content.
export function quickStepLabel(event){
 const label=typeof event?.content?.step==='string'?event.content.step.trim().replace(/\s+/g,' '):'';
 if(!label)return 'Analyzing product performance…';
 return label.length>100?label.slice(0,97)+'…':label;
}
// Wait for the BRIEF header, stream its contents, and never include DETAILS or FOLLOWUPS.
export function streamingBrief(text){
 const header=/(?:^|\n)\s*(?:#{1,6}\s*)?\*{0,2}BRIEF\*{0,2}\s*:\s*\*{0,2}\s*/i.exec(text);
 if(!header)return {text:'',complete:false};
 let body=text.slice(header.index+header[0].length);
 const end=/(?:^|\n)\s*(?:#{1,6}\s*)?\*{0,2}(?:DETAILS|FOLLOWUPS)\*{0,2}\s*:/i.exec(body);
 if(end)body=body.slice(0,end.index);
 else {
  // Hold a partial section heading across WebSocket chunks.
  const lines=body.split('\n'),last=lines.at(-1).trim().replace(/^[#*\s]+/,'').replace(/\*+$/,'').toUpperCase();
  if(lines.length>1&&['DETAILS:','FOLLOWUPS:'].some(h=>h.startsWith(last)))lines.pop();
  body=lines.join('\n');
 }
 const clean=body.replace(/\*\*/g,'').replace(/\s+/g,' ').trim();
 const words=clean?clean.split(/\s+/):[];
 return {text:words.length>65?words.slice(0,65).join(' ')+'…':clean,complete:!!end};
}
async function runQuick(api,owner,s,signal,onProgress){
 const guard=()=>{if(signal.aborted||historyOwner(api.session)!==owner)throw new DOMException('Aborted','AbortError')};
 const started=performance.now();let sentAt=null,firstTextAt=null,briefAt=null;
 onProgress?.({stage:'Starting AI analysis…'});await api.ready();guard();const token=api.session.accessToken,tz=Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC',client=crypto.randomUUID();
 const platform=api.session.platform;const r=await fetch(agentBase(platform)+'api/id_generator/GetSessionId',{headers:agentHeaders(token,tz,client,platform),credentials:'omit',signal});
 if(!r.ok)throw Error('Unable to start AI analysis (HTTP '+r.status+').');
 const id=sessionIdFromText(await r.text());guard();
 const sessionAt=performance.now();onProgress?.({stage:'Connecting to Pacvue Agent…'});
 const response=await new Promise((resolve,reject)=>{
  let ws,done=false,answer='',suggestions=[];
  const finish=(error,value)=>{if(done)return;done=true;signal.removeEventListener('abort',cancel);if(ws){ws.onopen=ws.onmessage=ws.onerror=ws.onclose=null;try{ws.close()}catch{}}error?reject(error):resolve(value)};
  const cancel=()=>finish(new DOMException('Aborted','AbortError'));
  signal.addEventListener('abort',cancel,{once:true});
  try{guard();ws=new WebSocket(agentSocketUrl(token,tz,platform));}catch(e){finish(e);return}
  ws.onopen=()=>{try{guard();sentAt=performance.now();ws.send(chatPayload(id,quickPrompt(s)));onProgress?.({stage:'Waiting for Agent response…'})}catch(e){finish(e)}};
  ws.onmessage=e=>{try{guard();const event=parseAgentEvent(e.data,id);
   if(event.kind==='step'){onProgress?.({stage:quickStepLabel(event)})}
   else if(event.kind==='text'||event.kind==='interaction'){if(event.content&&firstTextAt===null)firstTextAt=performance.now();answer+=event.content||'';if(event.suggestions)suggestions=event.suggestions;if(answer.length>20000)throw Error('AI response exceeded preview limit.');if(event.questions){const error=Error('AI requested clarification. Use Ask AI instead.');error.quickCode='await_input';throw error}const brief=streamingBrief(answer);if(brief.complete&&briefAt===null&&brief.text)briefAt=performance.now();onProgress?.({stage:brief.complete?'Finishing details and suggested questions…':'Generating summary…',brief:brief.text,complete:brief.complete})}
   else if(['report','report_plan','unsupported'].includes(event.kind)){const error=Error('AI returned an unsupported response for quick analysis.');error.quickCode='unsupported_'+event.kind;throw error}
   else if(event.kind==='end'){const code=quickFailureCode(answer,event.status);if(code==='request_not_supported'||!event.completed||!answer.trim()){const error=Error('AI did not return a completed summary.');error.quickCode=code;throw error}finish(null,{answer,suggestions})}
  }catch(e){finish(e)}};
  ws.onerror=()=>finish(Error('AI connection failed.'));ws.onclose=()=>finish(Error('AI connection closed before the summary completed.'));
 });
 guard();
 const {answer:text,suggestions}=extractQuickFollowups(response.answer,response.suggestions);
 const finished=performance.now(),timing={sessionMs:Math.round(sessionAt-started),connectMs:sentAt===null?null:Math.round(sentAt-sessionAt),firstTextMs:firstTextAt===null||sentAt===null?null:Math.round(firstTextAt-sentAt),briefMs:briefAt===null?null:Math.round(briefAt-started),totalMs:Math.round(finished-started)};
 console.info('[Product IQ] AI Insights timing (ms)',timing);
 const record=newRecord(id,'Quick product analysis · '+s.product.id);
 record.turns.push({question:'Quick product analysis (AI Insights)',context:s.product.retailer+' '+s.product.countryCode+' · '+s.product.id+' · '+s.range.start+' to '+s.range.end+' · '+s.mode,answer:text,status:'completed',note:'Generated from the Product IQ data snapshot.',reportIds:[],suggestions});
 return {brief:splitInsight(text),record,timing,createdAt:Date.now()};
}
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
const btn=(text,cls)=>{const e=el('button',text,cls);e.type='button';return e};
export function installAIInsights({api,agent,container,getSnapshot}){
 const header=el('div',null,'aii-header'),title=el('strong','AI Insights'),toggleLabel=el('label',null,'aii-toggle'),toggle=el('input'),content=el('div',null,'aii-content'),note=el('small','','aii-note');
 toggle.type='checkbox';toggle.checked=true;toggle.setAttribute('aria-label','Automatically analyze loaded product data');toggleLabel.append(toggle,el('span','Auto'));header.append(title,toggleLabel);container.append(header,content,note);
 let enabled=true,initialized=false,current=null,key=null,request=null,result=null,previewBrief='',progressStage='',briefComplete=false,progressFrame=0,failed=null,account=null,timer=null,opening=false;
 const cache=new Map(),ttl=5*60*1000;
 // Keep the loading DOM alive between fragments so CSS animations never restart.
 const loadingView=el('div',null,'aii-loading'),loadingStatus=el('div',null,'aii-live-status'),spark=el('span','✦','aii-live-spark'),stageText=el('span',null,'aii-stage-text'),dots=el('span',null,'aii-live-dots'),skeleton=el('div',null,'aii-skeleton'),liveText=el('p',null,'aii-live-text');
 spark.setAttribute('aria-hidden','true');dots.setAttribute('aria-hidden','true');skeleton.setAttribute('aria-hidden','true');
 for(let i=0;i<3;i++){dots.append(el('i'));skeleton.append(el('i'))}
 stageText.setAttribute('role','status');stageText.setAttribute('aria-live','polite');
 loadingStatus.append(spark,stageText,dots);loadingView.append(loadingStatus,skeleton,liveText);
 function showLoading(stage,brief='',complete=false){
  container.dataset.generating='true';container.setAttribute('aria-busy','true');
  if(stageText.textContent!==stage)stageText.textContent=stage;
  skeleton.hidden=!!brief;liveText.hidden=!brief;liveText.classList.toggle('aii-streaming',!!brief&&!complete);
  if(liveText.textContent!==brief)liveText.textContent=brief;
  if(content.firstChild!==loadingView||content.childNodes.length!==1)content.replaceChildren(loadingView);
 }
 function stopLoading(){delete container.dataset.generating;container.setAttribute('aria-busy','false')}
 function cancel(){previewBrief='';progressStage='';briefComplete=false;if(progressFrame){cancelAnimationFrame(progressFrame);progressFrame=0}clearTimeout(timer);timer=null;if(request){request.abort();request=null}}
 function manual(s){
  const row=el('div',null,'aii-quick-row'),heading=el('strong','Ask AI','aii-ask'),questions=el('div',null,'aii-quick-actions');
  const labels=['Performance','Sales drivers','Opportunities'];
  questions.setAttribute('role','group');questions.setAttribute('aria-label','Suggested product questions');
  QUICK_QUESTIONS.forEach((question,i)=>{
   const b=btn(labels[i]||question,'aii-question aii-quick-chip');
   b.append(el('span','↗','aii-chip-arrow'));b.lastChild.setAttribute('aria-hidden','true');b.title=question;b.setAttribute('aria-label',question);
   b.disabled=!s||!s.product||!historyOwner(api.session)||opening;
   b.onclick=async()=>{if(opening)return;opening=true;try{const ok=await agent.startFromInsights(question,{product:s.product,range:s.range});if(!ok)note.textContent='Finish your current Agent reply or clear your draft before starting a new chat.'}finally{opening=false}};
   questions.append(b)
  });
  row.append(heading,questions);content.replaceChildren(row)
 }
 function render(){
  container.hidden=!current?.product||!agentRegion(api.session?.platform);if(container.hidden){stopLoading();return}toggle.checked=enabled;note.textContent='';
  if(!initialized||!account||!enabled||result||failed||current.ready&&!current.metrics.length)stopLoading();
  if(!initialized){content.replaceChildren(el('p','Loading AI Insights preferences…'));return}
  if(!account){content.replaceChildren(el('p','AI Insights requires a verified account.'));return}
  if(!enabled){manual(current);return}
  if(result){const details=btn('View Details →','aii-link');details.disabled=opening;details.onclick=async()=>{if(opening)return;const expected=key,r=result,owner=account;opening=true;details.disabled=true;try{if(expected!==key||owner!==historyOwner(api.session))return;const ok=await agent.openInsight(r.record,owner);if(!ok&&expected===key)note.textContent='Finish your current Agent reply or clear your draft before opening this analysis.'}catch{if(expected===key)note.textContent='Could not open the analysis. Please retry.'}finally{opening=false;if(expected===key)details.disabled=false}};
   const footer=el('div',null,'aii-footer'),meta=el('small',current.mode+(current.compare!=='None'?' · '+current.compare:'')+' · AI-generated','aii-note');meta.title=current.range.start+' to '+current.range.end;footer.append(meta,details);content.replaceChildren(el('p',result.brief),footer);note.textContent='';return}
  if(request){showLoading(previewBrief&&!briefComplete?'Generating summary…':briefComplete?'Finishing details and suggested questions…':progressStage||'Analyzing product performance…',previewBrief,briefComplete);return}
  if(failed){const retry=btn('Retry','aii-link');retry.onclick=()=>{failed=null;update()};content.replaceChildren(el('p',failed),retry);return}
  if(!current.ready){showLoading('Waiting for product metrics…');return}
  if(!current.metrics.length){stopLoading();content.replaceChildren(el('p','No available performance data to analyze.'));return}
  showLoading('Preparing AI analysis…');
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
   try{const item=await runQuick(api,owner,snapshot,AbortSignal.any([c.signal,AbortSignal.timeout(90000)]),progress=>{if(request!==c||key!==next||!enabled||historyOwner(api.session)!==owner)return;if(typeof progress.brief==='string'&&progress.brief)previewBrief=progress.brief;if(progress.complete)briefComplete=true;if(progress.stage)progressStage=progress.stage;if(!progressFrame)progressFrame=requestAnimationFrame(()=>{progressFrame=0;if(request===c&&key===next&&enabled&&historyOwner(api.session)===owner)render()})});if(request!==c||key!==next||historyOwner(api.session)!==owner)return;result=item;cache.set(next,item);while(cache.size>12)cache.delete(cache.keys().next().value)}
   catch(e){if(request===c&&!c.signal.aborted&&key===next&&historyOwner(api.session)===owner){const reason=e?.quickCode||'other_failure';console.info('[Product IQ] AI Insights failed', {retailer:snapshot.product.retailer,reason});failed=reason==='request_not_supported'?'Agent could not process this quick analysis. Try again or turn Auto off to Ask AI.':'Quick analysis unavailable. Try again or turn Auto off to Ask AI.'}}
   finally{if(request===c){request=null;previewBrief='';progressStage='';briefComplete=false;if(progressFrame){cancelAnimationFrame(progressFrame);progressFrame=0}render()}}
  },700);render();
 }
 toggle.onchange=()=>{enabled=toggle.checked;chrome.storage.local.set({aiInsightsAuto:enabled}).catch(()=>{});if(!enabled){cancel();failed=null}update()};
 chrome.storage.local.get('aiInsightsAuto').then(v=>{enabled=v.aiInsightsAuto!==false;initialized=true;update()},()=>{initialized=true;enabled=true;update()});
 window.addEventListener('pagehide',cancel);
 return {update,clear(){cancel();current=null;key=null;result=null;failed=null;render()}};
}
