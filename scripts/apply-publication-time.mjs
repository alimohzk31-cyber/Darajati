import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
const sql=fs.readFileSync('supabase/migrations/202611290002_publication_time.sql','utf8');
const qa=sql.replaceAll('public.listings','darajati_qa_20261129.listings').replace('CREATE OR REPLACE FUNCTION public.darajati_publication_time()','CREATE OR REPLACE FUNCTION public.darajati_publication_time()');
const file=path.resolve('private-backups/publication-time.sql');fs.writeFileSync(file,sql+'\n'+qa);
try{const result=spawnSync(process.env.SUPABASE_CLI||'supabase',['db','query','--remote','--yes','--file',file,'--workdir',process.env.SUPABASE_LINKED_WORKDIR||process.cwd(),'-o','json'],{encoding:'utf8',timeout:60000});if(result.status!==0)throw new Error('Publication migration failed');console.log('Publication time tracked without changing original listing fields.');}finally{fs.rmSync(file,{force:true});}
