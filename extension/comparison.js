import {numeric} from './metrics.js';
const DAY=86400000;
const date=n=>new Date(n).toISOString().slice(0,10);
const stamp=s=>Date.parse(s+'T00:00:00Z');
export function previousYear(s){const d=new Date(stamp(s)),y=d.getUTCFullYear()-1,m=d.getUTCMonth();return date(Date.UTC(y,m,Math.min(d.getUTCDate(),new Date(Date.UTC(y,m+1,0)).getUTCDate())))}
export function comparisonRange(range,mode){if(mode==='YoY')return {start:previousYear(range.start),end:previousYear(range.end)};if(mode==='PoP'){const start=stamp(range.start),end=stamp(range.end),length=end-start+DAY;return {start:date(start-length),end:date(start-DAY)}}return null}
export const supportsComparison=name=>['Realtime Sales','History Sales','Target Sales','Walmart History'].includes(name);
export function comparisonFields(range,mode){const r=comparisonRange(range,mode);return r?{compareStartDate:r.start,compareEndDate:r.end}:{};}
// Amazon can return two equally short positional series against a longer xAxis.
 // Mirror the current-series normalization: preserve the prefix and leave the
 // unreturned suffix null. Other contracts retain strict length validation.
export function pairedPoints(axis,values,currentValues){if(!Array.isArray(values)||!values.length)return [];const exact=values.length===axis.length,shortPair=Array.isArray(currentValues)&&values.length===currentValues.length&&values.length<axis.length;if(!exact&&!shortPair)return [];return axis.map((p,i)=>({...p,value:values[i]??null}))}
export function comparisonRows(rows){return (rows||[]).filter(r=>Array.isArray(r.comparePoints)).map(r=>({...r,points:r.comparePoints}))}
export function delta(current,previous,type){const a=numeric(current),b=numeric(previous);if(a===null||b===null)return null;if(type==='percent')return {value:a-b,unit:'pp'};if(b===0)return null;return {value:(a-b)/Math.abs(b)*100,unit:'%'}}
export function deltaText(d){if(!d)return '—';const v=Number(d.value.toFixed(2));return `${v>0?'+':v<0?'−':''}${Math.abs(v).toLocaleString('en-US',{maximumFractionDigits:2})}${d.unit==='pp'?' pp':'%'}`}
