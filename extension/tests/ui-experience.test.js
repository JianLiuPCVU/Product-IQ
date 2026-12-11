import {test} from 'node:test';
import assert from 'node:assert/strict';
import {axisTicks} from '../chart.js';
import {walmartPriceState} from '../price-display.js';
const prices=(...values)=>[{key:'salePrice',points:values.map(value=>({value}))}];
const ticks=(count,width,label='11/01')=>axisTicks(Array.from({length:count},()=>label),Array.from({length:count},(_,i)=>8+i*(width-16)/Math.max(1,count-1)),width,s=>s.length*6);
test('seven daily labels fit a normal width chart',()=>assert.equal(ticks(7,320).length,7));
test('long or narrow axis reduces labels without overlap and retains endpoints',()=>{for(const [count,width,label] of [[30,300,'11/01'],[7,200,'11/01'],[168,300,'11/01 12:00']]){const result=ticks(count,width,label);assert.ok(result.length<count);assert.equal(result[0].index,0);assert.equal(result.at(-1).index,count-1);assert.ok(result.every((t,i)=>t.left>=2&&t.right<=width-2&&(!i||t.left>=result[i-1].right+4)))}});
test('single and empty date axes do not duplicate labels',()=>{assert.equal(ticks(1,320).length,1);assert.deepEqual(axisTicks([],[],320,()=>30),[])});
test('complete identical prices collapse, including zero and numeric strings',()=>{assert.deepEqual(walmartPriceState(prices(29.99,'29.99',29.99)),{kind:'stable',value:29.99,missing:0,total:3});assert.equal(walmartPriceState(prices(0,0)).kind,'stable')});
test('changed price or incomplete coverage retains chart',()=>{assert.equal(walmartPriceState(prices(29.99,24.99)).kind,'chart');assert.deepEqual(walmartPriceState(prices(29.99,null,29.99)),{kind:'chart',missing:1,total:3});assert.equal(walmartPriceState(prices(null,29.99,null)).kind,'chart')});
test('empty or invalid price history does not claim stability',()=>{assert.equal(walmartPriceState([]).kind,'empty');assert.equal(walmartPriceState(prices(null,'',undefined,'N/A')).kind,'empty')});

test('bundled font is explicitly assigned to body, not just inherited from root',async()=>{
 const {readFile}=await import('node:fs/promises');
 const css=await readFile(new URL('../panel.css',import.meta.url),'utf8');
 assert.match(css,/--ui-font:"Roboto Flex",/);
 assert.match(css,/\bbody\{[^}]*font-family:var\(--ui-font\)/);
 assert.match(css,/button,input,select,textarea,svg text\{font-family:inherit\}/);
 assert.match(css,/@font-face\{[^}]*assets\/fonts\/RobotoFlex\.woff2/);
});
