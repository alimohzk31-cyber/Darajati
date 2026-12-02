import fs from 'node:fs';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
const adb='C:/Android/sdk/platform-tools/adb.exe';
function run(args){const r=spawnSync(adb,['-s','emulator-5560',...args],{encoding:'utf8',timeout:90000});assert.equal(r.status,0,`Android command failed: ${args[0]}`);return r.stdout;}
const metadata=run(['shell','dumpsys','package','com.darajati.app']);
assert.match(metadata,/versionCode=13/);assert.match(metadata,/versionName=1\.0(?:\s|$)/);
run(['shell','am','force-stop','com.darajati.app']);
const startup=run(['shell','am','start','-W','-n','com.darajati.app/.MainActivity']);
let xml='';
for(let i=0;i<20;i++){
  run(['shell','uiautomator','dump','/sdcard/darajati-release-ui.xml']);
  xml=run(['shell','cat','/sdcard/darajati-release-ui.xml']);
  if(xml.includes('أحدث الدراجات'))break;
  await new Promise(r=>setTimeout(r,1000));
}
assert.ok(xml.includes('أحدث الدراجات'),'Signed APK renders the live home screen');
assert.ok(!xml.includes("isn't responding"),'No Android ANR dialog');
run(['shell','screencap','-p','/sdcard/darajati-release.png']);
run(['pull','/sdcard/darajati-release.png','.test-production/android/release-device.png']);
const report={success:true,version:'1.0',versionCode:13,package:'com.darajati.app',nativeActivityMs:Number(startup.match(/TotalTime:\s*(\d+)/)?.[1]),homeVisible:true};
fs.writeFileSync('.test-production/android/release-smoke.json',JSON.stringify(report,null,2));
console.log(JSON.stringify(report));
