// Only declarative questions and suggestions. No executable cards.
const str=(x,max=4000)=>typeof x==='string'&&x.trim()&&x.length<=max;
export function normalizeQuestions(raw){
 if(!Array.isArray(raw)||!raw.length||raw.length>12)return null;
 const ids=new Set(),out=[];
 for(const q of raw){
  if(!q||!str(q.questionId,120)||ids.has(q.questionId)||!str(q.question)||!Array.isArray(q.options)||!q.options.length||q.options.length>20)return null;
  ids.add(q.questionId);const optionIds=new Set(),options=[];
  for(const o of q.options){
   if(!o||!str(o.optionId,120)||optionIds.has(o.optionId)||!str(o.label)||!str(o.answerMessage))return null;
   optionIds.add(o.optionId);options.push({optionId:o.optionId,label:o.label,description:str(o.description)?o.description:'',answerMessage:o.answerMessage});
  }
  if(q.allowOther===true&&(!str(q.otherOptionId,120)||optionIds.has(q.otherOptionId)))return null;
  out.push({questionId:q.questionId,header:str(q.header,200)?q.header:'',question:q.question,multiSelect:q.multiSelect===true,options,allowOther:q.allowOther===true,otherOptionId:q.allowOther===true?q.otherOptionId:'',otherLabel:str(q.otherLabel,200)?q.otherLabel:'Other'});
 }
 return out;
}
export function normalizeSuggestions(raw){
 if(!Array.isArray(raw)||!raw.length||raw.length>12||!raw.every(s=>s&&str(s.question)&&str(s.answerMessage)))return null;
 return raw.map(s=>({question:s.question,answerMessage:s.answerMessage}));
}
export function composeAnswers(questions,selections){
 const lines=[];
 for(const q of questions){
  const s=selections.get(q.questionId),ids=s?.ids;
  if(!Array.isArray(ids)||!ids.length||(!q.multiSelect&&ids.length!==1)||new Set(ids).size!==ids.length)return null;
  for(const id of ids){
   if(q.allowOther&&id===q.otherOptionId){if(!str(s.other,2000))return null;lines.push((q.header||q.question)+': '+s.other.trim());}
   else{const o=q.options.find(x=>x.optionId===id);if(!o)return null;lines.push(o.answerMessage);}
  }
 }
 return lines.join('\n');
}
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
const button=(label,cls)=>{const b=el('button',label,cls);b.type='button';return b};
export function renderQuestions(parent,questions,onDraft){
 const root=el('section',null,'agent-interaction'),fields=el('div',null,'agent-question-fields'),states=new Map(),controls=[];
 root.append(el('strong','Please clarify'),fields);
 const submit=button('Use answers','agent-secondary'),note=el('small','','agent-note');
 let enabled=false;
 function refresh(){for(const c of controls)c.node.disabled=!enabled||(c.other&&!states.get(c.q.questionId).ids.includes(c.q.otherOptionId));submit.disabled=!enabled||!composeAnswers(questions,states);note.textContent=enabled?'Select answers, then review and send in the message box.':'Earlier question card · no longer active.'}
 for(const q of questions){
  const field=el('fieldset',null,'agent-question'),legend=el('legend',q.header||q.question),state={ids:[],other:''};states.set(q.questionId,state);field.append(legend);
  if(q.header)field.append(el('p',q.question));
  const group=crypto.randomUUID();
  for(const o of [...q.options,...(q.allowOther?[{optionId:q.otherOptionId,label:q.otherLabel,description:''}]:[])]){
   const label=el('label',null,'agent-choice'),input=el('input'),copy=el('span');input.type=q.multiSelect?'checkbox':'radio';input.name=group;input.value=o.optionId;copy.append(el('span',o.label));if(o.description)copy.append(el('small',o.description));label.append(input,copy);field.append(label);controls.push({node:input,q});
   input.onchange=()=>{if(!enabled)return;if(q.multiSelect)state.ids=input.checked?[...state.ids,o.optionId]:state.ids.filter(x=>x!==o.optionId);else state.ids=input.checked?[o.optionId]:[];refresh()};
  }
  if(q.allowOther){const other=el('input');other.type='text';other.maxLength=2000;other.placeholder='Enter your answer';other.setAttribute('aria-label',q.header||q.question);other.oninput=()=>{state.other=other.value;refresh()};field.append(other);controls.push({node:other,q,other:true})}
  fields.append(field);
 }
 submit.onclick=()=>{const text=composeAnswers(questions,states);if(enabled&&text)onDraft(text)};
 root.append(submit,note);parent.append(root);refresh();return {setEnabled(v){enabled=v;refresh()}};
}
export function renderSuggestions(parent,suggestions,onDraft){
 const root=el('section',null,'agent-interaction agent-suggestions'),buttons=[];root.append(el('strong','Suggested follow-up questions'));
 let enabled=false;
 for(const s of suggestions){const b=button(s.question,'agent-suggestion');b.onclick=()=>{if(enabled)onDraft(s.answerMessage)};b.disabled=true;buttons.push(b);root.append(b)}
 parent.append(root);return {setEnabled(v){enabled=v;for(const b of buttons)b.disabled=!v}};
}
