import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeReport,chartRows,formatReportValue,validReportId} from '../agent-report.js';
test('double encoded report and shared block mapping',()=>{
 const d=decodeReport({Code:200,Data:JSON.stringify({report:{charts:[{dataSource:{blockId:'data_block_0'}},{dataSource:{blockId:'data_block_0'}},{dataSource:{blockId:'data_block_1'}}]},data_content:[[{date:'2026-01-01',value:1}],[{day:'Mon',value:2}]]})});
 assert.equal(chartRows(d,d.report.charts[0]),chartRows(d,d.report.charts[1]));
 assert.equal(chartRows(d,d.report.charts[2])[0].value,2);
 assert.throws(()=>chartRows(d,{dataSource:{blockId:'data_block_5'}}));
 assert.throws(()=>decodeReport({Code:401}));
 assert.equal(validReportId('a'.repeat(32)),true);
 assert.equal(validReportId('https://example.test'),false);
});
test('currency, percent scale, ratio, and null are formatted explicitly',()=>{
 const chart={format:{series:[{field:'sales',unitType:'currency',currencyField:'currency_code',precision:2},{field:'acos',unitType:'percent',precision:1,scale:1},{field:'rate',unitType:'percent',precision:1,scale:100},{field:'roas',unitType:'ratio',precision:2}]}};
 const row={sales:1234.5,currency_code:'USD',acos:77.3,rate:.2,roas:1.29};
 assert.equal(formatReportValue(chart,'sales',row),'$1,234.50');
 assert.equal(formatReportValue(chart,'acos',row),'77.3%');
 assert.equal(formatReportValue(chart,'rate',row),'20.0%');
 assert.equal(formatReportValue(chart,'roas',row),'1.29x');
 assert.equal(formatReportValue(chart,'missing',row),'—');
});
