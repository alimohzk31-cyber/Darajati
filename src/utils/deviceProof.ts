// The private key cannot be exported through WebCrypto and stays in this browser's origin storage.
const dbName='darajati-device-proof-v1';
const encode=(bytes:ArrayBuffer)=>{let s='';for(const n of new Uint8Array(bytes))s+=String.fromCharCode(n);return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');};
function database():Promise<IDBDatabase>{return new Promise((resolve,reject)=>{const request=indexedDB.open(dbName,1);request.onupgradeneeded=()=>request.result.createObjectStore('keys');request.onerror=()=>reject(request.error);request.onsuccess=()=>resolve(request.result);});}
async function getKey():Promise<CryptoKey|null>{
 const db=await database();try{return await new Promise((resolve,reject)=>{const r=db.transaction('keys').objectStore('keys').get('active');r.onsuccess=()=>resolve(r.result||null);r.onerror=()=>reject(r.error);});}finally{db.close();}
}
export async function createSessionKey(challengeId:string){
 const keys=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']);
 const publicKey=encode(await crypto.subtle.exportKey('spki',keys.publicKey));
 const signature=encode(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},keys.privateKey,new TextEncoder().encode('darajati-session-key-v1\n'+challengeId+'\n'+publicKey)));
 return {privateKey:keys.privateKey,publicKey,signature};
}
export async function saveSessionKey(key:CryptoKey){const db=await database();try{await new Promise<void>((resolve,reject)=>{const tx=db.transaction('keys','readwrite');tx.objectStore('keys').put(key,'active');tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}finally{db.close();}}
export async function proofHeaders(url:string,method:string):Promise<Record<string,string>>{
 const key=await getKey();if(!key)return {};
 const target=new URL(url,window.location.href),timestamp=String(Date.now()),random=new Uint8Array(24);crypto.getRandomValues(random);
 const nonce=encode(random.buffer),payload=['darajati-request-v1',method.toUpperCase(),target.pathname+target.search,timestamp,nonce].join('\n');
 const signature=encode(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,new TextEncoder().encode(payload)));
 return {'X-Device-Time':timestamp,'X-Device-Nonce':nonce,'X-Device-Signature':signature};
}
export async function saveSearchKey(key:CryptoKey,publicKey:string){
 const db=await database();
 try{await new Promise<void>((resolve,reject)=>{
  const tx=db.transaction('keys','readwrite');
  tx.objectStore('keys').put({key,publicKey},'search');
  tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
 });}finally{db.close();}
}

let lastSearchTime=0;
export async function searchProof(pin:string){
 const db=await database();
 try{
  const stored=await new Promise<{key:CryptoKey;publicKey:string}|undefined>((resolve,reject)=>{
   const request=db.transaction('keys').objectStore('keys').get('search');
   request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
  });
  if(!stored)return null;
  const time=lastSearchTime=Math.max(Date.now(),lastSearchTime+1);
  const signature=encode(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},stored.key,new TextEncoder().encode(JSON.stringify(['darajati-search-v1',time,pin]))));
  return {publicKey:stored.publicKey,time,signature};
 }finally{db.close();}
}

// Bind the final authentication challenge and new session key to the already approved browser.
export async function signDeviceLogin(id:string,sessionPublicKey:string){
 const db=await database();
 try{
  const stored=await new Promise<{key:CryptoKey;publicKey:string}|undefined>((resolve,reject)=>{
   const request=db.transaction('keys').objectStore('keys').get('search');
   request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
  });
  if(!stored)throw new Error('Missing approved device proof');
  const data=new TextEncoder().encode(JSON.stringify(['darajati-device-login-v1',id,sessionPublicKey]));
  return encode(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},stored.key,data));
 }finally{db.close();}
}
