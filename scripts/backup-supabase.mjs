import 'dotenv/config';
import pg from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
const target=path.resolve(process.argv[2]||`private-backups/supabase-${new Date().toISOString().replace(/[:.]/g,'-')}`);
if(fs.existsSync(target))throw new Error('Refusing to overwrite an existing backup');fs.mkdirSync(target,{recursive:true,mode:0o700});
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,ssl:{rejectUnauthorized:true,ca:fs.readFileSync('supabase-root.crt','utf8')},max:1});
const client=await pool.connect();const counts={};
try{await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');const {rows:tables}=await client.query("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename");for(const {tablename}of tables){if(!/^[a-z_]+$/.test(tablename))throw new Error('Unexpected table name');const {rows}=await client.query(`SELECT * FROM public."${tablename}"`);fs.writeFileSync(path.join(target,tablename+'.json'),JSON.stringify(rows),{mode:0o600});counts[tablename]=rows.length;}await client.query('COMMIT');}catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();await pool.end();}
const storage=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}}).storage.from(process.env.SUPABASE_MEDIA_BUCKET||'darajati-media');
const objects=[];
async function walk(prefix=''){let offset=0;while(true){const {data,error}=await storage.list(prefix,{limit:100,offset});if(error)throw error;for(const item of data){const key=prefix?prefix+'/'+item.name:item.name;if(!item.id)await walk(key);else{const {data:blob,error}=await storage.download(key);if(error)throw error;const bytes=Buffer.from(await blob.arrayBuffer());const file=path.join(target,'media',...key.split('/'));if(!file.startsWith(target+path.sep))throw new Error('Unsafe object key');fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,bytes);objects.push({key,bytes:bytes.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex')});}}if(data.length<100)break;offset+=100;}}
await walk();
const migrations=fs.readdirSync('supabase/migrations').filter(name=>/^\d+_.*\.sql$/.test(name)&&name>='202611290001').sort();
fs.writeFileSync(path.join(target,'schema.sql'),migrations.map(name=>fs.readFileSync(path.join('supabase/migrations',name),'utf8')).join('\n'));
fs.writeFileSync(path.join(target,'manifest.json'),JSON.stringify({createdAt:new Date().toISOString(),counts,objects},null,2));
console.log(JSON.stringify({backup:target,counts,verifiedObjects:objects.length}));
