import type {db as Database} from './db';
export const deviceStoreKey='admin_device_tokens_v1';
export const recoveryAppliedKey='admin_recovery_applied_v1';
export async function applyAdminRecovery(database:typeof Database,configuration:string|undefined){
 if(!configuration)return false;
 if(configuration.length>2048)throw Error('Invalid ADMIN_RECOVERY configuration');
 let value:any;try{value=JSON.parse(configuration);}catch{throw Error('Invalid ADMIN_RECOVERY configuration');}
 if(value?.version!==1||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value.resetId)||!/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(value.passwordHash))throw Error('Invalid ADMIN_RECOVERY configuration');
 return database.transaction(async tx=>{
  await tx.prepare('INSERT INTO admin_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO NOTHING').run(recoveryAppliedKey,'');
  const previous=await tx.prepare('SELECT value FROM admin_settings WHERE key=? FOR UPDATE').get(recoveryAppliedKey);
  if(previous?.value===value.resetId)return false;
  await tx.prepare("INSERT INTO admin_settings(key,value) VALUES('admin_pin_hash',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=datetime('now')").run(value.passwordHash);
  await tx.prepare('DELETE FROM admin_sessions').run();
  await tx.prepare('DELETE FROM admin_auth_rate_limits').run();
  await tx.prepare('INSERT INTO admin_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(deviceStoreKey,JSON.stringify({devices:[]}));
  await tx.prepare('UPDATE admin_settings SET value=? WHERE key=?').run(value.resetId,recoveryAppliedKey);
  await tx.prepare('INSERT INTO admin_audit_logs(event_type,actor,ip_address,target_type,target_id,details) VALUES(?,?,?,?,?,?)').run('admin_server_recovery','server-configuration','','authentication','','Credential replaced; all prior sessions and remembered devices revoked');
  return true;
 });
}
