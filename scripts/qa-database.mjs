import fs from 'node:fs';
// The only unencrypted DB transport permitted here is an isolated loopback test cluster.
export function qaDatabaseSsl(){
 const url=new URL(process.env.DATABASE_URL);
 if(process.env.NODE_ENV==='test'&&url.hostname==='127.0.0.1'&&url.port==='54329')return false;
 return {rejectUnauthorized:true,ca:fs.readFileSync('supabase-root.crt','utf8')};
}
