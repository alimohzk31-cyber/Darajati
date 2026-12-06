import crypto from 'node:crypto';
import type {db as Database} from './db';
import {deviceStoreKey} from './adminRecovery';
export const rememberedDeviceLifetime=14*86400000;
const digest=(s:string)=>crypto.createHash('sha256').update(s).digest('hex');
interface Device{hash:string;previousHash?:string;previousUntil?:number;credential:string;expires:number;created:number;userAgent:string;accessHash:string;}
function parse(value?:string):Device[]{const store=value?JSON.parse(value):{devices:[]};if(!Array.isArray(store.devices)||store.devices.length>20)throw Error('Invalid admin device store');return store.devices;}
async function lock(tx:any){await tx.prepare('INSERT INTO admin_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO NOTHING').run(deviceStoreKey,'{"devices":[]}');return parse((await tx.prepare('SELECT value FROM admin_settings WHERE key=? FOR UPDATE').get(deviceStoreKey))?.value);}
async function save(tx:any,devices:Device[]){await tx.prepare('UPDATE admin_settings SET value=? WHERE key=?').run(JSON.stringify({devices}),deviceStoreKey);}
// Caller holds the credential row lock in the same transaction.
export async function rememberAdminDevice(tx:any,passwordHash:string,userAgent:string,oldToken:string,accessHash:string){
 const token=crypto.randomBytes(32).toString('hex'),now=Date.now();
 const current=await lock(tx),oldHash=digest(oldToken||'');for(const old of current.filter(r=>r.hash===oldHash||r.previousHash===oldHash))if(old.accessHash)await tx.prepare('DELETE FROM admin_sessions WHERE token_hash=?').run(old.accessHash);
 const devices=current.filter(r=>r.expires>now&&r.credential===digest(passwordHash)&&r.hash!==oldHash&&r.previousHash!==oldHash);devices.push({hash:digest(token),credential:digest(passwordHash),created:now,expires:now+rememberedDeviceLifetime,userAgent:userAgent.slice(0,200),accessHash});await save(tx,devices.slice(-20));return token;
}
export async function restoreAdminDevice(database:typeof Database,token:string,userAgent:string,ip:string,accessLifetime:number){
 if(!/^[a-f0-9]{64}$/.test(token))return null;
 const now=Date.now(),hash=digest(token);
 return database.transaction(async tx=>{
  const credential=await tx.prepare("SELECT value FROM admin_settings WHERE key='admin_pin_hash' FOR UPDATE").get(),devices=await lock(tx);
  const row=devices.find(r=>r.hash===hash&&r.expires>now&&r.credential===digest(credential?.value||'')&&r.userAgent===userAgent.slice(0,200));
  if(!row){const previous=devices.some(r=>r.previousHash===hash&&(r.previousUntil||0)>now&&r.expires>now&&r.userAgent===userAgent.slice(0,200));return previous?{retryable:true as const}:null;}
  const nextToken=crypto.randomBytes(32).toString('hex'),sid=crypto.randomBytes(32).toString('hex'),csrf=crypto.randomBytes(32).toString('hex');row.previousHash=row.hash;row.previousUntil=now+5000;row.hash=digest(nextToken);
  if(row.accessHash)await tx.prepare('DELETE FROM admin_sessions WHERE token_hash=?').run(row.accessHash);row.accessHash=digest(sid);
  await tx.prepare("INSERT INTO admin_sessions(token_hash,username,role,csrf_token,last_activity_at,expires_at,ip_address,user_agent) VALUES(?,'admin','admin',?,?,?,?,?)").run(digest(sid),csrf,now,now+accessLifetime,ip.slice(0,80),userAgent.slice(0,200));
  await tx.prepare('INSERT INTO admin_audit_logs(event_type,actor,ip_address,target_type,target_id,details) VALUES(?,?,?,?,?,?)').run('admin_device_restored','admin',ip.slice(0,80),'authentication','','Remembered device rotated; access session renewed');
  await save(tx,devices.filter(r=>r.expires>now));return {retryable:false as const,sid,csrf,token:nextToken,remainingMs:row.expires-now};
 });
}
export async function revokeAdminDevice(database:typeof Database,token:string){if(!token)return;await database.transaction(async tx=>{const hash=digest(token),devices=await lock(tx);for(const row of devices.filter(r=>r.hash===hash||r.previousHash===hash))if(row.accessHash)await tx.prepare('DELETE FROM admin_sessions WHERE token_hash=?').run(row.accessHash);await save(tx,devices.filter(r=>r.hash!==hash&&r.previousHash!==hash));});}
export async function revokeAllAdminDevices(database:Pick<typeof Database,'prepare'>){await database.prepare('INSERT INTO admin_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(deviceStoreKey,'{"devices":[]}');}
