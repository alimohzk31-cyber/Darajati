import 'dotenv/config';import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import pg from 'pg';
const backup=path.resolve(process.argv[2]||'private-backups/performance-complete-20261203/supabase'),allowed=path.resolve('private-backups')+path.sep;
assert.ok(backup.startsWith(allowed),'Use a private workspace backup');
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,ssl:{rejectUnauthorized:true,ca:fs.readFileSync('supabase-root.crt','utf8')},max:1});
const normalize=value=>value instanceof Date?value.toISOString():Array.isArray(value)?value.map(normalize):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,normalize(value[key])])):value;
const canonical=rows=>rows.map(row=>JSON.stringify(normalize(row))).sort();const report={};
try{for(const table of ['listings','categories','sliders','media_assets','search_synonyms','admin_settings','owner_media_grants','reports']){
 const original=JSON.parse(fs.readFileSync(path.join(backup,table+'.json'),'utf8')),current=(await pool.query('SELECT * FROM public.'+table)).rows;
 assert.ok(JSON.stringify(canonical(original))===JSON.stringify(canonical(current)),`${table}: difference detected; private values suppressed`);report[table]={unchanged:true,rows:original.length};
}fs.writeFileSync('.test-production/complete-performance-preservation.json',JSON.stringify(report,null,2));console.log(JSON.stringify({success:true,tables:report}));}finally{await pool.end();}
