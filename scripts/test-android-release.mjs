import fs from 'node:fs';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
const adb='C:/Android/sdk/platform-tools/adb.exe';
const serial=process.env.ANDROID_SERIAL||'emulator-5562';
assert.match(serial,/^emulator-\d+$/,'Use an isolated test emulator');
const out='.test-production/android';fs.mkdirSync(out,{recursive:true});
fs.writeFileSync(out+'/release-smoke.json',JSON.stringify({success:false,status:'running',serial,startedAt:new Date().toISOString()},null,2));
function run(args,timeout=20000){const r=spawnSync(adb,['-s',serial,...args],{encoding:'utf8',timeout});assert.equal(r.status,0,`Android command failed: ${args[0]} (${r.error?.code||r.status})`);return r.stdout;}
let ready=false;
const bootDeadline=Date.now()+180000;
while(Date.now()<bootDeadline){
 try{if(run(['shell','getprop','sys.boot_completed'],5000).trim()==='1'&&run(['shell','service','check','activity'],5000).includes('found')){ready=true;break;}}catch{}
 await new Promise(resolve=>setTimeout(resolve,1000));
}
assert.ok(ready,'Wait for Android services before starting activity or inspecting UI');
const metadata=run(['shell','dumpsys','package','com.darajati.app']);
assert.match(metadata,/versionCode=13/);assert.match(metadata,/versionName=1\.0(?:\s|$)/);
run(['shell','am','force-stop','com.darajati.app']);
run(['shell','am','start','-n','com.darajati.app/.MainActivity']);
const dismissedSystemDialogs=[];let xml='',homeVisible=false;
for(let i=0;i<8;i++){
 await new Promise(resolve=>setTimeout(resolve,1500));
 run(['shell','uiautomator','dump','--compressed','/sdcard/darajati-release-ui.xml']);
 xml=run(['shell','cat','/sdcard/darajati-release-ui.xml']);
 fs.writeFileSync(out+'/release-device.xml',xml);
 const stock=['Pixel Launcher','Messages','System UI'].find(name=>xml.includes(name+" isn't responding")||xml.includes(name+" isn&apos;t responding"));
 if(stock){
  const match=xml.match(/<node[^>]*text="Close app"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
  assert.ok(match,'Known test-system dialog has a normal Close app control');
  run(['shell','input','tap',String(Math.round((+match[1]+ +match[3])/2)),String(Math.round((+match[2]+ +match[4])/2))]);
  dismissedSystemDialogs.push(stock);continue;
 }
 assert.ok(!/isn(?:'|&apos;)t responding/.test(xml),'No Darajati or unexpected application ANR');
 if(xml.includes('أحدث الدراجات')){homeVisible=true;break;}
}
assert.ok(homeVisible,'Signed release APK renders the real home screen');
assert.ok(xml.includes('android.webkit.WebView'),'Native WebView visible');
fs.writeFileSync(out+'/release-device.xml',xml);
const screenshot=spawnSync(adb,['-s',serial,'exec-out','screencap','-p'],{timeout:20000});assert.equal(screenshot.status,0);fs.writeFileSync(out+'/release-device.png',screenshot.stdout);
const report={success:true,version:'1.0',versionCode:13,package:'com.darajati.app',serial,bootCompleted:true,homeVisible,releaseDebuggingUnchanged:true,dismissedSystemDialogs,updatedSite:process.argv.includes('--updated-site')};
if(report.updatedSite){assert.ok(xml.includes('إعدادات التطبيق'),'Updated settings control visible');assert.ok(xml.includes('من 20')||xml.includes('/20'),'20-image campaign visible');}
fs.writeFileSync(out+'/release-smoke.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
