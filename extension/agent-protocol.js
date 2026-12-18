// Pacvue Agent protocol. US verified in the extension console; EU endpoint, region value and headers taken from the
// Pacvue EU website (2026-12-18) and token auth verified on EU GetSessionId. CN is not verified and stays disabled.
import {validReportId} from './agent-report.js';
import {normalizeQuestions,normalizeSuggestions} from './agent-interactions.js';
export const AGENT_REGIONS = Object.freeze({
  US: Object.freeze({base:'https://api.pacvue.com/chatgpt-plugin/', socket:'wss://api.pacvue.com/chatgpt-plugin/', region:'us'}),
  EU: Object.freeze({base:'https://api-eu.pacvue.com/chatgpt-plugin/', socket:'wss://api-eu.pacvue.com/chatgpt-plugin/', region:'eu'})
});
export const AGENT_BASE = AGENT_REGIONS.US.base;
export function agentRegion(platform) { return Object.hasOwn(AGENT_REGIONS, platform) ? AGENT_REGIONS[platform] : null; }
function requireRegion(platform) { const r=agentRegion(platform); if (!r) throw Error('Pacvue Agent is not available for this server region.'); return r; }
export function agentBase(platform) { return requireRegion(platform).base; }
export function sessionIdFromText(raw) {
  const id = raw.trim();
  if (!/^[1-9][0-9]*$/.test(id)) throw Error('Invalid Agent session ID.');
  return id;
}
export function chatPayload(id, content) {
  // Preserve the server's integer literal without a lossy JS Number conversion.
  const session = sessionIdFromText(id);
  return '{"SessionId":'+session+','+JSON.stringify({
    MessageType:'Chat', Messages:[{Role:'user',Content:content}]
  }).slice(1);
}
export function productPrompt(question, product, range) {
  if (!product) return question;
  const names={amazon:'Amazon',walmart:'Walmart',target:'Target'};
  const ids={amazon:'ASIN',walmart:'Walmart Product ID',target:'TCIN'};
  if (!names[product.retailer]) return question;
  return question+'\n\nCurrent browser product (reference context; follow the user’s explicit request if different):\nRetailer: '+names[product.retailer]+'\nMarket: '+product.countryCode+'\n'+ids[product.retailer]+': '+product.id+(range?'\nProduct IQ selected date range: '+range.start+' to '+range.end:'');
}
export function agentSocketUrl(token, tz, platform) {
  const r=requireRegion(platform);
  return r.socket+'api/agent/paclawInsight?token='+encodeURIComponent('Bearer '+token)+'&productLine=commerce&region='+r.region+'&timeZone='+encodeURIComponent(tz);
}
export function agentHeaders(token,tz,clientId,platform) {
  const r=requireRegion(platform);
  return {Authorization:'Bearer '+token,Region:r.region,productline:'commerce',timeZone:tz,
    'Web-Client-Id':clientId,language:'EN',currency:'US',dateFormat:'0','Commerce-Date-Format':'2',webfrom:'1'};
}
export function parseAgentEvent(raw, session) {
  const m=JSON.parse(raw);
  if (!m || typeof m!=='object') throw Error('Invalid Agent message.');
  const id=m.sessionId??m.SessionId;
  if (id!=null && (typeof id!=='string'||id!==session)) throw Error('Agent session mismatch. Start a new chat.');
  if (m.type==='end') return {kind:'end',completed:m.turn_status==='completed',status:m.turn_status};
  // Empty brand-context progress envelope observed in the service.
  // Ignore this exact metadata event, not arbitrary custom/action messages.
  if (m.type==='text' && m.content==='' && m.custom && typeof m.custom==='object' && !Array.isArray(m.custom)
      && m.custom.name==='enterprise.step.brand_context'
      && !m.generated_sql && !m.ask_user_question && !m.followup_suggestions && !m.report_data_id && !m.report_plan)
    return {kind:'ignore'};
  if (m.custom||m.type==='CUSTOM'||m.generated_sql||m.type==='action') return {kind:'unsupported',type:m.type};
  if(m.type==='text'&&(m.ask_user_question||m.followup_suggestions)){
    const questions=m.ask_user_question?normalizeQuestions(m.ask_user_question):null,suggestions=m.followup_suggestions?normalizeSuggestions(m.followup_suggestions):null;
    if((m.ask_user_question&&!questions)||(m.followup_suggestions&&!suggestions)||m.report_data_id||m.report_plan)return {kind:'unsupported',type:m.type};
    return {kind:'interaction',questions,suggestions,content:typeof m.content==='string'?m.content:''};
  }
  if (m.type==='text'&&validReportId(m.report_data_id)) return {kind:'report',id:m.report_data_id,content:typeof m.content==='string'?m.content:''};
  if (m.type==='text'&&m.report_plan===true&&!m.report_data_id) return {kind:'report_plan',content:typeof m.content==='string'?m.content:''};
  if (m.report_data_id||m.report_plan) return {kind:'unsupported',type:m.type};
  if (m.type==='step'&&m.content&&typeof m.content==='object') return {kind:'step',content:m.content};
  if (m.type==='text'&&typeof m.content==='string'&&m.content!=='[DONE]') return {kind:'text',content:m.content};
  if (m.content==='[DONE]'||m.type==='feature_ins_followup') return {kind:'ignore'};
  return {kind:'unsupported',type:m.type};
}
