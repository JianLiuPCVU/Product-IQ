// API time labels are retailer/source-specific. Use UTC only as a wall-clock
// calendar representation (not a timezone conversion).
export const dimensions={D:'Daily',W:'Weekly',M:'Monthly'};
export const defaultGrain=name=>name.startsWith('Realtime')?'H':'D';
const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const pad=n=>String(n).padStart(2,'0');
function iso(y,m,d,h='00',min='00',sec='00',hourly=false){const date=`${y}-${pad(m)}-${pad(d)}`,stamp=`${date}T${h}:${min}:${sec}Z`,n=Date.parse(stamp);if(!Number.isFinite(n)||new Date(n).toISOString().slice(0,10)!==date)throw Error(`Unrecognized response date: ${date}`);return hourly?stamp.slice(0,-1):date}
export function periodTime(value,{order='MDY',grain='D'}={}){const s=String(value).trim();let a;
 if((a=s.match(/^W\d+,\s*(\d{4})\s*\((\d{1,2})\/(\d{1,2})\)$/i)))return iso(a[1],order==='DMY'?a[3]:a[2],order==='DMY'?a[2]:a[3]);
 if((a=s.match(/^W\d+,\s*(\d{1,2})\/(\d{1,2})\/(\d{4})$/i)))return iso(a[3],a[1],a[2]);
 if((a=s.match(/^([A-Za-z]{3})-(\d{4})$/)))return iso(a[2],months.findIndex(m=>m.toLowerCase()===a[1].toLowerCase())+1,1);
 if((a=s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T, ]\s*(\d{2}):(\d{2})(?::(\d{2}))?Z?)?$/)))return iso(a[1],a[2],a[3],a[4],a[5],a[6],grain==='H'&&!!a[4]);
 if((a=s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:[T, ]\s*(\d{2}):(\d{2})(?::(\d{2}))?Z?)?$/)))return iso(a[3],order==='DMY'?a[2]:a[1],order==='DMY'?a[1]:a[2],a[4],a[5],a[6],grain==='H'&&!!a[4]);
 throw Error(`Unrecognized response date: ${s}`);
}
export function bucketStart(time,grain){const d=new Date(time.slice(0,10)+'T00:00:00Z');if(grain==='W')d.setUTCDate(d.getUTCDate()-d.getUTCDay());if(grain==='M')d.setUTCDate(1);return d.toISOString().slice(0,10)}
export function periodAxis(range,grain){const out=[];let d=new Date(bucketStart(range.start,grain)+'T00:00:00Z');while(d.toISOString().slice(0,10)<=range.end){out.push(d.toISOString().slice(0,10));if(grain==='M')d.setUTCMonth(d.getUTCMonth()+1);else d.setUTCDate(d.getUTCDate()+(grain==='W'?7:1))}return out}
export function periodLabel(raw,grain){if(grain==='W')return String(raw).match(/^W\d+/i)?.[0];if(grain==='M')return String(raw).match(/^[A-Za-z]{3}/)?.[0];}
export function parseAxis(axis,{order='MDY',grain='D',range,inferOrder=true}={}){
 // Infer a single date order for the entire response. Weekly starts can
 // precede the selected start date (partial first week), so compare buckets.
 const parse=ord=>{try{return axis.map(raw=>periodTime(raw,{order:ord,grain}))}catch{return null}};
 const primary=parse(order),alternate=inferOrder&&['D','H','W'].includes(grain)?parse(order==='DMY'?'MDY':'DMY'):null;
 const score=a=>{if(!a)return -Infinity;const dates=a.map(t=>t.slice(0,10));
  if(grain==='W'){const start=range?bucketStart(range.start,'W'):null,end=range?bucketStart(range.end,'W'):null;
   return dates.reduce((n,d)=>n+(range&&d>=start&&d<=end?4:0)+(new Date(d+'T00:00:00Z').getUTCDay()===0?1:0),0)}
  return range?dates.filter(t=>t>=range.start&&t<=range.end).length:0};
 const times=score(alternate)>score(primary)?alternate:primary||alternate;if(!times)throw Error('The response contains an unrecognized date.');
 return times.map((time,i)=>({time,...(periodLabel(axis[i],grain)?{axisLabel:periodLabel(axis[i],grain)}:{})}));
}
export function endInventory(rows,sales,range,grain){if(grain==='H')return rows;const axis=new Map();for(const row of sales||[])for(const p of row.points)axis.set(p.time,p.axisLabel);if(!axis.size)for(const time of periodAxis(range,grain))axis.set(time,undefined);
 return rows.map(row=>{const latest=new Map();for(const p of [...row.points].sort((a,b)=>a.time.localeCompare(b.time))){const date=p.time.slice(0,10);if(date<range.start||date>range.end||p.value===null||p.value===undefined||p.value===''||!Number.isFinite(Number(p.value)))continue;latest.set(bucketStart(p.time,grain),p.value)}return {...row,points:[...axis].sort(([a],[b])=>a.localeCompare(b)).map(([time,axisLabel])=>({time,value:latest.get(time)??null,...(axisLabel?{axisLabel}:{})}))}});
}
