import {test} from 'node:test';
import assert from 'node:assert/strict';
import {performanceScale,performanceAxisLabel,performanceXTicks} from '../chart.js';
test('independent scales encompass all values, have three to five evenly spaced ticks',()=>{
 for(const values of [[10000,16000],[200,206],[699,999],[0,0],[-10,-5],[-1,1],[0,.00002],[1e9,1e9+1],[3,3],[99.9,100]]){
  const s=performanceScale(values);assert.ok(s.min<=Math.min(...values)&&s.max>=Math.max(...values));assert.ok(s.max>s.min);assert.ok(s.ticks.length>=3&&s.ticks.length<=5);assert.ok(s.ticks.every((v,i)=>i<2||Math.abs(s.ticks[i-2]+v-2*s.ticks[i-1])<=Math.max(1,Math.abs(s.max))*1e-10));if(Math.min(...values)>=0)assert.ok(s.min>=0);
  assert.equal(new Set(s.ticks.map(x=>performanceAxisLabel(x))).size,s.ticks.length);
 }
});
test('axis labels compact large values and preserve percent and signs',()=>{assert.equal(performanceAxisLabel(12500,'money'),'12.5K');assert.equal(performanceAxisLabel(-2500000),'−2.5M'.replace('−','-'));assert.equal(performanceAxisLabel(12.5,'percent'),'12.5%');assert.equal(performanceAxisLabel(1e9),'1B');assert.equal(performanceAxisLabel(.05),'0.05');});
test('date labels prefer horizontal if all fit',()=>{const r=performanceXTicks(['11/1','11/2','11/3'],[40,140,240],280,s=>s.length*6);assert.equal(r.angle,0);assert.equal(r.ticks.length,3)});
test('long date labels rotate if it allows more labels without overlap',()=>{const labels=Array.from({length:7},(_,i)=>`11/${i+10} 08:00`);const r=performanceXTicks(labels,labels.map((_,i)=>35+i*61),440,s=>s.length*6);assert.ok(r.angle>0);assert.equal(r.ticks.length,7);assert.ok(r.ticks.every((t,i)=>!i||t.left>=r.ticks[i-1].right+4))});
test('very narrow time axis skips labels rather than overlapping',()=>{const labels=Array.from({length:30},(_,i)=>`11/${i+1}`);const r=performanceXTicks(labels,labels.map((_,i)=>40+i*100/29),210,s=>s.length*6);assert.ok(r.ticks.length<30);assert.equal(r.ticks[0].index,0);assert.equal(r.ticks.at(-1).index,29);assert.ok(r.ticks.every((t,i)=>!i||t.left>=r.ticks[i-1].right+4))});

test('small negative revenue does not force a symmetric axis',()=>{
 for(const v of [-.01,-1,-5]){const s=performanceScale([v,0,300]);assert.ok(s.min<=v&&s.max>=300);assert.ok(s.min>=-75);assert.ok(s.max<=400);}
});
test('small positive values do not force a symmetric axis for negative data',()=>{const s=performanceScale([-300,0,1]);assert.ok(s.max>=1&&s.max<=75);assert.ok(s.min<=-300&&s.min>=-400)});
test('one-sided and mixed signs stay within valid bounds across scales',()=>{
 for(const magnitude of [1e-8,.01,1,1000,1e9])for(const [a,b] of [[0,1],[1,1.001],[-1,0],[-1,-.8],[-.001,1],[-1,.001],[-1,1],[-.7,.3]]){
  const values=[a*magnitude,b*magnitude],s=performanceScale(values);assert.ok(s.min<=values[0]&&s.max>=values[1]);assert.ok(s.max>s.min);assert.ok(s.ticks.length>=3&&s.ticks.length<=5);if(a>=0)assert.ok(s.min>=0);if(b<=0)assert.ok(s.max<=0);assert.ok(s.ticks[0]<=s.max);assert.ok(s.ticks.at(-1)>=s.min);assert.ok(s.ticks.every((v,i)=>i===0||v<s.ticks[i-1]));
 }
});


test('screenshot-like revenue: tiny negative never adds a full negative interval',()=>{
 for(const min of [-.01,-1,-5,-10,-20,-30]){
  const s=performanceScale([min,0,275]);assert.ok(s.min<=min&&s.min>=min*1.051);assert.ok(s.max>=275);assert.ok(s.ticks.includes(0));assert.ok(s.ticks.every(t=>t>=0));assert.ok(-s.min/(s.max-s.min)<.11);
 }
});
test('minor positive extent is preserved symmetrically without a full extra interval',()=>{
 const s=performanceScale([-275,0,.01]);assert.ok(s.max>=.01&&s.max<=.01051);assert.ok(s.min<=-275);assert.ok(s.ticks.includes(0));assert.ok(s.ticks.every(t=>t<=0));
});
test('substantial negative observations remain on a labeled mixed-sign scale',()=>{
 const s=performanceScale([-160,0,275]);assert.ok(s.min<=-160&&s.max>=275);assert.ok(s.ticks.some(v=>v<0));assert.ok(s.ticks.some(v=>v>0));
});
