import {test} from 'node:test';
import assert from 'node:assert/strict';
import {lists,dashboardRows,summary,label} from '../metrics.js';
import {normalize} from '../data.js';

// Synthetic History Inventory chart response shaped like getInventoryForecastPageChart (verified 2026-12-18).
const chart={xAxis:['12/01/2026','12/02/2026','12/03/2026'],sellableOnHandUnits:[10,11,12],openPurchaseOrderQuantity:[300,null,250],woc:[4,4,5],missingXAxis:{openPurchaseOrderQuantity:3}};

test('Open Purchase Order Quantity is a selectable History metric only',()=>{
 assert.ok(lists.History.includes('openPurchaseOrderQuantity'));
 assert.ok(!lists['Real Time'].includes('openPurchaseOrderQuantity'));
 assert.equal(label('openPurchaseOrderQuantity'),'Open Purchase Order Quantity');
});

test('Open PO comes from History Inventory and summarizes as the latest valid value (no summing)',()=>{
 const inv=normalize('History Inventory',chart);
 assert.ok(inv.some(r=>r.key==='openPurchaseOrderQuantity'));
 const rows=dashboardRows('History',{'History Inventory':inv,'History Sales':[{key:'openPurchaseOrderQuantity',label:'x',points:[{time:'12/03/2026',value:999}]}]});
 const row=rows.find(r=>r.key==='openPurchaseOrderQuantity');
 assert.equal(row.source,'History Inventory');
 assert.deepEqual(row.points.map(p=>p.value),[300,null,250]);
 const s=summary(row);
 assert.equal(s.value,250);
 assert.match(s.basis,/Latest valid value/);
});

test('real zero is kept and an all-missing series shows no value',()=>{
 const zero=dashboardRows('History',{'History Inventory':normalize('History Inventory',{...chart,openPurchaseOrderQuantity:[5,0,null]})}).find(r=>r.key==='openPurchaseOrderQuantity');
 assert.equal(summary(zero).value,0);
 const none=dashboardRows('History',{'History Inventory':normalize('History Inventory',{...chart,openPurchaseOrderQuantity:[null,null,null]})}).find(r=>r.key==='openPurchaseOrderQuantity');
 assert.equal(summary(none).value,null);
});
