import assert from 'node:assert/strict';import {build} from 'esbuild';
const key='darajati_public_cache_v1',legacy={categories:[{id:1,slug:'bicycles',name_ar:'QA'}],sliders:[],listings:[],detailIds:[],savedAt:123};let stored=JSON.stringify(legacy),fail=true,persisted;
globalThis.localStorage={getItem:()=>stored,removeItem:()=>{stored=null;}};
globalThis.window={dispatchEvent(){}};Object.defineProperty(globalThis,'navigator',{value:{onLine:false},configurable:true});
const db={objectStoreNames:{contains:()=>true},close(){},transaction(){const tx={abort(){this.onabort?.();},objectStore(){return{get(){const r={};queueMicrotask(()=>{r.result=null;r.onsuccess?.();});return r;},put(value){if(fail)throw Error('Temporary storage failure');persisted=value;queueMicrotask(()=>tx.oncomplete?.());}};}};return tx;}};
globalThis.indexedDB={open(){const r={};queueMicrotask(()=>{r.result=db;r.onsuccess?.();});return r;}};
try{const result=await build({entryPoints:['src/utils/offlineStore.ts'],bundle:true,format:'esm',platform:'node',write:false,define:{'import.meta.env':'{"BASE_URL":"/"}'}});const store=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));
 await store.initializeOfflineStore();await store.flushOfflineWrites();assert.equal(store.loadPublicOfflineCache().categories[0].id,1);assert.ok(stored,'Legacy snapshot retained after failed migration');
 fail=false;store.savePublicCategoriesOffline([{id:2,slug:'parts',name_ar:'QA2'}]);await store.flushOfflineWrites();assert.equal(persisted.categories[0].id,2);assert.equal(stored,null);assert.equal(store.loadPublicOfflineCache().categories[0].id,2);
 console.log('PASS: failed IndexedDB migration preserves legacy/offline data; later write persists the latest snapshot before removing legacy storage');
}finally{delete globalThis.localStorage;delete globalThis.window;delete globalThis.indexedDB;delete globalThis.navigator;}
