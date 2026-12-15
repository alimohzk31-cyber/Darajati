import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs/promises';
if(!process.env.SUPABASE_URL||!process.env.SUPABASE_SERVICE_ROLE_KEY) throw new Error('Server Supabase Storage credentials are required.');
const storage=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input,init)=>{
 const signal=AbortSignal.timeout(init?.method&&init.method.toUpperCase()!=='GET'?45000:20000);
 return fetch(input,{...init,signal:init?.signal?AbortSignal.any([init.signal,signal]):signal});
}}}).storage;
const bucket=process.env.SUPABASE_MEDIA_BUCKET||'darajati-media';
export function uploadCallback(callback:(error:any)=>Promise<void>,res:any){return(error:any)=>{void callback(error).catch(()=>{if(!res.headersSent)res.status(503).json({error:'تعذر حفظ الملف في التخزين الدائم. أعد المحاولة عند عودة الاتصال.'});});};}
export async function uploadMedia(file:{path:string;filename:string;mimetype:string},kind:'images'|'videos'){
 try {
 const bytes=await fs.readFile(file.path);
 const {error}=await storage.from(bucket).upload(`uploads/${kind}/${file.filename}`,bytes,{contentType:file.mimetype,upsert:false});
 if(error)throw new Error('Unable to save media to permanent storage');
 } finally {await fs.unlink(file.path).catch(()=>{});}
}
const downloads=new Map<string,Promise<Buffer|null>>();
const recent=new Map<string,{bytes:Buffer;expires:number}>();
let recentBytes=0;
export async function downloadMedia(key:string):Promise<Buffer|null>{
 const cached=recent.get(key);
 if(cached&&cached.expires>Date.now())return cached.bytes;
 const running=downloads.get(key);if(running)return running;
 const task=readMedia(key).then(bytes=>{
  if(cached){recentBytes-=cached.bytes.length;recent.delete(key);}
  if(bytes&&bytes.length<=8*1024*1024){recent.set(key,{bytes,expires:Date.now()+300000});recentBytes+=bytes.length;
   while(recentBytes>48*1024*1024){const oldest=recent.keys().next().value!;recentBytes-=recent.get(oldest)!.bytes.length;recent.delete(oldest);}}
  return bytes;
 }).finally(()=>downloads.delete(key));
 downloads.set(key,task);return task;
}
async function readMedia(key:string):Promise<Buffer|null>{
 for(let attempt=0;attempt<2;attempt++){
  const {data,error}=await storage.from(bucket).download(key);
  if(!error)return Buffer.from(await data.arrayBuffer());
  if(error.status===404||error.statusCode==='404'||error.statusCode==='NoSuchKey'||/not found/i.test(error.message))return null;
  const transient=error.name==='StorageUnknownError'||error.status===408||(error.status!==undefined&&error.status>=500);
  if(!transient)throw new Error('Media storage request failed');
  console.warn('Media storage read temporarily failed', {status:error.status??'transport',attempt:attempt+1});
  if(attempt===0)await new Promise(resolve=>setTimeout(resolve,200));
 }
 throw new MediaStorageUnavailable();
}
export class MediaStorageUnavailable extends Error {}
