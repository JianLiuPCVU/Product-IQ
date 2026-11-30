// Agent reports are declarative data only. Never evaluate code or insert HTML.
export const validReportId=id=>typeof id==='string'&&/^[a-f0-9]{32}$/i.test(id);
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const value=(row,field)=>object(row)&&typeof field==='string'&&Object.hasOwn(row,field)?row[field]:null;
const scalar=x=>typeof x==='string'?x:typeof x==='number'&&Number.isFinite(x)?String(x):'—';
const num=x=>typeof x==='number'&&Number.isFinite(x)?x:null;
export function decodeReport(response){
 if(!object(response)||response.Code!==200)throw Error('Report service did not return success.');
 const d=typeof response.Data==='string'?JSON.parse(response.Data):response.Data;
 if(!object(d)||!object(d.report)||!Array.isArray(d.report.charts)||!Array.isArray(d.data_content))throw Error('Unrecognized report format.');
 if(d.report.charts.length>20||d.data_content.length>30)throw Error('Report exceeds preview limits.');
 return d;
}
export function chartRows(report,chart){
 const id=chart?.dataSource?.blockId,match=typeof id==='string'&&/^data_block_(0|[1-9]\d*)$/.exec(id);
 if(!match)throw Error('Unsupported data block reference.');
 const rows=report.data_content[Number(match[1])];
 if(!Array.isArray(rows)||!rows.every(object))throw Error('Report data block is missing or invalid.');
 return rows;
}
export function formatReportValue(chart,field,row){
 const v=value(row,field);
 if(v==null)return '—';
 const f=Array.isArray(chart?.format?.series)?chart.format.series.find(x=>x?.field===field):null;
 const n=num(v);if(n===null)return scalar(v);
 const precision=Number.isInteger(f?.precision)?Math.max(0,Math.min(8,f.precision)):2;
 const opts={minimumFractionDigits:precision,maximumFractionDigits:precision};
 if(f?.unitType==='currency'){
  const currency=value(row,f.currencyField);
  if(typeof currency==='string'&&/^[A-Z]{3}$/.test(currency)){try{return new Intl.NumberFormat('en-US',{...opts,style:'currency',currency}).format(n)}catch{}}
  return n.toLocaleString('en-US',opts);
 }
 if(f?.unitType==='percent')return (n*(typeof f.scale==='number'&&Number.isFinite(f.scale)?f.scale:1)).toLocaleString('en-US',opts)+'%';
 if(f?.unitType==='ratio')return n.toLocaleString('en-US',opts)+'x';
 return n.toLocaleString('en-US',opts);
}
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
const palette=['#3974df','#d97706','#14916c','#a855b7','#d14f75','#5586a5','#8b8b39','#666d7b'];
const svg=(tag,attrs={})=>{const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v]of Object.entries(attrs))e.setAttribute(k,String(v));return e};
const svgText=(x,y,text,attrs={})=>{const e=svg('text',{x,y,'font-size':12,fill:'#536273',...attrs});e.textContent=text;return e};
const fieldLabel=(chart,field)=>{const f=Array.isArray(chart?.format?.series)?chart.format.series.find(x=>x?.field===field):null;return typeof f?.label==='string'?f.label:field};
function dataTable(chart,rows,fields){
 const wrap=el('div',null,'agent-table-wrap'),table=el('table'),head=el('thead'),body=el('tbody'),hr=el('tr');
 if(!Array.isArray(fields)||!fields.length||fields.length>40||fields.some(f=>typeof f!=='string'))throw Error('Unsupported table fields.');
 for(const f of fields)hr.append(el('th',fieldLabel(chart,f)));head.append(hr);
 for(const row of rows.slice(0,200)){const tr=el('tr');for(const f of fields){const td=el('td',formatReportValue(chart,f,row));if(num(value(row,f))!==null)td.dataset.numeric='true';tr.append(td)}body.append(tr)}
 table.append(head,body);wrap.append(table);
 if(rows.length>200)wrap.append(el('small','Showing first 200 of '+rows.length+' rows.','agent-note'));
 return wrap;
}
function niceAxis(values,cfg){
 const low=Math.min(...values),high=Math.max(...values);
 let min=typeof cfg?.min==='number'&&Number.isFinite(cfg.min)?Math.min(cfg.min,low):Math.min(0,low);
 let max=typeof cfg?.max==='number'&&Number.isFinite(cfg.max)?Math.max(cfg.max,high):Math.max(0,high);
 if(min===max){max=min+1;if(min<0)max=0}
 const raw=(max-min)/4,base=10**Math.floor(Math.log10(raw));
 const step=([1,2,2.5,5,10].find(x=>x*base>=raw)||10)*base;
 min=Math.floor(min/step)*step;max=Math.ceil(max/step)*step;
 if(!Number.isFinite(min)||!Number.isFinite(max)||max<=min)throw Error('Unsupported numeric range.');
 return {min,max};
}
const tickLabel=n=>new Intl.NumberFormat('en-US',{notation:Math.abs(n)>=1000?'compact':'standard',maximumFractionDigits:2}).format(n);
function cartesian(chart,rows){
 const xField=chart.encoding?.x?.field,yFields=chart.encoding?.y;
 if(typeof xField!=='string'||!Array.isArray(yFields)||!yFields.length||yFields.length>6||yFields.some(y=>typeof y?.field!=='string'||![0,1].includes(y.yAxisIndex??0)))throw Error('Unsupported X/Y encoding.');
 if(rows.length>200)throw Error('Chart has more than 200 rows; use the data table in this preview.');
 const axisIds=[...new Set(yFields.map(y=>y.yAxisIndex??0))].sort(),axes=new Map();
 for(const idx of axisIds){
  const values=yFields.filter(y=>(y.yAxisIndex??0)===idx).flatMap(y=>rows.map(r=>num(value(r,y.field)))).filter(v=>v!==null);
  if(!values.length)throw Error('No numeric observations for a chart axis.');
  axes.set(idx,niceAxis(values,chart.axes?.yAxis?.[idx]));
 }
 const dual=axisIds.length>1,W=440,H=232,L=54,R=dual?54:12,T=26,B=36,plotW=W-L-R,plotH=H-T-B;
 const isColumn=chart.chartType==='column'||chart.chartType==='bar';
 const ordered=[...rows],dateAxis=chart.xAxis?.type==='datetime';
 const time=r=>Date.parse(String(value(r,xField))+'');
 if(dateAxis){if(!ordered.every(r=>Number.isFinite(time(r))))throw Error('Invalid datetime value.');ordered.sort((a,b)=>time(a)-time(b))}
 const first=dateAxis?time(ordered[0]):0,last=dateAxis?time(ordered.at(-1)):0;
 const x=(i)=>isColumn?L+(i+.5)*plotW/ordered.length:dateAxis&&last>first?L+(time(ordered[i])-first)/(last-first)*plotW:L+(ordered.length===1?.5:i/(ordered.length-1))*plotW;
 const y=(n,a)=>T+(a.max-n)/(a.max-a.min)*plotH;
 const drawing=svg('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':chart.title||'Agent chart'});
 for(const idx of axisIds){const a=axes.get(idx),opposite=dual&&idx!==axisIds[0],color=yFields.length===1?'#536273':palette[yFields.findIndex(s=>(s.yAxisIndex??0)===idx)%palette.length];
  for(let i=0;i<=4;i++){const v=a.max-(a.max-a.min)*i/4,py=y(v,a);
   if(idx===axisIds[0])drawing.append(svg('line',{x1:L,x2:W-R,y1:py,y2:py,stroke:'#e4e9ef'}));
   drawing.append(svgText(opposite?W-R+5:L-5,py+3,tickLabel(v),{'text-anchor':opposite?'start':'end',fill:color}));
  }
  const name=chart.axes?.yAxis?.[idx]?.title?.text;if(typeof name==='string')drawing.append(svgText(opposite?W-R:L,12,name.slice(0,42),{'text-anchor':opposite?'end':'start',fill:color}));
 }
 const legend=el('div',null,'agent-report-legend');
 yFields.forEach((s,j)=>{
  const color=palette[j%palette.length],a=axes.get(s.yAxisIndex??0),label=typeof s.name==='string'?s.name:fieldLabel(chart,s.field);
  const key=el('span'),swatch=el('i');swatch.style.backgroundColor=color;key.append(swatch,document.createTextNode(label));legend.append(key);
  let path='',pen=false;
  ordered.forEach((r,i)=>{const n=num(value(r,s.field));if(n===null){pen=false;return}const px=x(i),py=y(n,a),title=svg('title');title.textContent=scalar(value(r,xField))+' · '+label+': '+formatReportValue(chart,s.field,r);
   if(isColumn){const group=Math.min(44,plotW/ordered.length*.8),width=group/yFields.length,zero=y(0,a),rect=svg('rect',{x:px-group/2+j*width,y:Math.min(py,zero),width:Math.max(1,width-1),height:Math.max(0,Math.abs(zero-py)),fill:color});rect.append(title);drawing.append(rect)}
   else{path+=(pen?'L':'M')+px+','+py+' ';pen=true;const dot=svg('circle',{cx:px,cy:py,r:2.5,fill:color});dot.append(title);drawing.append(dot)}
  });
  if(!isColumn)drawing.insertBefore(svg('path',{d:path,fill:'none',stroke:color,'stroke-width':1.8,'stroke-linejoin':'round'}),drawing.querySelector('circle'));
 });
 const labelCount=Math.min(5,ordered.length);
 for(let i=0;i<labelCount;i++){const k=labelCount===1?0:Math.round(i*(ordered.length-1)/(labelCount-1));let label=scalar(value(ordered[k],xField));if(/^\d{4}-\d\d-\d\d$/.test(label))label=label.slice(5);drawing.append(svgText(x(k),H-B+18,label.length>16?label.slice(0,15)+'…':label,{'text-anchor':'middle'}))}
 const box=el('div',null,'agent-report-plot');box.append(legend,drawing);return box;
}
function pie(chart,rows){
 const n=chart.encoding?.pie?.name?.field,v=chart.encoding?.pie?.value?.field;
 if(typeof n!=='string'||typeof v!=='string'||rows.length>60)throw Error('Unsupported pie encoding or size.');
 const values=rows.map(r=>num(value(r,v)));if(values.some(x=>x===null||x<0))throw Error('Pie values must be nonnegative numbers.');
 const total=values.reduce((a,b)=>a+b,0);if(!Number.isFinite(total)||total<=0)throw Error('No positive pie data.');
 const box=el('div',null,'agent-report-pie'),drawing=svg('svg',{viewBox:'0 0 220 220',role:'img','aria-label':chart.title||'Agent pie chart'}),legend=el('div',null,'agent-report-pie-legend');
 let angle=-Math.PI/2;const point=a=>[110+92*Math.cos(a),110+92*Math.sin(a)];
 rows.forEach((r,i)=>{const share=values[i]/total,end=angle+share*2*Math.PI,color=palette[i%palette.length],name=scalar(value(r,n)),text=name+' · '+(share*100).toFixed(1)+'% · '+formatReportValue(chart,v,r);
  if(share>0){const a=point(angle),b=point(end),shape=share>=1?svg('circle',{cx:110,cy:110,r:92,fill:color}):svg('path',{d:'M110,110 L'+a.join(',')+' A92,92 0 '+(share>.5?1:0)+',1 '+b.join(',')+' Z',fill:color,stroke:'#fff','stroke-width':1});const title=svg('title');title.textContent=text;shape.append(title);drawing.append(shape)}
  const item=el('span'),dot=el('i');dot.style.backgroundColor=color;item.append(dot,document.createTextNode(text));legend.append(item);angle=end;
 });
 box.append(drawing,legend);return box;
}
export function renderAgentReport(target,data,markdown){
 const root=el('div',null,'agent-report-body');
 if(typeof data.report.summary==='string'){const summary=el('div',null,'agent-answer');markdown(summary,data.report.summary);root.append(summary)}
 for(const chart of data.report.charts){
  const card=el('section',null,'agent-report-chart');card.append(el('strong',typeof chart?.title==='string'?chart.title:'Report chart'));
  try{
   const rows=chartRows(data,chart);
   if(!rows.length)card.append(el('small','No rows returned.','agent-note'));
   else if(chart.chartType==='table')card.append(dataTable(chart,rows,chart.encoding?.table?.columns));
   else{
    let fields=chart.mapping?.fields;
    try{if(['line','column','bar'].includes(chart.chartType))card.append(cartesian(chart,rows));else if(chart.chartType==='pie')card.append(pie(chart,rows));else throw Error('Unsupported chart type: '+scalar(chart.chartType))}
    catch(e){card.append(el('small',e.message,'agent-note'))}
    if(Array.isArray(fields)&&fields.length){const details=el('details');details.append(el('summary','View data'),dataTable(chart,rows,fields));card.append(details)}
   }
   if(typeof chart.insight==='string'){const insight=el('div',null,'agent-answer');markdown(insight,chart.insight);card.append(insight)}
  }catch(e){card.append(el('small',e.message||'Unable to render chart.','agent-note'))}
  root.append(card);
 }
 target.replaceChildren(root);
}
