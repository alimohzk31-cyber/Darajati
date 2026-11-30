import fs from 'node:fs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {start,server,changeWorkerRevision} from './test-installation.mjs';
const base='http://localhost:3010',manifestId=base+'/';
const profile='.test-production/pwa-install-profile';
const report={success:false,checks:[],environment:'Actual Chrome PWA installation in an isolated desktop profile'};
let context,cdp,installed=false;
const pass=name=>{report.checks.push(name);console.log('PASS: '+name);};
async function open(){context=await chromium.launchPersistentContext(profile,{channel:'chrome',headless:false,args:['--window-position=-20000,-20000','--no-first-run']});cdp=await context.browser().newBrowserCDPSession();}
async function launch(){const target=await cdp.send('PWA.launch',{manifestId});for(let i=0;i<100;i++){for(const page of context.pages())if(page.url().startsWith(base)&&await page.evaluate(()=>matchMedia('(display-mode: standalone)').matches))return page;await new Promise(r=>setTimeout(r,100));}fs.writeFileSync('.test-production/pwa-target-debug.json',JSON.stringify({target,targets:await cdp.send('Target.getTargets'),pages:await Promise.all(context.pages().map(async p=>({url:p.url(),mode:await p.evaluate(()=>['standalone','minimal-ui','browser'].filter(m=>matchMedia(`(display-mode: ${m})`).matches))})))},null,2));throw Error('Installed standalone window did not open');}
try{
 await start();await open();let page=await context.newPage();await page.goto(base);await cdp.send('PWA.install',{manifestId,installUrlOrBundleUrl:base+'/'});installed=true;
 await cdp.send('PWA.changeAppUserSettings',{manifestId,displayMode:'standalone'});
 page=await launch();await page.waitForFunction(()=>!!document.querySelector('#root')?.textContent);assert.equal(await page.getByRole('button',{name:'تثبيت التطبيق',exact:true}).count(),0);
 pass('Chrome installs the real manifest and launches the app in standalone mode without an install button');
 const tab=await context.newPage();await tab.goto(base);const related=await tab.evaluate(async()=>await navigator.getInstalledRelatedApps?.());assert.ok(related?.some(app=>app.platform==='webapp'),'Browser recognizes the real installed related PWA');await tab.close();
 pass('The ordinary browser detects the actual installed PWA through getInstalledRelatedApps');
 await page.evaluate(()=>localStorage.setItem('pwa-restart-test','preserved'));
 await page.evaluate(()=>navigator.serviceWorker.register('/sw.js',{scope:'/',updateViaCache:'none'}));await page.waitForFunction(()=>!!navigator.serviceWorker.controller);changeWorkerRevision();await page.evaluate(async()=>{const registration=await navigator.serviceWorker.ready;await new Promise(async(resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Installed worker update timeout')),20000);navigator.serviceWorker.addEventListener('controllerchange',()=>{clearTimeout(timer);resolve();},{once:true});await registration.update();});});await cdp.send('PWA.getOsAppState',{manifestId});
 pass('The installed PWA updates its real worker without reinstalling or losing its OS registration');
 await page.close();page=await launch();assert.equal(await page.evaluate(()=>localStorage.getItem('pwa-restart-test')),'preserved');
 pass('Close and reopen retains the installed PWA and local state');
 await context.close();context=null;await open();await cdp.send('PWA.getOsAppState',{manifestId});page=await launch();assert.equal(await page.evaluate(()=>localStorage.getItem('pwa-restart-test')),'preserved');
 assert.equal(await page.getByRole('button',{name:'تثبيت التطبيق',exact:true}).count(),0);
 pass('PWA installation and standalone launch survive complete Chrome process restart');
 report.success=true;
}catch(error){report.error=error.message;process.exitCode=1;console.error('FAIL: '+error.message);}
finally{
 if(installed){try{if(!context)await open();await cdp.send('PWA.uninstall',{manifestId});report.testInstallationRemoved=true;}catch(error){report.cleanupError=error.message;process.exitCode=1;}}
 await context?.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync('.test-production/pwa-installed-results.json',JSON.stringify(report,null,2));
}
