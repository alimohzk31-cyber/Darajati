// Only the explicitly flagged local preview clears its previous synthetic browsing snapshot.
// Preferences, favorites, ownership information, drafts and auth cookies are untouched.
export async function prepareReadOnlyPreview(){
 const local=location.hostname==='localhost'||location.hostname==='127.0.0.1'||location.hostname==='[::1]'||/^192\.168\.\d+\.\d+$/.test(location.hostname);
 if(!local)throw Error('Local-only preview build cannot run on a public host');
 const marker='darajati-preview-real-public-v1';if(localStorage.getItem(marker)==='1')return;
 await new Promise<void>((resolve,reject)=>{
  const request=indexedDB.open('darajati-public-v2',1);request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains('snapshots'))request.result.createObjectStore('snapshots');};request.onerror=()=>reject(request.error);
  request.onsuccess=()=>{const db=request.result;if(!db.objectStoreNames.contains('snapshots')){db.close();resolve();return;}const tx=db.transaction('snapshots','readwrite');tx.objectStore('snapshots').delete('public');tx.oncomplete=()=>{db.close();resolve();};tx.onerror=tx.onabort=()=>{db.close();reject(tx.error);};};
 });
 localStorage.removeItem('darajati_public_cache_v1');localStorage.removeItem('darajati-public-notifications-v1');
 // Marketing artwork remains cached and is never re-downloaded as part of this switch.
 if('caches' in window)await caches.delete('darajati-public-media-v2');
 localStorage.setItem(marker,'1');
}
