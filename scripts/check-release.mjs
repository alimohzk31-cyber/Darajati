import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {parse} from 'yaml';
import Ajv from 'ajv/dist/2020.js';
const blueprint=parse(fs.readFileSync('render.yaml','utf8'));
const schema=JSON.parse(fs.readFileSync('.test-production/render-schema.json','utf8'));
const ajv=new Ajv({strict:false,allErrors:true,validateFormats:false});
const validate=ajv.compile(schema);if(!validate(blueprint))throw new Error('Render Blueprint validation: '+JSON.stringify(validate.errors));
if(blueprint.services.some(s=>s.plan!=='free'||s.disk)||blueprint.databases)throw new Error('Non-free resource requested');
const secrets=[process.env.SUPABASE_SERVICE_ROLE_KEY,decodeURIComponent(new URL(process.env.DATABASE_URL).password)].filter(Boolean);
const fingerprints=[];
function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,e.name);if(e.isDirectory())walk(file);else{const content=fs.readFileSync(file);if(secrets.some(s=>content.includes(Buffer.from(s))))throw new Error('Secret found in build artifact; publication forbidden');fingerprints.push({file,bytes:content.length,sha256:crypto.createHash('sha256').update(content).digest('hex')});}}}
walk('dist');walk('build');
const server=fs.readFileSync('build/server.mjs','utf8');if(/from ["']better-sqlite3|require\(["']better-sqlite3/.test(server))throw new Error('SQLite runtime import detected');
fs.mkdirSync('.test-production/integrated',{recursive:true});
fs.writeFileSync('.test-production/integrated/release-verification.json',JSON.stringify({verifiedAt:new Date().toISOString(),renderBlueprintValid:true,freePlanOnly:true,buildContainsSecrets:false,sqliteRuntime:false,fingerprints},null,2));
console.log(JSON.stringify({renderBlueprintValid:true,freePlanOnly:true,buildContainsSecrets:false,sqliteRuntime:false,artifacts:fingerprints.length}));
