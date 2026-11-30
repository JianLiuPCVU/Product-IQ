import {numeric} from './metrics.js';

// Walmart's table adapter provides one point per selected calendar day,
// including null points for days with missing data. Do not infer stability
// from a subset of the requested dates.
export function walmartPriceState(rows){
 const points=rows.find(r=>r.key==='salePrice')?.points||[];
 const values=points.map(p=>numeric(p.value));
 const valid=values.filter(v=>v!==null);
 const missing=values.length-valid.length;
 if(!valid.length)return {kind:'empty',missing,total:values.length};
 if(!missing&&valid.every(v=>v===valid[0]))return {kind:'stable',value:valid[0],missing,total:values.length};
 return {kind:'chart',missing,total:values.length};
}
