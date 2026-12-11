import {propertiesFor, identityFor} from './analytics.js';
// Public source write key from the original 1.0.4 build, not a Pacvue token.
const WRITE_KEY = 'fR9cFneCuLAw2Wa7oab78HOfvsPQgYYs';
const STORAGE_KEY = 'productIqAnalytics';
const TTL = 86400000;
export class AnalyticsQueue {
  constructor({storage, transport = (...args) => globalThis.fetch(...args), version, uuid = () => crypto.randomUUID(), now = () => Date.now()}) {
    Object.assign(this, {storage, transport, version, uuid, now});
    this.serial = Promise.resolve();
  }
  handle(message) {
    const task = this.serial.then(() => this.process(message));
    this.serial = task.catch(() => {});
    return task;
  }
  async process(message) {
    const state = (await this.storage.get(STORAGE_KEY))[STORAGE_KEY] || {anonymousId:this.uuid(), queue:[]};
    state.queue = (state.queue || []).filter(e => this.now()-e.created < TTL && e.attempts < 3);
    const add = payload => state.queue.push({payload:{...payload, anonymousId:state.anonymousId, ...(state.identity?.userId ? {userId:state.identity.userId} : {}), messageId:this.uuid(), timestamp:new Date(this.now()).toISOString(), context:{library:{name:'product-iq-http',version:this.version}, ...(state.identity?.groupId ? {groupId:state.identity.groupId} : {})}}, created:this.now(), attempts:0});
    if (message.kind === 'reset') {
      state.identity = null;
      state.anonymousId = this.uuid();
    } else if (message.kind === 'identify') {
      const identity = identityFor(message.user, message.region);
      if (identity && (JSON.stringify(identity) !== JSON.stringify(state.identity) || state.identityVersion !== this.version)) {
        if (state.identity && (state.identity.userId !== identity.userId || state.identity.groupId !== identity.groupId)) state.anonymousId = this.uuid();
        state.identity = identity;
        state.identityVersion = this.version;
        add({type:'identify',traits:identity.traits});
        if (identity.groupId) add({type:'group',groupId:identity.groupId,traits:{}});
      }
    } else if (message.kind === 'track') {
      const properties = propertiesFor(message.event, message.properties, this.version);
      if (!properties) return;
      add({type:'track',event:`Product IQ - ${message.event}`,properties});
    }
    state.queue = state.queue.slice(-100);
    await this.storage.set({[STORAGE_KEY]:state});
    if (!state.queue.length) return;
    const batch = state.queue.slice(0, 20);
    for (const item of batch) item.attempts++;
    // Persist retry count before network I/O; stable messageId supports deduplication.
    await this.storage.set({[STORAGE_KEY]:state});
    try {
      const response = await this.transport('https://api.segment.io/v1/batch', {method:'POST', credentials:'omit', headers:{'Content-Type':'application/json'}, body:JSON.stringify({writeKey:WRITE_KEY,batch:batch.map(e=>e.payload)}), signal:AbortSignal.timeout(5000)});
      state.lastDelivery = {time:new Date(this.now()).toISOString(),status:response.ok?'Accepted':'Rejected',httpStatus:response.status,count:batch.length};
      if (response.ok || (response.status >= 400 && response.status < 500 && response.status !== 429)) state.queue.splice(0, batch.length);
    } catch (error) {
      const name = ['TypeError','TimeoutError','AbortError','NetworkError'].includes(error?.name) ? error.name : 'UnknownError';
      state.lastDelivery = {time:new Date(this.now()).toISOString(),status:'Request Failed',errorType:name,count:batch.length};
    } // Analytics must never interrupt sign-in or product data requests.
    await this.storage.set({[STORAGE_KEY]:state});
  }
}
export function installAnalytics(chromeApi) {
  const queue = new AnalyticsQueue({storage:chromeApi.storage.local,version:chromeApi.runtime.getManifest().version});
  chromeApi.runtime.onMessage.addListener((message, sender, respond) => {
    if (message?.action !== 'PRODUCT_IQ_ANALYTICS' || sender.id !== chromeApi.runtime.id || sender.url !== chromeApi.runtime.getURL('panel.html')) return;
    queue.handle(message).then(() => respond({ok:true}), () => respond({ok:false}));
    return true;
  });
  queue.handle({kind:'flush'}).catch(() => {});
}
