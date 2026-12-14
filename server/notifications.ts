import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import webpush from 'web-push';
import type {Request,Response} from 'express';
import type {db as Database} from './db';
import {asyncRoute} from './routes';
import {createRateLimit} from './security';
import type {PublicNotification} from '../shared/notifications';
const digest=(s:string)=>crypto.createHash('sha256').update('push:'+s).digest('hex');
export async function publicNotificationFeed(database:typeof Database):Promise<PublicNotification[]>{
 const listings=await database.prepare(`SELECT l.id,l.title,l.published_at,c.slug FROM listings l JOIN categories c ON c.id=l.category_id WHERE l.status='approved' AND l.is_demo=0 AND l.published_at IS NOT NULL ORDER BY l.published_at DESC,l.id DESC LIMIT 60`).all();
 const events:PublicNotification[]=listings.map(r=>({id:`listing-${r.id}`,kind:r.slug==='maintenance'?'maintenance':['parts','spare-parts','accessories'].includes(r.slug)?'parts':'listing',title:r.title,createdAt:new Date(r.published_at.replace(' ','T')+(r.published_at.endsWith('Z')?'':'Z')).toISOString(),url:`/?listing=${r.id}`}));
 const announcements=await database.prepare("SELECT id,title,created_at FROM admin_notifications WHERE type='broadcast' ORDER BY id DESC LIMIT 50").all();
 for(const item of announcements)events.push({id:'broadcast-'+item.id,kind:'news',title:item.title,createdAt:item.created_at.replace(' ','T')+'Z',url:'/'});
 const row=await database.prepare("SELECT value FROM admin_settings WHERE key='experience_content_v1'").get();
 const entries=row?JSON.parse(row.value).entries:[];
 for(const r of entries||[])if(r.status==='approved'&&['news','community','trips'].includes(r.section))events.push({id:`${r.section}-${r.id}`,kind:r.section,title:String(r.title).slice(0,100),createdAt:r.approvedAt||r.createdAt,url:`/?section=${r.section}&entry=${encodeURIComponent(r.id)}`});
 try{const release=JSON.parse(fs.readFileSync(path.resolve('dist/app-release.json'),'utf8'));if(typeof release.build==='string'&&typeof release.createdAt==='string')events.push({id:`update-${release.build}`,kind:'update',title:'تحديث جديد لتطبيق دراجتي',createdAt:release.createdAt,url:'/'});}catch{/* Development before the first build. */}
 return events.filter(r=>Number.isFinite(Date.parse(r.createdAt))).sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)).slice(0,100);
}
export function validPushSubscription(value:any,qaOrigin=''){
 try{
  const url=new URL(value?.endpoint);const trusted=['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com'];
  const production=url.protocol==='https:'&&!url.port&&(trusted.includes(url.hostname)||url.hostname.endsWith('.notify.windows.com'));
  const qa=process.env.NODE_ENV==='test'&&!!qaOrigin&&url.origin===qaOrigin&&['127.0.0.1','localhost','[::1]'].includes(url.hostname);
  if((!production&&!qa)||url.username||url.password||url.hash||url.href.length>2048||url.pathname==='/')return false;
  const key=value.keys?.p256dh,auth=value.keys?.auth;if(typeof key!=='string'||typeof auth!=='string'||!/^[\w-]+={0,2}$/.test(key)||!/^[\w-]+={0,2}$/.test(auth))return false;
  const bytes=Buffer.from(key,'base64url');if(bytes.length!==65||bytes[0]!==4||Buffer.from(auth,'base64url').length!==16)return false;
  crypto.ECDH.convertKey(bytes,'prime256v1');return true;
 }catch{return false;}
}
interface Options{database:typeof Database;sameOrigin:(req:Request)=>boolean;owner:(req:Request,res:Response,create:boolean)=>string;send?:typeof webpush.sendNotification;}
export function createNotificationService(options:Options){
 const {database}=options,router=express.Router(),send=options.send||webpush.sendNotification;
 const publicKey=process.env.WEB_PUSH_PUBLIC_KEY||'',privateKey=process.env.WEB_PUSH_PRIVATE_KEY||'',subject=process.env.WEB_PUSH_SUBJECT||'';
 let enabled=false;try{if(publicKey&&privateKey&&subject){webpush.setVapidDetails(subject,publicKey,privateKey);enabled=true;}}catch{/* Invalid configuration fails closed. */}
 router.use('/notifications',(_req,res,next)=>{res.setHeader('Cache-Control','no-store');next();});
 router.get('/notifications',createRateLimit(40,60000),asyncRoute(async(_req,res)=>res.json(await publicNotificationFeed(database))));
 router.get('/notifications/push/config',(_req,res)=>res.json({enabled,publicKey:enabled?publicKey:null}));
 const write:express.RequestHandler=(req,res,next)=>{if(!options.sameOrigin(req)||req.get('X-Requested-With')!=='Darajati-Client'){res.sendStatus(403);return;}if(!enabled){res.status(503).json({error:'إشعارات الهاتف غير مفعّلة على هذا الخادم بعد.'});return;}next();};
 router.post('/notifications/push/subscribe',write,createRateLimit(6,60000),asyncRoute(async(req,res)=>{
  const sub=req.body;if(!validPushSubscription(sub,process.env.QA_PUSH_ORIGIN)){res.status(400).json({error:'اشتراك الإشعارات غير صالح.'});return;}
  const owner=digest(options.owner(req,res,true)),id=digest(sub.endpoint),clean={endpoint:sub.endpoint,keys:{p256dh:sub.keys.p256dh,auth:sub.keys.auth}};
  const feed=await publicNotificationFeed(database);
  // Re-subscribing the same endpoint never resets its history or transfers ownership.
  const status=await database.transaction(async tx=>{
   await tx.prepare('SELECT pg_advisory_xact_lock(76061206)').get();
   const existing=await tx.prepare('SELECT id FROM app_push_subscriptions WHERE id=?').get(id);
   if(!existing){const count=await tx.prepare('SELECT count(*) AS total,count(*) FILTER(WHERE owner_hash=?) AS owned FROM app_push_subscriptions').get(owner);if(Number(count.total)>=10000||Number(count.owned)>=3)return 429;}
   const result=await tx.prepare(`INSERT INTO app_push_subscriptions(id,owner_hash,subscription_json,started_at,delivered_json) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET subscription_json=excluded.subscription_json WHERE app_push_subscriptions.owner_hash=excluded.owner_hash`).run(id,owner,JSON.stringify(clean),new Date(Math.floor(Date.now()/1000)*1000).toISOString(),JSON.stringify(feed.map(r=>r.id)));
   return result.changes?201:409;
  });
  if(status!==201){res.sendStatus(status);return;}res.status(201).json({ok:true});
 }));
 router.post('/notifications/push/unsubscribe',write,createRateLimit(12,60000),asyncRoute(async(req,res)=>{
  const token=options.owner(req,res,false);if(!token){res.sendStatus(403);return;}
  const endpoint=req.body?.endpoint;if(typeof endpoint!=='string'||endpoint.length>2048){res.sendStatus(400);return;}
  await database.prepare('DELETE FROM app_push_subscriptions WHERE id=? AND owner_hash=?').run(digest(endpoint),digest(token));res.json({ok:true});
 }));
 let running=false;
 async function dispatch(){
  if(!enabled||running)return;running=true;
  try{
   const feed=await publicNotificationFeed(database);
   // Lock/lease each subscription for multi-process safety; release before network IO.
   const subs=await database.transaction(async tx=>{const rows=await tx.prepare("SELECT * FROM app_push_subscriptions WHERE retry_after<=? ORDER BY retry_after LIMIT 100 FOR UPDATE SKIP LOCKED").all(Date.now());for(const r of rows)await tx.prepare('UPDATE app_push_subscriptions SET retry_after=? WHERE id=?').run(Date.now()+120000,r.id);return rows;});
   async function deliver(sub:any){
    const delivered=new Set<string>(JSON.parse(sub.delivered_json));const fresh=feed.filter(r=>Date.parse(r.createdAt)>=Date.parse(sub.started_at)&&!delivered.has(r.id));
    // Batch a burst into a single visible notification, without losing inbox entries.
    const latest=fresh[0];if(!latest){await database.prepare('UPDATE app_push_subscriptions SET retry_after=? WHERE id=?').run(Date.now()+60000,sub.id);return;}
    try{
     await send(JSON.parse(sub.subscription_json),JSON.stringify({...latest,body:fresh.length>1?`${fresh.length} تحديثات جديدة في دراجتي`:'اضغط لمشاهدة الجديد في دراجتي'}),{TTL:3600,timeout:10000,urgency:'normal',topic:digest(latest.id).slice(0,32)});
     fresh.forEach(r=>delivered.add(r.id));await database.prepare('UPDATE app_push_subscriptions SET delivered_json=?,retry_after=?,failures=0 WHERE id=?').run(JSON.stringify([...delivered].slice(-500)),Date.now()+60000,sub.id);
    }catch(e:any){if([404,410].includes(e.statusCode))await database.prepare('DELETE FROM app_push_subscriptions WHERE id=?').run(sub.id);else await database.prepare('UPDATE app_push_subscriptions SET failures=failures+1,retry_after=? WHERE id=?').run(Date.now()+Math.min(3600000,60000*2**Math.min(Number(sub.failures),5)),sub.id);}
   }
   let cursor=0;
   await Promise.allSettled(Array.from({length:Math.min(4,subs.length)},async()=>{while(cursor<subs.length)await deliver(subs[cursor++]);}));
  }finally{running=false;}
 }
 function start(){if(!enabled||process.env.WEB_PUSH_DISPATCH_ENABLED==='false')return()=>{};const timer=setInterval(()=>void dispatch().catch(()=>{/* No subscription or credentials in logs. */}),60000);timer.unref();void dispatch().catch(()=>{});return()=>clearInterval(timer);}
 return {router,start,dispatch};
}
