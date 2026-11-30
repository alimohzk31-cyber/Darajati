import fs from 'node:fs';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
const adb='C:/Android/sdk/platform-tools/adb.exe',serial='emulator-5560',pkg='com.darajati.app';
const report={success:false,environment:'Android 15 emulator; original signed release APK; production read-only',checks:[]};
function run(args){const r=spawnSync(adb,['-s',serial,...args],{encoding:'utf8',timeout:120000});assert.equal(r.status,0,'Android verification command failed: '+args[0]);return r.stdout;}
const pass=name=>{report.checks.push(name);console.log('PASS: '+name);};
function metadata(){const s=run(['shell','dumpsys','package',pkg]);return{firstInstall:s.match(/firstInstallTime=(.+)/)?.[1]?.trim(),version:s.match(/versionName=([^\s]+)/)?.[1],dataDir:s.match(/dataDir=([^\s]+)/)?.[1]};}
async function home(){run(['shell','am','force-stop',pkg]);run(['shell','am','start','-W','-n',pkg+'/.MainActivity']);let xml='';for(let i=0;i<25;i++){run(['shell','uiautomator','dump','/sdcard/darajati-installation.xml']);xml=run(['shell','cat','/sdcard/darajati-installation.xml']);if(xml.includes("System UI isn't responding")){run(['shell','input','tap','200','610']);continue;}if(xml.includes('أحدث الدراجات'))break;await new Promise(r=>setTimeout(r,1000));}assert.ok(xml.includes('أحدث الدراجات'),'Installed APK renders the official home screen');assert.ok(!xml.includes('تثبيت التطبيق'),'No installation button inside APK');return xml;}
try{
 const before=metadata();assert.ok(before.firstInstall&&before.dataDir);report.previousVersion=before.version;
 run(['install','-r','release/android/Darajati.apk']);const after=metadata();assert.equal(after.version,'1.0.7');assert.equal(after.firstInstall,before.firstInstall);assert.equal(after.dataDir,before.dataDir);
 pass('Signed APK upgrades in place to 1.0.7; original install time, package and app data directory are preserved');
 await home();pass('Updated signed APK opens the official site without an installation button');
 run(['reboot']);let ready=false;
 for(let i=0;i<180;i++){try{if(run(['shell','getprop','sys.boot_completed']).trim()==='1'){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,1000));}
 assert.ok(ready,'Android reboot completed');assert.equal(metadata().firstInstall,before.firstInstall);
 const launcher=run(['shell','cmd','package','resolve-activity','--brief','-a','android.intent.action.MAIN','-c','android.intent.category.LAUNCHER',pkg]);assert.ok(launcher.includes(pkg+'/.MainActivity'));
 await home();pass('After Android reboot, the launcher icon/activity and upgraded APK remain installed and reopen without an install button');
 report.success=true;
}catch(error){report.error=error.message;console.error('FAIL: '+error.message);process.exitCode=1;}
finally{fs.writeFileSync('.test-production/android-installation-results.json',JSON.stringify(report,null,2));}
