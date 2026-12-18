import crypto from 'node:crypto';
import {generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse} from '@simplewebauthn/server';
import type {db as Database} from './postgres';
import {verifyPasswordAsync} from './db';
import {validDeviceSignature} from './searchDeviceProof';

const hash=(value:string)=>crypto.createHash('sha256').update(value).digest('hex');
const secret=()=>crypto.randomBytes(32).toString('hex');
const ttl=5*60_000;
function relyingParty(){
 const url=new URL(process.env.WEBAUTHN_ORIGIN||process.env.APP_URL||'https://darajati.up.railway.app');
 if(url.username||url.password||url.pathname!=='/'||url.search||url.hash||!(url.protocol==='https:'||(process.env.NODE_ENV==='test'&&url.hostname==='localhost'&&url.protocol==='http:')))throw Error('Invalid WebAuthn origin');
 return {origin:url.origin,rpID:url.hostname};
}
async function checkPin(db:typeof Database,pin:string){
 const row=await db.prepare("SELECT value FROM admin_settings WHERE key='admin_pin_hash'").get();
 if(!row?.value||pin.length<4||pin.length>128||!await verifyPasswordAsync(pin,row.value))return null;
 return row.value as string;
}
async function challenge(db:typeof Database,purpose:'login'|'enroll',value:string,pinHash:string,enrollmentHash:string|null,loginDeviceId:string|null=null){
 const id=secret(),now=Date.now();
 await db.transaction(async tx=>{await tx.prepare('DELETE FROM admin_device_challenges WHERE expires_at<?').run(now);await tx.prepare('INSERT INTO admin_device_challenges(id_hash,purpose,challenge,pin_hash,enrollment_hash,expires_at,login_device_id) VALUES(?,?,?,?,?,?,?)').run(hash(id),purpose,value,pinHash,enrollmentHash,now+ttl,loginDeviceId);});
 return id;
}
async function consume(db:typeof Database,id:string,purpose:'login'|'enroll'){
 if(!/^[a-f0-9]{64}$/.test(id))return null;
 return db.prepare('DELETE FROM admin_device_challenges WHERE id_hash=? AND purpose=? AND expires_at>? RETURNING challenge,pin_hash,enrollment_hash,login_device_id').get(hash(id),purpose,Date.now());
}
export async function startDeviceLogin(db:typeof Database,pin:string,deviceId:string){
 const pinHash=await checkPin(db,pin);if(!pinHash)return null;
 if(!deviceId)return null;
 const devices=await db.prepare('SELECT credential_id FROM admin_device_credentials WHERE credential_id=? AND search_proof_key IS NOT NULL').all(deviceId);if(!devices.length)return null;
 const options=await generateAuthenticationOptions({rpID:relyingParty().rpID,userVerification:'required',allowCredentials:devices.map(d=>({id:d.credential_id}))});
 return {options,id:await challenge(db,'login',options.challenge,pinHash,null,deviceId)};
}
export async function finishDeviceLogin(db:typeof Database,id:string,response:any,proofKey:string,proofSignature:string,ip:string,userAgent:string,lifetime:number,deviceSignature:string){
 const pending=await consume(db,id,'login');if(!pending?.login_device_id||typeof response?.id!=='string'||pending.login_device_id!==response.id)return null;
 if(!/^[A-Za-z0-9_-]{80,180}$/.test(proofKey)||!/^[A-Za-z0-9_-]{86}$/.test(proofSignature))return null;
 try{const key=crypto.createPublicKey({key:Buffer.from(proofKey,'base64url'),format:'der',type:'spki'});if(key.asymmetricKeyType!=='ec'||key.asymmetricKeyDetails?.namedCurve!=='prime256v1'||!crypto.verify('sha256',Buffer.from('darajati-session-key-v1\n'+id+'\n'+proofKey),{key,dsaEncoding:'ieee-p1363'},Buffer.from(proofSignature,'base64url')))return null;}catch{return null;}
 const row=await db.prepare('SELECT credential_id,public_key,sign_count,search_proof_key FROM admin_device_credentials WHERE credential_id=?').get(response.id);
 // A synced passkey alone cannot authorize or replace the browser-bound credential.
 if(!row?.search_proof_key||!validDeviceSignature(row.search_proof_key,deviceSignature,JSON.stringify(['darajati-device-login-v1',id,proofKey])))return null;
 const rp=relyingParty();let verified;
 try{verified=await verifyAuthenticationResponse({response,expectedChallenge:pending.challenge,expectedOrigin:rp.origin,expectedRPID:rp.rpID,requireUserVerification:true,credential:{id:row.credential_id,publicKey:Buffer.from(row.public_key,'base64url'),counter:Number(row.sign_count)}});}catch{return null;}
 if(!verified.verified)return null;
 const sid=secret(),csrf=secret(),now=Date.now();
 const ok=await db.transaction(async tx=>{
  const pin=await tx.prepare("SELECT value FROM admin_settings WHERE key='admin_pin_hash' FOR UPDATE").get();if(pin?.value!==pending.pin_hash)return false;
  const updated=await tx.prepare('UPDATE admin_device_credentials SET sign_count=? WHERE credential_id=? AND sign_count=? AND search_proof_key=? RETURNING credential_id').get(verified.authenticationInfo.newCounter,row.credential_id,row.sign_count,row.search_proof_key);if(!updated)return false;
  await tx.prepare("INSERT INTO admin_sessions(token_hash,username,role,csrf_token,last_activity_at,expires_at,ip_address,user_agent,device_id,proof_key) VALUES(?,'admin','admin',?,?,?,?,?,?,?)").run(hash(sid),csrf,now,now+lifetime,ip.slice(0,80),userAgent.slice(0,200),row.credential_id,proofKey);return true;
 });return ok?{sid,csrf}:null;
}
export async function startDeviceEnrollment(db:typeof Database,pin:string,token:string){
 if(!/^[a-f0-9]{64}$/.test(token))return null;
 const enrollmentHash=hash(token),enrollment=await db.prepare('SELECT label FROM admin_device_enrollments WHERE token_hash=? AND expires_at>?').get(enrollmentHash,Date.now());if(!enrollment)return null;
 const pinHash=await checkPin(db,pin);if(!pinHash)return null;
 const devices=await db.prepare('SELECT credential_id FROM admin_device_credentials').all();if(devices.length>=2)return null;
 const options=await generateRegistrationOptions({rpName:'Darajati',rpID:relyingParty().rpID,userName:'owner',userID:Buffer.from('darajati-owner'),attestationType:'none',authenticatorSelection:{authenticatorAttachment:'platform',residentKey:'required',userVerification:'required'},excludeCredentials:devices.map(d=>({id:d.credential_id})),supportedAlgorithmIDs:[-7,-257]});
 return {options,id:await challenge(db,'enroll',options.challenge,pinHash,enrollmentHash)};
}
export async function finishDeviceEnrollment(db:typeof Database,id:string,response:any,searchKey:string,searchSignature:string){
 const pending=await consume(db,id,'enroll');if(!pending||!pending.enrollment_hash){console.info('Device enrollment rejected: challenge');return false;}
 if(!validDeviceSignature(searchKey,searchSignature,'darajati-session-key-v1\n'+id+'\n'+searchKey)){console.info('Device enrollment rejected: browser proof');return false;}
 const rp=relyingParty();let result;
 try{result=await verifyRegistrationResponse({response,expectedChallenge:pending.challenge,expectedOrigin:rp.origin,expectedRPID:rp.rpID,requireUserVerification:true});}catch(error){const message=error instanceof Error?error.message:'';const reason=/origin/i.test(message)?'origin':/rp.?id|relying party/i.test(message)?'relying party':/challenge/i.test(message)?'challenge':/user verification|user verified/i.test(message)?'user verification':/signature|attestation/i.test(message)?'attestation':'invalid response';console.info('Device enrollment rejected: WebAuthn validation',reason);return false;}
 if(!result.verified){console.info('Device enrollment rejected: unverified WebAuthn');return false;}
 console.info('Device enrollment WebAuthn verified',result.registrationInfo.credentialDeviceType,result.registrationInfo.credentialBackedUp?'backed-up':'not-backed-up');
 const credential=result.registrationInfo.credential;
 return db.transaction(async tx=>{
  const pin=await tx.prepare("SELECT value FROM admin_settings WHERE key='admin_pin_hash' FOR UPDATE").get();if(pin?.value!==pending.pin_hash)return false;
  const enrollment=await tx.prepare('DELETE FROM admin_device_enrollments WHERE token_hash=? AND expires_at>? RETURNING label').get(pending.enrollment_hash,Date.now());if(!enrollment){console.info('Device enrollment rejected: expired or consumed invitation');return false;}
  const count=await tx.prepare('SELECT count(*)::int AS n FROM admin_device_credentials').get();if(count.n>=2)return false;
  await tx.prepare('INSERT INTO admin_device_credentials(credential_id,public_key,sign_count,label,created_at,search_proof_key) VALUES(?,?,?,?,?,?)').run(credential.id,Buffer.from(credential.publicKey).toString('base64url'),credential.counter,enrollment.label,Date.now(),searchKey);return true;
 });
}
