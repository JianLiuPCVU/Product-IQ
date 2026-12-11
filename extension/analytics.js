// Product analytics only: no browsing URLs, account names or commerce values.
export const eventSchema = {
  'Open Side Panel': ['Browse', {}],
  'Login Success': ['Login', {}],
  'Login Fail': ['Login', {'Error Code': ['Authentication Failed']}],
  'View Product Insights': ['Browse', {}],
  'Change Date Range': ['Experience', {'Date Range Days': 'count'}],
  'Switch Performance Mode': ['Browse', {'Previous Performance Mode': ['Real Time', 'History']}],
  'Change Selected Metrics': ['Experience', {'Selected Metrics': 'metrics', 'Selected Count': 'count'}],
  'Click Refresh': ['Experience', {}],
  'Open Product Information': ['Browse', {}],
  'Change Selected Sellers': ['Experience', {'Selected Count': 'count'}],
  'Click Open Pacvue': ['Experience', {}]
};
const retailers = {amazon: 'Amazon', walmart: 'Walmart', target: 'Target'};
const modes = ['Real Time', 'History'];
const metricIds = new Set(['cogs','orderedRevenue','orderedUnits','avgSalePrice','glanceViews','conversionRate','highlyAvailableInventory','shippedRevenue','shippedUnits','shippedASP','shippedAsp','adSales','adSpend','totalRoas','organicPV','organicPv','adClicks','sellableOnHandUnits','sellableInTransitUnits','woc','buyboxOwnership','netPpm','netPPM','overallSalesAmount','overallSalesUnits','overallAsp','onlineSalesAmount','onlineSalesUnits','onlineAsp','digitalPenetration','storeSalesAmount','storeSalesUnits','storeAsp','adSalesAmount','adRoas','salePrice','overallOnHandUnits','overallInProgressUnits','overallWoc','saleAmount','saleQuantity','rmsAdSalesAmount','rmsAdSpend','rmsAdRoas','onHandQuantity','onTransferQuantity','onPurchaseQuantity']);
export function propertiesFor(action, input = {}, version = '') {
  const schema = eventSchema[action];
  if (!schema) return null;
  const properties = {category: schema[0], platform: 'product_iq', 'Extension Version': version};
  if (Object.values(retailers).includes(input.Retailer)) properties.Retailer = input.Retailer;
  if (properties.Retailer && modes.includes(input['Performance Mode'])) properties['Performance Mode'] = input['Performance Mode'];
  for (const [key, rule] of Object.entries(schema[1])) {
    const value = input[key];
    if (Array.isArray(rule) && rule.includes(value)) properties[key] = value;
    if (rule === 'count' && Number.isSafeInteger(value) && value >= 0) properties[key] = value;
    if (rule === 'metrics' && Array.isArray(value)) properties[key] = [...new Set(value.filter(v => metricIds.has(v) || v === 'cvr'))].slice(0, 3);
  }
  if (properties['Selected Metrics']) properties['Selected Count'] = properties['Selected Metrics'].length;
  return properties;
}
export function identityFor(user, region) {
  if (!user || !['US','EU','CN'].includes(region)) return null;
  const id = user.userId;
  if (!/^[0-9]+$/.test(String(id ?? ''))) return null;
  const result = {userId: String(id).padStart(5, '0'), traits: {Userid: String(id), 'Server Region': {US:'COM',EU:'EU',CN:'CN'}[region]}};
  if (/^[0-9]+$/.test(String(user.clientId ?? ''))) {
    result.traits.ClientID = String(user.clientId);
    if (region !== 'CN') result.groupId = String(user.clientId);
  }
  return result;
}
export function createAnalytics(runtime, getContext) {
  function send(message) {
    try { Promise.resolve(runtime?.sendMessage?.({action:'PRODUCT_IQ_ANALYTICS', ...message})).catch(() => {}); } catch {}
  }
  return {
    track(action, extra = {}, contextual = true) {
      const context = contextual ? getContext() : {};
      send({kind:'track', event:action, properties:{...(context?.retailer ? {Retailer:retailers[context.retailer], 'Performance Mode':context.mode} : {}), ...extra}});
    },
    identify(user, region) { send({kind:'identify', user:{userId:user?.userId, clientId:user?.clientId}, region}); },
    reset() { send({kind:'reset'}); }
  };
}
