import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const root=path.resolve(import.meta.dirname,'..');
const out=path.join(root,'release/android');
const java='C:/Program Files/Eclipse Adoptium/jdk-21.0.12.101-hotspot/bin/java.exe';
function run(exe,args,cwd=root){const r=spawnSync(exe,args,{cwd,encoding:'utf8',timeout:120000,maxBuffer:8*1024*1024});assert.equal(r.status,0,'Android verification command failed; private configuration was not printed');return r.stdout;}
const apk=run(java,['-jar','C:/Android/sdk/build-tools/35.0.0/lib/apksigner.jar','verify','--verbose','--print-certs','Darajati.apk'],out);
assert.match(apk,/Verifies/);assert.match(apk,/v2\): true/);
const cert=apk.match(/certificate SHA-256 digest: ([a-f0-9]+)/)[1];
assert.equal(cert,'b5badb1baef00412da0908fef198874fa87532777a34dcf3b0e73aa37a5d3355','Release uses the original Android signing certificate');
const bundle=run('C:/Program Files/Eclipse Adoptium/jdk-21.0.12.101-hotspot/bin/jarsigner.exe',['-verify','Darajati.aab'],out);assert.match(bundle,/jar verified/);
const bundleCertificate=run('C:/Program Files/Eclipse Adoptium/jdk-21.0.12.101-hotspot/bin/keytool.exe',['-J-Duser.language=en','-J-Duser.country=US','-printcert','-jarfile','Darajati.aab'],out);
const bundleCert=bundleCertificate.match(/SHA256:\s*([A-F0-9:]+)/)[1].replaceAll(':','').toLowerCase();assert.equal(bundleCert,cert,'APK and AAB share the original release certificate');
run(java,['-jar','.test-production/android-tools/bundletool.jar','validate','--bundle=release/android/Darajati.aab']);
const badging=run('C:/Android/sdk/build-tools/35.0.0/aapt2.exe',['dump','badging','Darajati.apk'],out);
assert.match(badging,/package: name='com\.darajati\.app' versionCode='10' versionName='1.0.10'/);assert.match(badging,/targetSdkVersion:'36'/);assert.doesNotMatch(badging,/application-debuggable/);
const python=path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe');
const scan=spawnSync(python,['-'],{cwd:root,encoding:'utf8',timeout:60000,input:`import zipfile,json,re,pathlib,hashlib
root=pathlib.Path.cwd()
secrets=[]
for filename in ['.env','railway.env','render.env']:
 p=root/filename
 if p.exists():
  for line in p.read_text(encoding='utf-8-sig').splitlines():
   if '=' not in line or line.lstrip().startswith('#'):continue
   key,value=line.split('=',1);value=value.strip().strip('"').strip("'")
   if re.search(r'SECRET|PASSWORD|SERVICE_ROLE|DATABASE_URL|TOKEN|API_KEY',key,re.I) and len(value)>15:secrets.append(value.encode())
result={'secretValueMatches':0,'privateFileNames':0,'nativeLibraries':0,'files':0,'bundleCertificateSha256':None}
for name in ['Darajati.apk','Darajati.aab']:
 with zipfile.ZipFile(root/'release'/'android'/name) as z:
  for item in z.infolist():
   result['files']+=1
   if item.filename.endswith('.so'):result['nativeLibraries']+=1
   if re.search(r'(^|/)(\\.env|railway\\.env|render\\.env|[^/]+\\.(p12|jks|keystore))$',item.filename,re.I):result['privateFileNames']+=1
   data=z.read(item)
   result['secretValueMatches']+=sum(s in data for s in secrets)
print(json.dumps(result))
`});assert.equal(scan.status,0,'Private-package scan completed');const packageScan=JSON.parse(scan.stdout);assert.equal(packageScan.secretValueMatches,0);assert.equal(packageScan.privateFileNames,0);assert.equal(packageScan.nativeLibraries,0);
packageScan.bundleCertificateSha256=bundleCert;
const report={verifiedAt:new Date().toISOString(),success:true,applicationId:'com.darajati.app',versionName:'1.0.0',versionCode:1,minSdk:26,targetSdk:36,releaseDebuggable:false,certificateSha256:cert,apkSignatureV2:true,aabJarSignature:true,bundletoolValidation:true,packageScan,artifacts:['Darajati.apk','Darajati.aab'].map(name=>{const data=fs.readFileSync(path.join(out,name));return{name,path:path.join(out,name),bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')};})};
report.versionName=badging.match(/versionName='([^']+)'/)[1];
report.versionCode=Number(badging.match(/versionCode='(\d+)'/)[1]);
fs.writeFileSync(path.join(out,'package-verification.json'),JSON.stringify(report,null,2));
console.log(JSON.stringify(report));
