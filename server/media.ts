import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs/promises';
if(!process.env.SUPABASE_URL||!process.env.SUPABASE_SERVICE_ROLE_KEY) throw new Error('Server Supabase Storage credentials are required.');
const storage=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}}).storage;
const bucket=process.env.SUPABASE_MEDIA_BUCKET||'darajati-media';
export function uploadCallback(callback:(error:any)=>Promise<void>,res:any){return(error:any)=>{void callback(error).catch(()=>{if(!res.headersSent)res.status(503).json({error:'تعذر حفظ الملف في التخزين الدائم. أعد المحاولة عند عودة الاتصال.'});});};}
export async function uploadMedia(file:{path:string;filename:string;mimetype:string},kind:'images'|'videos'){
 const bytes=await fs.readFile(file.path);
 const {error}=await storage.from(bucket).upload(`uploads/${kind}/${file.filename}`,bytes,{contentType:file.mimetype,upsert:false});
 if(error)throw new Error('Unable to save media to permanent storage');
 await fs.unlink(file.path);
}
export async function downloadMedia(key:string):Promise<Buffer|null>{
 const {data,error}=await storage.from(bucket).download(key);
 if(error){if(String((error as any).statusCode)==='404'||/not found/i.test(error.message))return null;throw new Error('Permanent media storage unavailable');}
 return Buffer.from(await data.arrayBuffer());
}
