// Opt-in, in-memory diagnostics only. Never record request URLs, headers,
// outbound prompts, or authentication objects. Incoming payloads may contain
// business data even after best-effort credential redaction.
const sensitive=/^(?:authorization|proxy[-_]?authorization|auth[-_]?token|access[-_]?token|refresh[-_]?token|id[-_]?token|token|bearer|cookie|set[-_]?cookie|password|secret|client[-_]?secret|api[-_]?key|credential[s]?)$/i;
export function redactString(value,secrets=[]){
 let s=value;
 for(const secret of secrets){
  if(typeof secret!=='string'||!secret)continue;
  for(const variant of new Set([secret,encodeURIComponent(secret)]))s=s.split(variant).join('[redacted]');
 }
 return s.replace(/(?:Bearer(?:\s+|%20|\+))[^\s"',<>\\&]+/gi,'Bearer [redacted]')
 .replace(/([?&](?:token|access_token|refresh_token|id_token|api_key|key|signature|sig|code|password|secret)=)[^&#\s"'<>]+/gi,'$1[redacted]')
 .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g,'[redacted JWT]');
}
export function sanitizePayload(value,secrets=[],depth=0){
 if(depth>20)return '[depth limited]';
 if(typeof value==='string')return redactString(value,secrets);
 if(Array.isArray(value))return value.map(v=>sanitizePayload(v,secrets,depth+1));
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[redactString(k,secrets),sensitive.test(k)?'[redacted]':sanitizePayload(v,secrets,depth+1)]));
 return value;
}
export function describeIncoming(raw,{includeText=false,secrets=[]}={}){
 if(typeof raw!=='string')return {type:'non-text frame',payload:'[not recorded]'};
 if(raw.length>250000)return {type:'oversized frame',payload:'[not recorded: '+raw.length+' characters]'};
 let parsed;
 try{parsed=JSON.parse(raw)}catch{return {type:'invalid JSON',payload:'[unparsed frame not recorded]'}}
 if(!parsed||typeof parsed!=='object')return {type:'invalid frame',payload:'[not recorded]'};
 const safe=sanitizePayload(parsed,secrets);
 const type=typeof safe.type==='string'?safe.type:'untyped';
 // Ordinary text chunks are numerous. Keep their envelope and length by
 // default; explicitly opt in to the full text. Preserve other top-level keys.
 if(type==='text'&&!includeText&&typeof safe.content==='string')safe.content='[text omitted: '+safe.content.length+' characters]';
 const formatted=JSON.stringify(safe,null,2);
 return {type,payload:formatted.length>16000?formatted.slice(0,16000)+'\n[truncated]':formatted};
}
export function createDebugBuffer({maxEntries=250,maxChars=400000}={}){
 let entries=[],chars=0,dropped=0;
 return {
  add(type,payload,now=new Date().toISOString()){
   const line='['+now+'] '+type+'\n'+payload;
   entries.push(line);chars+=line.length;
   while(entries.length>maxEntries||chars>maxChars){chars-=entries.shift().length;dropped++}
  },
  clear(){entries=[];chars=0;dropped=0},
  get size(){return entries.length},
  get dropped(){return dropped},
  text(){return (dropped?'[Earlier entries omitted: '+dropped+']\n\n':'')+entries.join('\n\n')}
 };
}

 // Fail closed: debug capture is available only for unpacked development installs.
 // management.getSelf() does not require the management permission.
export async function isDevelopmentInstall(management=globalThis.chrome?.management){
 try{return (await management?.getSelf())?.installType==='development'}catch{return false}
}
