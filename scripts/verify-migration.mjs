import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import pg from 'pg';
pg.types.setTypeParser(20,Number);
const backup=path.resolve('private-backups/before-supabase-2026-11-29');
const source=new DatabaseSync(path.join(backup,'darajati.db'),{readOnly:true});
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,ssl:{rejectUnauthorized:true,ca:fs.readFileSync('supabase-root.crt','utf8')},max:1});
const verified={};
try{
 for(const {name}of source.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all()){
  const cols=source.prepare(`PRAGMA table_info("${name}")`).all().map(c=>c.name);
  const original=source.prepare(`SELECT * FROM "${name}"`).all();
  const remote=(await pool.query(`SELECT ${cols.map(c=>`"${c}"`).join(',')} FROM public."${name}"`)).rows;
  const digest=rows=>crypto.createHash('sha256').update(JSON.stringify(rows.map(row=>Object.fromEntries(cols.map(c=>[c,row[c]]))).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))))).digest('hex');
  if(original.length!==remote.length||digest(original)!==digest(remote))throw new Error(`Original records differ: ${name}`);
  verified[name]={rows:original.length,originalColumnsMatch:true};
 }
 const {rows:security}=await pool.query("SELECT tablename,rowsecurity FROM pg_tables WHERE schemaname='public'");
 if(security.some(t=>!t.rowsecurity))throw new Error('A production table has RLS disabled');
 const {rows:[role]}=await pool.query("SELECT rolsuper,rolbypassrls,rolcreatedb,rolcreaterole,has_schema_privilege(current_user,'public','CREATE') AS can_create FROM pg_roles WHERE rolname=current_user");
 if(Object.values(role).some(Boolean))throw new Error('Runtime database role is overprivileged');
 const {rows:[grants]}=await pool.query("SELECT count(*)::int n FROM information_schema.role_table_grants WHERE table_schema='public' AND grantee IN ('anon','authenticated')");
 if(grants.n!==0)throw new Error('Browser role has direct application-table privileges');
 const output={verifiedAt:new Date().toISOString(),verified,rlsTables:security.length,runtimeRole:role,browserTableGrants:grants.n};
 fs.mkdirSync('.test-production/integrated',{recursive:true});fs.writeFileSync('.test-production/integrated/migration-verification.json',JSON.stringify(output,null,2));
 console.log(JSON.stringify({allOriginalRecordsIdentical:true,tables:security.length,rlsEnabled:true,restrictedServerRole:true,browserTableGrants:0}));
}finally{source.close();await pool.end();}
