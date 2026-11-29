import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createClient} from '@supabase/supabase-js';
const schema='darajati_qa_20261129';
const backup=path.resolve('private-backups/before-supabase-2026-11-29');
const result=JSON.parse(fs.readFileSync(path.join(backup,'migration-result.json'),'utf8'));
const statements=[`CREATE SCHEMA IF NOT EXISTS ${schema}; GRANT USAGE ON SCHEMA ${schema} TO darajati_server;`];
for(const name of Object.keys(result.counts)) statements.push(`CREATE TABLE IF NOT EXISTS ${schema}."${name}" (LIKE public."${name}" INCLUDING ALL); INSERT INTO ${schema}."${name}" SELECT * FROM public."${name}" ON CONFLICT DO NOTHING; ALTER TABLE ${schema}."${name}" ENABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS server_access ON ${schema}."${name}"; CREATE POLICY server_access ON ${schema}."${name}" TO darajati_server USING(true) WITH CHECK(true); GRANT SELECT,INSERT,UPDATE,DELETE ON ${schema}."${name}" TO darajati_server;`);
statements.push(`GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA ${schema} TO darajati_server;`);
for(const name of ['categories','listings','search_synonyms','sliders','reports','admin_users','admin_audit_logs','site_visits','admin_notifications'])statements.push(`SELECT setval(pg_get_serial_sequence('${schema}.${name}','id'),coalesce((SELECT max(id) FROM ${schema}."${name}"),1),(SELECT count(*)>0 FROM ${schema}."${name}"));`);
const file=path.join(backup,'qa-operation.sql');fs.writeFileSync(file,`BEGIN;${statements.join('\n')}COMMIT;`);
try{const p=spawnSync(process.env.SUPABASE_CLI||'supabase',['db','query','--remote','--yes','--file',file,'--workdir',process.env.SUPABASE_LINKED_WORKDIR||process.cwd(),'-o','json'],{encoding:'utf8',timeout:120000});if(p.status!==0)throw new Error('QA schema setup failed (credentials suppressed)');}finally{fs.rmSync(file,{force:true});}
const storage=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}}).storage;
const bucket='darajati-qa-media';const {data:buckets,error}=await storage.listBuckets();if(error)throw error;
if(!buckets.some(b=>b.id===bucket)){const {error}=await storage.createBucket(bucket,{public:false,fileSizeLimit:40*1024*1024});if(error)throw error;}
for(const file of result.media){const {error}=await storage.from(process.env.SUPABASE_MEDIA_BUCKET).copy(file.path,file.path,{destinationBucket:bucket});if(error&&!/already exists|duplicate/i.test(error.message))throw error;}
console.log(JSON.stringify({schema,bucket,mediaCopied:result.media.length,sourceRecordsUnchanged:true}));
