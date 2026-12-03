import 'dotenv/config';
import assert from 'node:assert/strict';
import fs from 'node:fs';
process.env.NODE_ENV='test';process.env.DATABASE_SCHEMA='darajati_qa_20261129';
const {pool,db}=await import('../server/postgres.ts');
try {
 const settings=await db.transaction(async tx=>tx.prepare("SELECT current_setting('statement_timeout') statement,current_setting('lock_timeout') lock,current_setting('idle_in_transaction_session_timeout') idle").get());
 assert.deepEqual(settings,{statement:'15s',lock:'10s',idle:'30s'});
 const at=Date.now();await assert.rejects(pool.query('SELECT pg_sleep(18)'),error=>error.code==='57014');const cancelledMs=Date.now()-at;assert.ok(cancelledMs>=14000&&cancelledMs<19000);
 assert.equal((await pool.query('SELECT 1 value')).rows[0].value,1);
 fs.writeFileSync('.test-production/database-deadlines.json',JSON.stringify({success:true,settings,cancelledMs,recovered:true},null,2));
 console.log('PASS: actual database settings 15s/10s/30s; slow SQL cancelled server-side; next query succeeds');
}finally{await pool.end();}
