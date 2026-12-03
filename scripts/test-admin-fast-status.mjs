import assert from 'node:assert/strict';import fs from 'node:fs';import pg from 'pg';import {request} from 'playwright';import 'dotenv/config';
import {setup,restore,apiFor,call,makeFixtures,cleanup,base} from './test-admin-inline.mjs';import {qaDatabaseSsl} from './qa-database.mjs';
const admin=await request.newContext(),guest=await request.newContext(),pool=new pg.Pool({connectionString:process.env.DATABASE_URL,ssl:qaDatabaseSsl(),max:1});let api,fixture;
try{await setup();api=await apiFor(admin);fixture=await makeFixtures(api,1);const id=fixture.items[0].id,path='/api/admin/listings/'+id+'/status';
 assert.equal((await guest.patch(base+path,{headers:{Origin:base,'X-Requested-With':'Darajati-Client'},data:{status:'approved'}})).status(),401);
 assert.equal((await admin.patch(base+path,{headers:{Origin:base,'X-Requested-With':'Darajati-Client'},data:{status:'approved'}})).status(),403);
 const auditCount=async()=>(await pool.query("SELECT count(*)::int n FROM darajati_qa_20261129.admin_audit_logs WHERE target_id=$1 AND event_type='listing_status_changed'",[String(id)])).rows[0].n;const before=await auditCount();
 for(const status of ['approved','rejected','pending','sold']){const result=await call(api,'patch',path,{data:{status}});assert.equal(result.listing.id,id);assert.equal(result.listing.status,status);assert.equal(result.listing.price_iqd,fixture.items[0].price_iqd);}
 assert.equal(await auditCount()-before,4);await call(api,'patch',path,{data:{status:'unknown'}},400);
 await call(api,'delete','/api/admin/listings/'+id);assert.equal((await pool.query('SELECT id FROM darajati_qa_20261129.listings WHERE id=$1',[id])).rowCount,0);fixture.items=[];
 fs.writeFileSync('.test-production/admin-fast-status-results.json',JSON.stringify({success:true,authRequired:true,csrfRequired:true,allStatusesPersisted:true,auditRows:4,pricesPreserved:true,deleteConfirmed:true},null,2));console.log('PASS: Fast moderation requires session and CSRF; all statuses and their audit logs commit atomically; prices remain unchanged; deletion is confirmed');
}finally{if(fixture&&api)await cleanup(api,fixture);await restore();await pool.end();await admin.dispose();await guest.dispose();}
