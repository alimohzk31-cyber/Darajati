// Public browsing snapshots only. There is deliberately no mutation/outbox store.
import {latestTask} from './latestTask';
const DB_NAME='darajati-public-v2';
const STORE='snapshots';
let opened:Promise<IDBDatabase>|undefined;
function database():Promise<IDBDatabase>{
 if(opened)return opened;
 let expired=false;
 const task=new Promise<IDBDatabase>((resolve,reject)=>{
  const timer=setTimeout(()=>{expired=true;reject(new Error('Offline storage unavailable'));},3000);
  const request=indexedDB.open(DB_NAME,1);
  request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains(STORE))request.result.createObjectStore(STORE);};
  request.onsuccess=()=>{clearTimeout(timer);if(expired){request.result.close();return;}const db=request.result;db.onversionchange=()=>{db.close();if(opened===task)opened=undefined;};resolve(db);};
  request.onerror=()=>{clearTimeout(timer);reject(request.error);};
  request.onblocked=()=>{clearTimeout(timer);expired=true;reject(new Error('Offline storage blocked'));};
 });
 opened=task;void task.catch(()=>{if(opened===task)opened=undefined;});return task;
}
export async function readSnapshot():Promise<unknown>{
 try{const db=await database();return await new Promise((resolve,reject)=>{const tx=db.transaction(STORE),request=tx.objectStore(STORE).get('public');const timer=setTimeout(()=>{try{tx.abort();}catch{}reject(new Error('Offline read timed out'));},5000);request.onsuccess=()=>{clearTimeout(timer);resolve(request.result);};request.onerror=()=>{clearTimeout(timer);reject(request.error);};tx.onabort=()=>{clearTimeout(timer);reject(tx.error||new Error('Offline read aborted'));};});}catch{return null;}
}
export async function persistSnapshot(snapshot:unknown){
 const db=await database();await new Promise<void>((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite');const timer=setTimeout(()=>{try{tx.abort();}catch{}reject(new Error('Offline write timed out'));},5000);tx.oncomplete=()=>{clearTimeout(timer);resolve();};tx.onerror=tx.onabort=()=>{clearTimeout(timer);reject(tx.error||new Error('Offline write aborted'));};try{tx.objectStore(STORE).put(snapshot,'public');}catch(error){clearTimeout(timer);try{tx.abort();}catch{}reject(error);}});
}

const MEDIA_CACHE='darajati-public-media-v2';
const MAX_BYTES=60*1024*1024;
const MAX_IMAGES=100;
const mediaQueue=latestTask<string[]>(async(urls,isCurrent)=>{
  if(!navigator.onLine||!('caches'in window))return;
  const cache=await caches.open(MEDIA_CACHE);
  for(const value of [...new Set(urls)].slice(0,MAX_IMAGES)){
   while(isCurrent()&&navigator.onLine&&(document.hidden||document.querySelector('form,[data-entry-active],.admin-workspace,.voice-search-button[aria-pressed="true"]')||['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName||'')||[...document.querySelectorAll<HTMLImageElement>('img[fetchpriority="high"]')].some(image=>!image.complete))){
    if(document.hidden)await new Promise<void>(resolve=>{const resume=()=>{document.removeEventListener('visibilitychange',resume);window.removeEventListener('offline',resume);resolve();};document.addEventListener('visibilitychange',resume,{once:true});window.addEventListener('offline',resume,{once:true});});
    else await new Promise(resolve=>setTimeout(resolve,1000));
   }
   if(!isCurrent()||!navigator.onLine)break;
   const url=new URL(value,location.origin);
   if(url.origin!==location.origin||!/\/(uploads\/images|src\/assets\/images|assets)\//.test(url.pathname))continue;
   if(await cache.match(url.href))continue;
   try{const response=await fetch(url.href,{credentials:'include',priority:'low',signal:AbortSignal.timeout(15000)});if(!response.ok||response.headers.get('X-Darajati-Media-Scope')!=='public')continue;const bytes=await response.clone().arrayBuffer();if(bytes.byteLength>5*1024*1024)continue;await cache.put(url.href,response);}catch{/* Offline: retain the last complete cache and allow the next image to proceed. */}
  }
  let total=0;const requests=await cache.keys();
  for(let i=requests.length-1;i>=0;i--){const response=await cache.match(requests[i]);const size=response?Number(response.headers.get('Content-Length'))||(await response.clone().arrayBuffer()).byteLength:0;total+=size;if(total>MAX_BYTES||requests.length-i>MAX_IMAGES)await cache.delete(requests[i]);}
});
export function cachePublicImages(urls:string[]){return mediaQueue.push([...new Set(urls)].slice(0,MAX_IMAGES));}
export async function removeCachedImages(urls:string[]){
 if(!('caches'in window))return;
 const cache=await caches.open(MEDIA_CACHE);
 const paths=new Set(urls.map(url=>new URL(url,location.origin).pathname));
 await Promise.all((await cache.keys()).filter(request=>paths.has(new URL(request.url).pathname)).map(request=>cache.delete(request)));
}
