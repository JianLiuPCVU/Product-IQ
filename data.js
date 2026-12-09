import {comparisonFields,pairedPoints,supportsComparison} from './comparison.js';
import {dimensions,defaultGrain,parseAxis} from './periods.js';
import {endpoints} from './endpoints.js';
export function day(offset=0){const d=new Date();d.setDate(d.getDate()+offset);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
function validDay(s){const d=new Date(s+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s}
export function validateRange(start,end){if(!/^\d{4}-\d{2}-\d{2}$/.test(start)||!/^\d{4}-\d{2}-\d{2}$/.test(end)||!validDay(start)||!validDay(end)||start>end||end>day())throw Error('Choose a valid date range ending today or earlier.');}
export function buildRequest(name,product,range,timeZone,grain=defaultGrain(name),compare='None'){validateRange(range.start,range.end);const definition=endpoints[name];if(!definition)throw Error('Unknown data source');const body=structuredClone(definition.body);Object.assign(body,{startDate:range.start,endDate:range.end,uniqueTimeZone:timeZone});if('searchKeys' in body)body.searchKeys=[product.asin];if(body.productValue)body.productValue.searchKeys=[product.asin];
// Marketplace filter names differ between the supplied API contracts.
if('markets' in body)body.markets=[product.countryCode];if('market' in body)body.market=[product.countryCode];
if(name==='Price Tracker')Object.assign(body,{asin:product.asin,countryCode:product.countryCode,date:[range.start,range.end],moneySymbol:product.countryCode==='US'?'$':''});
if(name==='History Sales')body.snsClientDate=day();
if('dateFilterMode' in body)body.dateFilterMode='Custom';
if(name==='Realtime Sales'){body.tabPosition=grain;body.hourlyType=grain==='H'?'Trend':'';}
if(name==='History Sales')body.tabPosition=grain;
if(name==='History Inventory')body.dimension=dimensions[grain];
if(compare!=='None'&&supportsComparison(name)){Object.assign(body,comparisonFields(range,compare),{isCompareCustom:compare==='PoP',onlyCompareSummaryData:false});if(name==='History Sales')body.isShowCompare=true;if(name==='Realtime Sales'&&grain!=='H')body.dimension='Period';}
return {path:definition.path,body}}
export function normalize(name,data,options){if(!data||typeof data!=='object'||!Array.isArray(data.xAxis))throw Error('Unrecognized response: missing time axis.');const axis=data.xAxis;
if(name==='Price Tracker'){if(!Array.isArray(data.dataList))throw Error('Unrecognized seller response.');return data.dataList.map(s=>({key:s.sellerId,label:s.seller||s.sellerId,points:axis.map((time,i)=>({time,value:s.priceChangeData?.[i]??null})),price:s.price,buybox:s.bugBoxRate}));}
const normalized=options?parseAxis(axis,{...options,order:name==='History Inventory'?'MDY':'DMY'}):axis.map(time=>({time}));
return Object.entries(data).filter(([key,v])=>key!=='xAxis'&&(Array.isArray(v)||Array.isArray(v?.periodData))).map(([key,v])=>({key,label:key,points:normalized.map((point,i)=>({...point,value:(Array.isArray(v)?v:v.periodData)[i]??null})),...(options?.compare&&options.compare!=='None'&&supportsComparison(name)&&data.showCompare===true?{comparePoints:pairedPoints(normalized,v?.compareData,v?.periodData)}:{})}));}
export async function fetchSource(api,name,product,range,timeZone,signal,grain=defaultGrain(name),compare='None'){const {path,body}=buildRequest(name,product,range,timeZone,grain,compare);const result=await ((['History Inventory','Realtime Inventory','History Sales','Realtime Sales'].includes(name))?api.requestMarketPerformance(path,body,signal):api.request(path,body,signal));return normalize(name,result,{grain,range,compare});}

export function buildDetailRequest(product,range,timeZone){validateRange(range.start,range.end);return {asin:product.asin,asins:product.asin,countryCode:product.countryCode,fromPageTab:'5',date:[range.start,range.end],sellerIds:[],startDate:range.start,endDate:range.end,uniqueTimeZone:timeZone,commerceToMarket:null};}
export async function fetchDetail(api,product,range,timeZone,signal){const data=await api.request('/asinDetail/getAsinDetail',buildDetailRequest(product,range,timeZone),signal);if(!data||typeof data!=='object'||Array.isArray(data))throw Error('No product details returned.');if(data.asin&&data.asin!==product.asin)throw Error('Product details returned a different ASIN.');if(data.countryCode&&data.countryCode!==product.countryCode)throw Error('Product details returned a different marketplace.');return data;}
