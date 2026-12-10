import {numeric,timeValue,colors} from './metrics.js';

const TIP_MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
// Tooltip dates: H 12/06/2026 06:00 · D 12/06/2026 · W Week of 12/06/2026 · M Dec 2026
function tipTime(s,grain){return String(s).replace(/(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::\d{2})?)?/g,(_,y,m,d,hh,mm)=>{if(grain==='M')return `${TIP_MONTHS[m-1]} ${y}`;const date=`${m}/${d}/${y}`;if(grain==='W')return `Week of ${date}`;return hh&&grain==='H'?`${date} ${hh}:${mm}`:date})}
// Choose evenly spaced labels without overlap, preserving the first and last
// observations whenever space permits. Positions remain the original time axis.
export function axisTicks(labels,positions,width,measure){
 if(!labels.length)return [];
 const gap=4,edge=2;
 const ticks=labels.map((label,i)=>{const size=measure(label);const x=Math.max(edge+size/2,Math.min(width-edge-size/2,positions[i]));return {label,x,left:x-size/2,right:x+size/2,index:i}});
 if(ticks.length===1)return ticks;
 const maxSize=Math.max(...ticks.map(t=>t.right-t.left));
 const limit=Math.min(ticks.length,Math.max(2,Math.floor((width-2*edge)/(maxSize+gap))+1));
 for(let count=limit;count>=2;count--){const selected=Array.from({length:count},(_,i)=>ticks[Math.round(i*(ticks.length-1)/(count-1))]);if(selected.every((t,i)=>i===0||t.left>=selected[i-1].right+gap))return selected}
 return [ticks.at(-1)];
}
// Select a tight, independent scale with 3–5 readable ticks. For mixed-sign
// data a half-step offset is allowed: tiny refunds need not consume half the
// chart just to put zero at a tick. Zero is drawn at its actual position.
export function performanceScale(values){
 const min=Math.min(...values),max=Math.max(...values),magnitude=Math.max(Math.abs(min),Math.abs(max));
 // A tiny opposite-sign observation must not force a whole extra tick
 // interval. Keep its actual extent, independent of the dominant ticks.
 // The true zero position and every original data point remain unchanged.
 if(min<0&&max>0&&Math.min(-min,max)<=.2*magnitude){
  const positive=max>=-min;
  const main=positive?performanceScale([0,max]):performanceScale([min,0]);
  const low=positive?min*1.05:main.min,high=positive?main.max:max*1.05;
  const minorFraction=(positive?-low:high)/(high-low);
  let ticks=main.ticks;
  // Only label a separate minor-side boundary when it is far enough from
  // zero to be readable, and never exceed the five-tick budget.
  if(minorFraction>=.13&&ticks.length<5)ticks=positive?[...ticks,low]:[high,...ticks];
  return {min:low,max:high,ticks};
 }
 const span=Math.max(max-min,magnitude*.02)||2;
 const pad=span*.08+(span-(max-min))/2;
 const lo=min>=0?Math.max(0,min-pad):min-pad;
 const hi=max<=0&&min<0?Math.min(0,max+pad):max+pad;
 const range=hi-lo, power=Math.floor(Math.log10(range/3||1));
 const mixed=min<0&&max>0;
 let best=null;
 for(let e=power-1;e<=power+2;e++)for(const factor of [1,2,2.5,5]){
  const step=factor*10**e;
  for(const offset of mixed?[0,.5]:[0]){
   const lowIndex=Math.floor(lo/step-offset+1e-10),highIndex=Math.ceil(hi/step-offset-1e-10);
   const intervals=highIndex-lowIndex;
   if(intervals<2||intervals>4)continue;
   const ticks=Array.from({length:intervals+1},(_,i)=>Number(((highIndex-i+offset)*step).toPrecision(12)));
   const top=ticks[0],bottom=ticks.at(-1);
   if(bottom>min||top<max||(min>=0&&bottom<0)||(max<=0&&min<0&&top>0))continue;
   // Prefer a compact range over a fixed tick count. Favor zero-aligned
   // ticks only when the additional empty space is negligible.
   const score=(top-bottom)/range+Math.abs(ticks.length-4)*.025+(offset?.02:0);
   if(!best||score<best.score)best={min:bottom,max:top,ticks,score};
  }
 }
 if(best)return {min:best.min,max:best.max,ticks:best.ticks};
 return {min:lo,max:hi,ticks:[hi,(hi+lo)/2,lo]};
}
export function performanceAxisLabel(value,type){
 const n=Number(value.toPrecision(12)),a=Math.abs(n);
 const suffix=type==='percent'?'%':'';
 if(a>0&&(a<.001||a>=1e12))return `${n.toExponential(2)}${suffix}`;
 if(type!=='percent'&&a>=1000){const scale=a>=1e9?1e9:a>=1e6?1e6:1e3;return `${Number((n/scale).toFixed(2))}${scale===1e9?'B':scale===1e6?'M':'K'}`}
 return `${n.toLocaleString('en-US',{maximumFractionDigits:a<1?6:2})}${suffix}`;
}
export function performanceXTicks(labels,positions,width,measure,fontSize=12){
 const horizontal=axisTicks(labels,positions,width,measure);
 if(horizontal.length===labels.length)return {angle:0,ticks:horizontal};
 let best={angle:0,ticks:horizontal};
 for(const angle of [30,45]){
  const r=angle*Math.PI/180;
  const ticks=axisTicks(labels,positions,width,t=>measure(t)*Math.cos(r)+fontSize*Math.sin(r));
  // Only rotate when the added labels are worth the extra vertical space.
  if(ticks.length>best.ticks.length&&(ticks.length>=horizontal.length+2||ticks.length===labels.length))best={angle,ticks};
 }
 return best;
}
const NS='http://www.w3.org/2000/svg';
function svg(tag,attrs={}){const e=document.createElementNS(NS,tag);for(const [k,v]of Object.entries(attrs))e.setAttribute(k,v);return e}
export function chart(container,rows,{formatValue,onHover=()=>{},price=false,legend:showLegend=true,visibleKeys=null,onLegendToggle=()=>{},grain=null,compare='None'}={}){
 container.replaceChildren();const pointSets=r=>[r.points,...(!price&&compare!=='None'?[r.comparePoints||[]]:[])];const available=rows.filter(r=>pointSets(r).flat().some(p=>numeric(p.value)!==null));const series=available.filter(r=>!price||visibleKeys===null||visibleKeys.includes(r.key));
 const layout=document.createElement('div');layout.className=price&&showLegend?'price-layout':'plot-layout';const plot=document.createElement('div');plot.className='plot-canvas';layout.append(plot);const legend=document.createElement('div');legend.className='seller-list';
 if(price&&showLegend){for(const [i,r]of available.entries()){const item=document.createElement('button');item.type='button';const active=visibleKeys===null||visibleKeys.includes(r.key);item.setAttribute('aria-pressed',String(active));item.className=active?'seller-legend active':'seller-legend';if(/^Amazon\.com$/i.test(r.label.trim())&&active)item.style.color='#ff9900';item.title=r.label;item.setAttribute('aria-label',r.label);const dot=document.createElement('span');dot.className='legend-dot';dot.style.background=r.color||colors[i%3];const text=document.createElement('span');text.className='seller-name';text.textContent=r.label;item.append(dot,text);item.onclick=()=>onLegendToggle(r.key);legend.append(item)}layout.append(legend)}container.append(layout);
 const tip=document.createElement('div');tip.className='chart-tooltip';tip.hidden=true;container.append(tip);
 if(!series.length){const p=document.createElement('p');p.className='empty';p.textContent=available.length?'Select a seller or metric to view its trend.':'No data for the selected metrics.';plot.append(p);return}
 const measured=plot.getBoundingClientRect?.().width;const W=Math.max(120,measured|| (price?240:360)),T=10;let H=156,R=8,B=26;
 const fontSize=!price&&W<240?10:12;const ctx=document.createElement('canvas').getContext('2d');if(ctx)ctx.font=`${fontSize}px ${getComputedStyle(plot).fontFamily}`;
 const measure=text=>ctx?ctx.measureText(String(text)).width:String(text).length*6.5;
 const allTimes=[...new Set(series.flatMap(r=>pointSets(r).flat().map(p=>p.time)))].sort((a,b)=>(timeValue(a)||0)-(timeValue(b)||0));const values=allTimes.map(timeValue),valid=values.every(v=>v!==null),lo=valid?Math.min(...values):0,hi=valid?Math.max(...values):Math.max(1,allTimes.length-1);
 const shared=price?series.flatMap(r=>r.points.map(p=>numeric(p.value))).filter(v=>v!==null):null;let sharedMin=shared?Math.min(...shared):0,sharedMax=shared?Math.max(...shared):1;
 if(price){const pad=(sharedMax-sharedMin||Math.abs(sharedMax)*.05||1)*.08;sharedMin=Math.max(0,sharedMin-pad);sharedMax+=pad}
 const axisValues=price?Array.from({length:4},(_,i)=>formatValue(sharedMax-i*(sharedMax-sharedMin)/3,series[0])):[];
 const scales=price?[]:series.map((r,i)=>{
  const scale=performanceScale(pointSets(r).flat().map(p=>numeric(p.value)).filter(v=>v!==null));
  let labels=scale.ticks.map(v=>performanceAxisLabel(v,r.type));
  if(new Set(labels).size!==labels.length)labels=scale.ticks.map(v=>`${Number(v.toPrecision(10))}${r.type==='percent'?'%':''}`);
  return {...scale,labels,color:r.color||colors[i%3],width:Math.ceil(Math.max(...labels.map(measure)))+8};
 });
 const L=price?Math.max(48,Math.min(W-55,Math.ceil(Math.max(...axisValues.map(measure)))+10)):scales[0].width+2;
 if(!price)R=scales.slice(1).reduce((sum,a)=>sum+a.width,2);
 const plotRight=Math.max(L+1,W-R);
 const pos=t=>!price&&allTimes.length===1?(L+plotRight)/2:L+((valid?timeValue(t):allTimes.indexOf(t))-lo)/(hi-lo||1)*(plotRight-L);
 const axisLabels=new Map(series.flatMap(r=>pointSets(r).flat().filter(p=>p.axisLabel).map(p=>[p.time,p.axisLabel])));
 const shortTime=t=>{if(!price&&axisLabels.has(t))return axisLabels.get(t);const n=timeValue(t);if(n===null)return String(t);const d=new Date(n);if(!price&&grain==='M')return d.toLocaleString('en-US',{month:'short',timeZone:'UTC'});const m=String(d.getUTCMonth()+1),day=String(d.getUTCDate());return `${price?m.padStart(2,'0'):m}/${price?day.padStart(2,'0'):day}${String(t).includes(':')?' '+String(d.getUTCHours()).padStart(2,'0')+':'+String(d.getUTCMinutes()).padStart(2,'0'):''}`};
 const labels=allTimes.map(shortTime),positions=allTimes.map(pos);
 const xAxis=price?{angle:0,ticks:axisTicks(labels,positions,W,measure)}:performanceXTicks(labels,positions,W,measure,fontSize);
 if(!price){
  const r=xAxis.angle*Math.PI/180;
  B=xAxis.angle?Math.ceil(Math.max(...xAxis.ticks.map(t=>measure(t.label)*Math.sin(r)+fontSize*Math.cos(r)))+12):26;
  H=(series.length===3?180:156)+Math.max(0,B-26);
  layout.style.height=`${H}px`;
 }
 const drawing=svg('svg',{viewBox:`0 0 ${W} ${H}`,role:'img','aria-label':price?'Seller prices with a shared price axis':'Performance trends with independent scales',tabindex:'0'});
 if(!price)drawing.style.height=`${H}px`;
 const plotHeight=H-T-B;
 if(price){
  for(let i=0;i<4;i++){
   const y=T+i*plotHeight/3;
   drawing.append(svg('line',{x1:L,x2:plotRight,y1:y,y2:y,stroke:'#edf0f3','stroke-width':1}));
   const t=svg('text',{x:L-6,y:y+3,'text-anchor':'end',fill:'#515d6b','font-size':fontSize});t.textContent=axisValues[i];drawing.append(t);
  }
 }else{
  const scaleY=(a,v)=>T+(a.max-v)/(a.max-a.min)*plotHeight;
  // Only the primary scale drives the neutral grid; secondary scales may
  // have different tick counts and must use their own true y positions.
  for(const v of scales[0].ticks){const y=scaleY(scales[0],v);drawing.append(svg('line',{x1:L,x2:plotRight,y1:y,y2:y,stroke:'#edf0f3','stroke-width':1}));}
  let rightX=plotRight;
  scales.forEach((a,j)=>{
   const x=j===0?L-5:rightX+5;
   if(a.min<0&&a.max>0){const y=scaleY(a,0);drawing.append(svg('line',{x1:L,x2:plotRight,y1:y,y2:y,stroke:a.color,'stroke-width':1,'stroke-opacity':.5,'stroke-dasharray':'3 3',class:'zero-axis-line','data-axis':j}));}
   a.ticks.forEach((v,i)=>{
    const y=scaleY(a,v);
    const t=svg('text',{x,y:y+3,'text-anchor':j===0?'end':'start',fill:a.color,'font-size':fontSize,class:'y-axis-label','data-axis':j});t.textContent=a.labels[i];drawing.append(t);
   });
   if(j>0)rightX+=a.width;
  });
 }
 const markers=[];series.forEach((r,i)=>{const min=price?sharedMin:scales[i].min,max=price?sharedMax:scales[i].max;const yValue=n=>T+(max-n)/(max-min||1)*(H-T-B);const color=r.color||colors[i%3];
 for(const [j,points] of pointSets(r).entries()){const comparison=j===1;if(comparison&&!points.some(p=>numeric(p.value)!==null))continue;const byTime=new Map(points.map(p=>[p.time,p]));const ordered=price?[...points].sort((a,b)=>(timeValue(a.time)||0)-(timeValue(b.time)||0)):allTimes.map(time=>byTime.get(time)||{time,value:null});let d='',pen=false;for(const p of ordered){const n=numeric(p.value);if(n===null){pen=false;continue}d+=`${pen?'L':'M'}${pos(p.time)},${yValue(n)} `;pen=true}drawing.append(svg('path',{d,fill:'none',stroke:color,'stroke-width':1.45,'stroke-linejoin':'round','stroke-linecap':'round','vector-effect':'non-scaling-stroke',...(comparison?{'stroke-dasharray':'5 4','stroke-opacity':.8,class:'comparison-line'}:{class:'current-line'})}));for(const [k,p] of ordered.entries()){if(numeric(p.value)!==null&&numeric(ordered[k-1]?.value)===null&&numeric(ordered[k+1]?.value)===null)drawing.append(svg('circle',{cx:pos(p.time),cy:yValue(numeric(p.value)),r:2.2,fill:comparison?'white':color,stroke:color}))}const marker=svg('circle',{r:3,fill:comparison?'white':color,stroke:comparison?color:'#fff','stroke-width':1.2,visibility:'hidden'});drawing.append(marker);markers.push({marker,row:r,yValue,points,comparison,color});}
 });
 for(const tick of xAxis.ticks){
  const y=xAxis.angle?H-B/2+2:H-5;
  const t=svg('text',{x:tick.x,y,'text-anchor':'middle',fill:'#515d6b','font-size':fontSize,class:'x-axis-label'});
  if(xAxis.angle){t.setAttribute('dominant-baseline','central');t.setAttribute('transform',`rotate(-${xAxis.angle} ${tick.x} ${y})`)}
  t.textContent=tick.label;drawing.append(t);
 }
 const cursor=svg('line',{x1:0,x2:0,y1:T,y2:H-B,stroke:'#7c8795','stroke-width':.8,'stroke-dasharray':'3 3',visibility:'hidden'});drawing.append(cursor);let activeIndex=allTimes.length-1;
 function inspect(idx){const time=allTimes[idx];cursor.setAttribute('x1',pos(time));cursor.setAttribute('x2',pos(time));cursor.setAttribute('visibility','visible');tip.hidden=false;tip.replaceChildren();const title=document.createElement('strong');const g=price?'D':grain;title.textContent=grain==='W'&&axisLabels.has(time)?`${axisLabels.get(time)} · ${tipTime(time,g)}`:tipTime(time,g);tip.append(title);for(const {marker,row:r,yValue,points,comparison,color}of markers){const p=points.find(p=>p.time===time),n=numeric(p?.value);marker.setAttribute('visibility',n===null?'hidden':'visible');if(n!==null){marker.setAttribute('cx',pos(time));marker.setAttribute('cy',yValue(n))}const line=document.createElement('small');line.textContent=`${r.label}${comparison?` (${compare}${p?.compareTime?` · ${tipTime(p.compareTime,g)}`:''})`:compare!=='None'&&!price?' (Current)':''}: ${formatValue(p?.value,r)}`;const dot=document.createElement('i');dot.className='tip-dot'+(comparison?' hollow':'');dot.style.setProperty('--dot',color);line.prepend(dot);tip.append(line);if(!comparison&&!price&&compare!=='None'&&!r.comparePoints?.some(p=>numeric(p.value)!==null)){const note=document.createElement('small');note.textContent=r.compareSupported?`${compare}: No comparison data`:'Comparison not available';tip.append(note)}}onHover(time)}
 function clear(){cursor.setAttribute('visibility','hidden');markers.forEach(m=>m.marker.setAttribute('visibility','hidden'));tip.hidden=true;onHover(null)}
 drawing.addEventListener('pointermove',e=>{const b=drawing.getBoundingClientRect(),x=(e.clientX-b.left)/b.width*W;let closest=0;allTimes.forEach((t,i)=>{if(Math.abs(pos(t)-x)<Math.abs(pos(allTimes[closest])-x))closest=i});activeIndex=closest;inspect(closest)});drawing.addEventListener('pointerleave',clear);drawing.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();activeIndex=Math.max(0,Math.min(allTimes.length-1,activeIndex+(e.key==='ArrowLeft'?-1:1)));inspect(activeIndex)}});drawing.addEventListener('blur',clear);plot.append(drawing);
 if(!price&&compare!=='None'&&series.some(r=>r.comparePoints?.some(p=>numeric(p.value)!==null))){const key=document.createElement('div');key.className='comparison-legend';for(const [i,label] of ['Current',compare].entries()){const item=document.createElement('span'),line=document.createElement('i');if(i)line.className='dashed';item.append(line,document.createTextNode(label));key.append(item)}container.append(key)}
}
