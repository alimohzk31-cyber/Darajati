import express from 'express';
import crypto from 'node:crypto';
import type {Request,Response,RequestHandler} from 'express';
import type {db as productionDb} from './db';
import {asyncRoute} from './routes';
import {createRateLimit} from './security';

type Section='news'|'community'|'trips';
type Status='pending'|'approved'|'rejected';
interface Comment {id:string;body:string;createdAt:string;owner:string;status:Status;}
interface Entry {id:string;section:Section;title:string;body:string;location:string;date:string;images?:string[];createdAt:string;approvedAt?:string;owner:string;status:Status;participants:string[];archived?:boolean;comments?:Comment[];}
interface Store {entries:Entry[];}
interface Options {database:typeof productionDb;requireAdmin:RequestHandler;getSession:(req:Request,res:Response)=>Promise<{role:string;username:string}|null>;ownerToken:(req:Request,res:Response,create:boolean)=>string;sameOrigin:(req:Request)=>boolean;}
const KEY='experience_content_v1';
const sections=new Set(['news','community','trips']);
const hash=(value:string)=>value?crypto.createHash('sha256').update('experience:'+value).digest('hex'):'';
const guides=[{id:'guide-checklist',title:'قبل ما تنطلق: قائمة فحص دراجتك',body:'افحص الإطارات والفرامل والإنارة والزيت قبل الانطلاق. ارتدِ خوذة وتجهيزات مناسبة، والتزم بقواعد المرور.',status:'approved',section:'news',guide:true},{id:'guide-choice',title:'شلون تختار الدراجة المناسبة؟',body:'حدد استخدامك وميزانيتك، وقارن المقاس والوزن وتكلفة الصيانة. افحص حالة الدراجة وأوراقها قبل الشراء.',status:'approved',section:'news',guide:true}];
function decode(value?:string):Store{if(!value)return {entries:[]};const parsed=JSON.parse(value);if(!Array.isArray(parsed.entries))throw new Error('Invalid experience store');return parsed;}
function visible(row:Entry,owner:string,admin=false){return {id:row.id,section:row.section,title:row.title,body:row.body,location:row.location,date:row.date,images:row.images||[],createdAt:row.createdAt,status:row.status,archived:row.archived===true,own:!!owner&&row.owner===owner,participantCount:row.participants.length,joined:!!owner&&row.participants.includes(owner),comments:(row.comments||[]).filter(c=>admin||c.status==='approved'||!!owner&&owner===c.owner&&c.status==='pending').map(c=>({id:c.id,body:c.body,createdAt:c.createdAt,status:c.status}))};}
function content(body:any){const title=typeof body?.title==='string'?body.title.trim():'',text=typeof body?.body==='string'?body.body.trim():'';if(title.length<3||title.length>100||text.length<5||text.length>2000)throw new Error('يرجى إدخال عنوان من 3 إلى 100 حرف وتفاصيل من 5 إلى 2000 حرف.');return {title,body:text};}
export function createExperienceRouter(options:Options){
 const {database}=options,router=express.Router();
 const read=async()=>decode((await database.prepare('SELECT value FROM admin_settings WHERE key=?').get(KEY))?.value);
 const edit=async<T>(work:(store:Store,tx:any)=>Promise<T>)=>database.transaction(async tx=>{
  await tx.prepare('INSERT INTO admin_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO NOTHING').run(KEY,JSON.stringify({entries:[]}));
  const store=decode((await tx.prepare('SELECT value FROM admin_settings WHERE key=? FOR UPDATE').get(KEY))?.value);
  const result=await work(store,tx);
  await tx.prepare("UPDATE admin_settings SET value=?,updated_at=datetime('now') WHERE key=?").run(JSON.stringify(store),KEY);return result;
 });
 const publicWrite:RequestHandler=(req,res,next)=>{if(!options.sameOrigin(req)||req.get('X-Requested-With')!=='Darajati-Client'){res.status(403).json({error:'مصدر الطلب غير مصرح به.'});return;}next();};
 router.get('/experience/:section',asyncRoute(async(req,res)=>{
  const section=req.params.section;if(!sections.has(section)){res.sendStatus(404);return;}
  const owner=hash(options.ownerToken(req,res,false)),store=await read();
  const rows=store.entries.filter(r=>r.section===section&&!r.archived&&(r.status==='approved'||!!owner&&r.owner===owner&&r.status==='pending')).slice(0,150).map(r=>visible(r,owner));
  res.json(section==='news'?[...rows,...guides]:rows);
 }));
 router.get('/experience/notifications/mine',asyncRoute(async(req,res)=>{
  const owner=hash(options.ownerToken(req,res,false));if(!owner){res.json([]);return;}
  res.json((await read()).entries.filter(r=>r.owner===owner).slice(0,30).map(r=>({id:r.id,title:r.status==='approved'?'تم نشر '+r.title:r.status==='pending'?'قيد المراجعة: '+r.title:'لم تتم الموافقة: '+r.title,body:r.status==='pending'?'ستظهر مشاركتك للزوار بعد مراجعة الإدارة.':'يمكنك متابعة مشاركاتك من المجتمع والرحلات.',date:r.createdAt.slice(0,10)})));
 }));
 router.post('/experience/:section',publicWrite,createRateLimit(6,60*60*1000),asyncRoute(async(req,res)=>{
  const section=req.params.section as Section;if(!['community','trips'].includes(section)){res.sendStatus(404);return;}
  let fields;try{fields=content(req.body);}catch(e:any){res.status(400).json({error:e.message});return;}
  const location=typeof req.body.location==='string'?req.body.location.trim():'',date=typeof req.body.date==='string'?req.body.date:'';
  if(section==='trips'&&(location.length<3||location.length>100||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||date<new Date().toISOString().slice(0,10))){res.status(400).json({error:'حدد مكان الانطلاق وتاريخاً صالحاً للرحلة.'});return;}
  const owner=hash(options.ownerToken(req,res,true));const row:Entry={...fields,id:crypto.randomUUID(),section,location:section==='trips'?location:'',date:section==='trips'?date:'',createdAt:new Date().toISOString(),owner,status:'pending',participants:[]};
  const stored=await edit(async store=>{if(store.entries.length>=500||store.entries.filter(r=>r.owner===owner&&r.status==='pending').length>=5)return false;store.entries.unshift(row);return true;});
  if(!stored){res.status(429).json({error:'وصلت المشاركات إلى الحد المتاح. انتظر مراجعة الإدارة.'});return;}
  res.status(201).json(visible(row,owner));
 }));
 router.post('/experience/trips/:id/join',publicWrite,createRateLimit(30,60000),asyncRoute(async(req,res)=>{
  const owner=hash(options.ownerToken(req,res,true));
  const result=await edit(async store=>{const row=store.entries.find(r=>r.id===req.params.id&&r.section==='trips'&&r.status==='approved');if(!row||row.date<new Date().toISOString().slice(0,10))return null;if(row.participants.includes(owner))row.participants=row.participants.filter(p=>p!==owner);else if(row.participants.length<500)row.participants.push(owner);return visible(row,owner);});
  if(!result){res.status(404).json({error:'الرحلة غير متاحة للمشاركة.'});return;}res.json(result);
 }));
 router.post('/experience/community/:id/comments',publicWrite,createRateLimit(12,60*60*1000),asyncRoute(async(req,res)=>{
  const body=typeof req.body?.body==='string'?req.body.body.trim():'';if(body.length<2||body.length>1000){res.status(400).json({error:'اكتب تعليقاً من حرفين إلى 1000 حرف.'});return;}
  const owner=hash(options.ownerToken(req,res,true));const result=await edit(async store=>{const row=store.entries.find(r=>r.id===req.params.id&&r.section==='community'&&r.status==='approved');if(!row)return null;row.comments??=[];if(row.comments.length>=200||row.comments.filter(c=>c.owner===owner&&c.status==='pending').length>=5)return false;row.comments.push({id:crypto.randomUUID(),body,createdAt:new Date().toISOString(),owner,status:'pending'});return true});
  if(result===null){res.sendStatus(404);return;}if(!result){res.status(429).json({error:'وصلت التعليقات إلى الحد المتاح.'});return;}res.status(201).json({submitted:true});
 }));
 router.use('/admin/experience',options.requireAdmin);
 router.get('/admin/experience',asyncRoute(async(req,res)=>res.json((await read()).entries.map(r=>visible(r,'',true)))));
 router.patch('/admin/experience/:id/comments/:commentId',asyncRoute(async(req,res)=>{
  if(!['approved','rejected'].includes(req.body?.status)){res.sendStatus(400);return;}
  const result=await edit(async(store,tx)=>{const row=store.entries.find(r=>r.id===req.params.id&&r.section==='community');const comment=row?.comments?.find(c=>c.id===req.params.commentId);if(!comment)return false;comment.status=req.body.status;await tx.prepare('INSERT INTO admin_audit_logs(event_type,actor,ip_address,target_type,target_id,details) VALUES(?,?,?,?,?,?)').run('experience_comment_moderated',(req as any).adminUsername||'admin',req.ip||'','experience_comment',comment.id,comment.status);return true});
  if(!result){res.sendStatus(404);return;}res.json({updated:true});
 }));
 router.delete('/admin/experience/:id/comments/:commentId',asyncRoute(async(req,res)=>{
  const result=await edit(async(store,tx)=>{const row=store.entries.find(r=>r.id===req.params.id&&r.section==='community');const index=row?.comments?.findIndex(c=>c.id===req.params.commentId)??-1;if(!row||index<0)return false;row.comments!.splice(index,1);await tx.prepare('INSERT INTO admin_audit_logs(event_type,actor,ip_address,target_type,target_id,details) VALUES(?,?,?,?,?,?)').run('experience_comment_deleted',(req as any).adminUsername||'admin',req.ip||'','experience_comment',req.params.commentId,'');return true});
  if(!result){res.sendStatus(404);return;}res.sendStatus(204);
 }));
 router.post('/admin/experience',asyncRoute(async(req,res)=>{
  const section=req.body.section as Section;if(!sections.has(section)){res.sendStatus(400);return;}let fields;try{fields=content(req.body);}catch(e:any){res.status(400).json({error:e.message});return;}
  const location=typeof req.body.location==='string'?req.body.location.trim():'',date=typeof req.body.date==='string'?req.body.date:'';const images=Array.isArray(req.body.images)?req.body.images.filter((v:any)=>typeof v==='string'&&v.startsWith('/uploads/images/')).slice(0,6):[];
  if(section==='trips'&&(location.length<3||location.length>100||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(date))){res.status(400).json({error:'حدد مكاناً وتاريخاً صالحين للرحلة.'});return;}
  const row:Entry={...fields,id:crypto.randomUUID(),section,location,date,images,createdAt:new Date().toISOString(),owner:'',status:'approved',participants:[]};
  const result=await edit(async(store,tx)=>{if(store.entries.length>=500)return false;store.entries.unshift(row);await tx.prepare('INSERT INTO admin_audit_logs(event_type,actor,ip_address,target_type,target_id,details) VALUES(?,?,?,?,?,?)').run('experience_published',(req as any).adminUsername||'admin',req.ip||'','experience',row.id,section);return true;});if(!result){res.status(409).json({error:'وصل المحتوى إلى الحد المتاح.'});return;}res.status(201).json(visible(row,''));
 }));
 router.patch('/admin/experience/:id/archive',asyncRoute(async(req,res)=>{
  if(typeof req.body?.archived!=='boolean'){res.sendStatus(400);return;}
  const result=await edit(async(store,tx)=>{const row=store.entries.find(r=>r.id===req.params.id&&r.section==='news');if(!row)return null;row.archived=req.body.archived;await tx.prepare('INSERT INTO admin_audit_logs(event_type,actor,ip_address,target_type,target_id,details) VALUES(?,?,?,?,?,?)').run(row.archived?'experience_archived':'experience_restored',(req as any).adminUsername||'admin',req.ip||'','experience',row.id,'news');return visible(row,'');});
  if(!result){res.sendStatus(404);return;}res.json(result);
 }));
 router.patch('/admin/experience/:id',asyncRoute(async(req,res)=>{
  const result=await edit(async(store,tx)=>{const row=store.entries.find(r=>r.id===req.params.id);if(!row)return null;const status=req.body.status as Status;if(status!==undefined){if(!['approved','rejected'].includes(status)){res.sendStatus(400);return null;}if(status==='approved'&&row.status!=='approved')row.approvedAt=new Date().toISOString();row.status=status;}if(req.body.title!==undefined||req.body.body!==undefined){const fields=content({...row,...req.body});row.title=fields.title;row.body=fields.body;if(typeof req.body.location==='string')row.location=req.body.location.trim();if(typeof req.body.date==='string')row.date=req.body.date;if(Array.isArray(req.body.images))row.images=req.body.images.filter((v:any)=>typeof v==='string'&&v.startsWith('/uploads/images/')).slice(0,6);}await tx.prepare('INSERT INTO admin_audit_logs(event_type,actor,ip_address,target_type,target_id,details) VALUES(?,?,?,?,?,?)').run('experience_updated',(req as any).adminUsername||'admin',req.ip||'','experience',row.id,row.section);return visible(row,'');});if(!result){if(!res.headersSent)res.sendStatus(404);return;}res.json(result);
 }));
 router.delete('/admin/experience/:id',asyncRoute(async(req,res)=>{const result=await edit(async(store,tx)=>{const index=store.entries.findIndex(r=>r.id===req.params.id);if(index<0)return false;const [row]=store.entries.splice(index,1);await tx.prepare('INSERT INTO admin_audit_logs(event_type,actor,ip_address,target_type,target_id,details) VALUES(?,?,?,?,?,?)').run('experience_deleted',(req as any).adminUsername||'admin',req.ip||'','experience',row.id,row.section);return true;});if(!result){res.sendStatus(404);return;}res.sendStatus(204);}));
 return router;
}
