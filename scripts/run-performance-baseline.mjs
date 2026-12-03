import dotenv from 'dotenv';import path from 'node:path';import {pathToFileURL} from 'node:url';
const workspace=process.cwd(),baseline=path.resolve('.test-production/performance-baseline-185657c');
if(!baseline.startsWith(path.resolve('.test-production')+path.sep))throw Error('Baseline must remain in the private test directory');
dotenv.config({path:path.join(workspace,'.env'),quiet:true});
process.env.NODE_ENV='test';process.env.DATABASE_SCHEMA='darajati_qa_20261129';process.env.SUPABASE_MEDIA_BUCKET='darajati-qa-media';process.env.PORT='3003';process.env.APP_URL='http://localhost:3003';process.argv.push('--production');process.chdir(baseline);
await import(pathToFileURL(path.join(baseline,'build/server.mjs')).href);
