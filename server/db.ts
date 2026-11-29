import crypto from 'node:crypto';
import {db} from './postgres.ts';
export {db} from './postgres.ts';
export function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, key] = storedHash.split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function generateToken(bytes = 24): string {
  return crypto.randomBytes(bytes).toString('hex');
}

export function generateOwnerCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  const bytes = crypto.randomBytes(8);
  for (let i = 0; i < 8; i++) {
    code += chars[bytes[i] % chars.length];
  }
  return code;
}


export async function initDatabase():Promise<void>{
 await db.prepare('SELECT id FROM categories LIMIT 1').all();
 // Credentials from a migrated database remain authoritative; no startup resets.
 const row=await db.prepare("SELECT value FROM admin_settings WHERE key='admin_pin_hash'").get();
 if(!row && process.env.ADMIN_PIN){if(process.env.ADMIN_PIN.length<12)throw new Error('Use a strong admin passphrase (12+ characters)');await db.prepare("INSERT INTO admin_settings(key,value) VALUES('admin_pin_hash',?) ON CONFLICT(key) DO NOTHING").run(hashPassword(process.env.ADMIN_PIN));}
}
