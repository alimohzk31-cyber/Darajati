import crypto from 'node:crypto';
import type {db as Database} from './postgres';

export function validDeviceSignature(publicKey:string,signature:string,message:string){
  if(!/^[A-Za-z0-9_-]{80,180}$/.test(publicKey)||!/^[A-Za-z0-9_-]{86}$/.test(signature))return false;
  try {
    const key=crypto.createPublicKey({key:Buffer.from(publicKey,'base64url'),format:'der',type:'spki'});
    return key.asymmetricKeyType==='ec'&&key.asymmetricKeyDetails?.namedCurve==='prime256v1'&&
      crypto.verify('sha256',Buffer.from(message),{key,dsaEncoding:'ieee-p1363'},Buffer.from(signature,'base64url'));
  } catch {return false;}
}

export const SEARCH_LIMIT=60;
export const SEARCH_WINDOW_MS=15*60_000;

// Verify the signed candidate before spending the independent, durable device quota.
// A strictly increasing signed timestamp makes replay fail even across server processes.
export async function authorizeSearchProof(db:typeof Database,pin:string,proof:any,now=Date.now()){
  const publicKey=String(proof?.publicKey||''),signature=String(proof?.signature||'');
  const time=Number(proof?.time);
  if(!Number.isSafeInteger(time)||Math.abs(now-time)>60_000)return null;
  if(!validDeviceSignature(publicKey,signature,JSON.stringify(['darajati-search-v1',time,pin])))return null;
  const windowStart=now-SEARCH_WINDOW_MS;
  const row=await db.prepare(
    'UPDATE admin_device_credentials SET search_proof_time=?, search_window_count=CASE WHEN search_window_start<=? THEN 1 ELSE search_window_count+1 END, search_window_start=CASE WHEN search_window_start<=? THEN ? ELSE search_window_start END WHERE search_proof_key=? AND search_proof_time<? AND (search_window_start<=? OR search_window_count<?) RETURNING credential_id'
  ).get(time,windowStart,windowStart,now,publicKey,time,windowStart,SEARCH_LIMIT);
  return row?.credential_id||null;
}
