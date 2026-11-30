import assert from 'node:assert/strict';
import fs from 'node:fs';
import {_android,request} from 'playwright';
import {apiFor,qaPin,makeFixtures,cleanup,exercise,setup} from './test-admin-inline.mjs';
await setup();
const client=await request.newContext(),api=await apiFor(client);
const fixture=await makeFixtures(api,1);
let device;
try{
 device=(await _android.devices({omitDriverInstall:true})).find(d=>d.serial()==='emulator-5560');
 assert.ok(device,'Android emulator is available');
 const page=await(await device.webView({pkg:'com.darajati.app.debug'})).page();page.setDefaultTimeout(60000);
 await page.goto('http://10.0.2.2:3002/',{waitUntil:'domcontentloaded'});
 const status=await page.evaluate(async pin=>(await fetch('/api/admin/verify-pin',{method:'POST',headers:{'Content-Type':'application/json','X-Requested-With':'Darajati-Client'},body:JSON.stringify({pin})})).status,qaPin());
 assert.equal(status,200,'QA-only Android administrator session');
 const checks=await exercise(page,api,fixture,{native:true,uiBase:'http://10.0.2.2:3002'});
 fs.writeFileSync('.test-production/admin-inline-android-results.json',JSON.stringify({success:true,checks,environment:'Android 15 emulator, debug APK, isolated QA server and database; same application code as release',userAgent:await page.evaluate(()=>navigator.userAgent)},null,2));
}catch(error){fs.writeFileSync('.test-production/admin-inline-android-results.json',JSON.stringify({success:false,error:error.message},null,2));throw error;}
finally{await cleanup(api,fixture);await client.dispose();await device?.close();}
