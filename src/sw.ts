/// <reference lib="webworker" />
import {clientsClaim,setCacheNameDetails} from 'workbox-core';
import {addRoute,createHandlerBoundToURL,precache} from 'workbox-precaching';
import {NavigationRoute,registerRoute} from 'workbox-routing';
import {CacheFirst,NetworkOnly,StaleWhileRevalidate} from 'workbox-strategies';
import {ExpirationPlugin} from 'workbox-expiration';
import {safeNotificationPath} from '../shared/notifications';
declare let self:ServiceWorkerGlobalScope & {__WB_MANIFEST:Array<{url:string;revision:string|null}>};
const base=import.meta.env.BASE_URL;
const cacheName='darajati-public-media-v2';
const maxBytes=60*1024*1024,maxEntries=100,maxImageBytes=5*1024*1024;
let writes=Promise.resolve();
const build=__DARAJATI_BUILD__;
setCacheNameDetails({prefix:'darajati',suffix:build});
self.skipWaiting();clientsClaim();
async function cleanShells(){
 if(self.registration.installing||self.registration.waiting)return;
 const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
 const versions=await Promise.all(windows.map(client=>new Promise<string|null>(resolve=>{
  const channel=new MessageChannel();const timer=setTimeout(()=>{channel.port1.close();resolve(null);},1500);
  channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(typeof e.data?.build==='string'?e.data.build:null);};
  client.postMessage({type:'DOCUMENT_BUILD'},[channel.port2]);
 })));
 if(versions.some(v=>!v))return;
 // A cleanup started by the outgoing worker must never delete an incoming shell.
 const activeBuild=await new Promise<string|null>(resolve=>{
  const active=self.registration.active;if(!active){resolve(null);return;}
  const channel=new MessageChannel();const timer=setTimeout(()=>{channel.port1.close();resolve(null);},1500);
  channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(e.data?.build||null);};
  active.postMessage({type:'VERSION'},[channel.port2]);
 });
 if(activeBuild!==build||self.registration.installing||self.registration.waiting)return;
 const keep=[build,...versions];
 for(const name of await caches.keys()){
  if(self.registration.installing||self.registration.waiting)return;
  if(name.startsWith('darajati-precache-')&&!keep.some(id=>name.endsWith(id!)))await caches.delete(name);
  if(name.startsWith('workbox-precache-')&&versions.every(v=>v===build))await caches.delete(name);
 }
}
self.addEventListener('activate',event=>{event.waitUntil(Promise.all(['darajati-public-images','darajati-static-images','darajati-dev-shell'].map(name=>caches.delete(name))));});
precache(self.__WB_MANIFEST);
// Policy URLs must render the public bilingual document, including in an installed PWA.
registerRoute(new NavigationRoute(createHandlerBoundToURL(`${base}privacy.html`),{allowlist:[new RegExp(String.raw`^${base}(?:privacy|privacy-policy)(?:\.html)?/?(?:\?.*)?$`)]}));
// Prefer the deployed shell on an online navigation; keep the installed shell offline.
const cachedAppShell=createHandlerBoundToURL(base+'index.html');
registerRoute(new NavigationRoute(async options=>{
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),5000);
 try{
  const response=await fetch(options.request,{cache:'no-store',signal:controller.signal});
  if(response.ok)return response;
 }catch{/* Offline or unavailable: use the installed shell. */}
 finally{clearTimeout(timeout);}
 return cachedAppShell(options);
},{denylist:[/\/(admin|api|uploads)(\/|$)/i]}));
// Register HTML navigation first; otherwise the precache directory-index
// mapping would serve the cached index.html for / before the network check.
addRoute();
// Lazy chunks requested by a still-open older document remain usable during update.
registerRoute(({url,request})=>request.method==='GET'&&url.origin===self.location.origin&&url.pathname.startsWith(`${base}assets/`)&&/\.(?:js|css)$/.test(url.pathname),async({request})=>(await caches.match(request))||fetch(request));
registerRoute(({url})=>url.pathname.includes('/api/'),new NetworkOnly());
// Cache marketing artwork on demand; never download the entire campaign at install.
registerRoute(({url,request})=>request.method==='GET'&&url.origin===self.location.origin&&url.pathname.startsWith(base)&&/^marketing\/slider-v1\/\d{2}\.webp$/.test(url.pathname.slice(base.length)),new CacheFirst({cacheName:'darajati-marketing-v1',plugins:[new ExpirationPlugin({maxEntries:20,maxAgeSeconds:365*86400,purgeOnQuotaError:true})]}));
registerRoute(({url})=>url.origin===self.location.origin&&/\/(pwa-[^/]+\.png|apple-touch-icon\.png|icon\.svg)$/.test(url.pathname),new StaleWhileRevalidate({cacheName:'darajati-install-icons-v1',plugins:[new ExpirationPlugin({maxEntries:8,maxAgeSeconds:365*86400})]}));
registerRoute(({url,request})=>request.method==='GET'&&url.origin===self.location.origin&&/\/(uploads\/images|src\/assets\/images)\//.test(url.pathname),async({request,event})=>{
 const cache=await caches.open(cacheName);
 const cached=await cache.match(request);
 const refresh=(async()=>{
 try{
  const response=await fetch(request);
  if(!response.ok){if(response.status>=500)return(await cache.match(request))||(await cache.match(request,{ignoreSearch:true}))||response;if(response.status===403||response.status===404)await cache.delete(request);return response;}
  if(response.headers.get('X-Darajati-Media-Scope')==='public'){
   const bytes=await response.clone().arrayBuffer();
   if(bytes.byteLength<=maxImageBytes){
    const copy=response.clone();
    writes=writes.then(async()=>{
     await cache.put(request,copy);let total=0;const keys=await cache.keys();
     for(let i=keys.length-1;i>=0;i--){const item=await cache.match(keys[i]);const size=item?Number(item.headers.get('Content-Length'))||(await item.arrayBuffer()).byteLength:0;total+=size;if(total>maxBytes||keys.length-i>maxEntries)await cache.delete(keys[i]);}
    }).catch(()=>{});
    event.waitUntil(writes);
   }
  }
  return response;
 }catch{
  // A saved card preview can also render the gallery offline before its larger variant arrives.
  const cached=(await cache.match(request))||(await cache.match(request,{ignoreSearch:true}));return cached||new Response('',{status:503,statusText:'Image not saved for offline browsing'});
 }
 })();
 if(cached){event.waitUntil(refresh.then(()=>{}));return cached;}
 return refresh;
});
registerRoute(({url})=>['fonts.googleapis.com','fonts.gstatic.com'].includes(url.hostname),new CacheFirst({cacheName:'darajati-fonts-v2',plugins:[new ExpirationPlugin({maxEntries:20,maxAgeSeconds:365*86400})]}));
self.addEventListener('message',event=>{if(event.data?.type==='SKIP_WAITING')void self.skipWaiting();if(event.data?.type==='VERSION')event.ports[0]?.postMessage({build,version:build});if(event.data?.type==='CLEAN_SHELLS')event.waitUntil(cleanShells());});
// No POST/PATCH/DELETE route, background sync, retry queue, admin cache, or video cache exists.
async function notificationHistory(){return new Promise<IDBDatabase>((resolve,reject)=>{const request=indexedDB.open('darajati-push-history-v1',1);request.onupgradeneeded=()=>request.result.createObjectStore('meta');request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});}
let pushDelivery=Promise.resolve();
self.addEventListener('push',event=>{pushDelivery=pushDelivery.catch(()=>{}).then(async()=>{
 let payload:any;try{payload=event.data?.json();}catch{}
 const url=safeNotificationPath(payload?.url)||'/',id=typeof payload?.id==='string'?payload.id.slice(0,160):'darajati-update';
 const title=typeof payload?.title==='string'?payload.title.slice(0,150):'جديد دراجتي';
 const body=typeof payload?.body==='string'?payload.body.slice(0,200):'افتح دراجتي لمشاهدة الجديد.';
 // Serialize deliveries and persist successful displays across worker restarts.
 let db:IDBDatabase|undefined,shown:string[]=[];
 try{db=await notificationHistory();shown=await new Promise(resolve=>{const r=db!.transaction('meta').objectStore('meta').get('shown');r.onsuccess=()=>resolve(Array.isArray(r.result)?r.result:[]);r.onerror=()=>resolve([]);});if(shown.includes(id)){db.close();return;}}catch{}
 await self.registration.showNotification(title,{body,icon:`${base}pwa-192x192.png`,badge:`${base}pwa-192x192.png`,tag:id,data:{url,id}});
 if(db){await new Promise<void>(resolve=>{const t=db!.transaction('meta','readwrite');t.objectStore('meta').put([...new Set([...shown,id])].slice(-200),'shown');t.oncomplete=()=>resolve();t.onerror=()=>resolve();});db.close();}
 const clients=await self.clients.matchAll({type:'window'});clients.forEach(client=>client.postMessage({type:'NOTIFICATIONS_CHANGED'}));
});event.waitUntil(pushDelivery);});
self.addEventListener('notificationclick',event=>{event.notification.close();event.waitUntil((async()=>{
 const path=safeNotificationPath(event.notification.data?.url)||'/',url=new URL(`${base}${path.replace(/^\//,'')}`,self.location.origin).href;
 const windows=await self.clients.matchAll({type:'window'}),existing=windows.find(client=>client.url===url);
 if(existing)await existing.focus();else await self.clients.openWindow(url);
})());});
