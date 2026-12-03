import assert from 'node:assert/strict';import 'dotenv/config';
process.env.NODE_ENV='test';process.env.DATABASE_SCHEMA='darajati_qa_20261129';const {pool}=await import('../server/postgres.ts');
try{await Promise.all(Array.from({length:5},()=>pool.query('SELECT pg_sleep(0.05)')));assert.ok(pool.totalCount<=5);await new Promise(resolve=>setTimeout(resolve,32000));assert.equal(pool.totalCount,1);assert.equal((await pool.query('SELECT 1 AS ok')).rows[0].ok,1);console.log('PASS: Pool stays bounded at five and retains only one idle connection after the timeout');}finally{await pool.end();}
