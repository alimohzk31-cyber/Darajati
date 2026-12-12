// Start before React/offline-store initialization so an early browser event is not lost.
export interface InstallPrompt extends Event {
 prompt:()=>Promise<void>;
 userChoice:Promise<{outcome:'accepted'|'dismissed';platform:string}>;
}
type RelatedApp={platform?:string;id?:string;url?:string};
const installedKey='darajati-install-confirmed-v1',dismissedKey='darajati-install-dismissed-until-v1';
const modes=['standalone','fullscreen','minimal-ui','window-controls-overlay'];
const listeners=new Set<()=>void>();
const read=(key:string)=>{try{return localStorage.getItem(key);}catch{return null;}};
const write=(key:string,value:string|null)=>{try{if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,value);}catch{/* Storage may be unavailable in private mode. */}};
let promptOnExternalArrival=new URL(location.href).searchParams.get('darajati_install')==='1';
if(promptOnExternalArrival){
 const cleanUrl=new URL(location.href);cleanUrl.searchParams.delete('darajati_install');
 history.replaceState(history.state,'',cleanUrl.pathname+cleanUrl.search+cleanUrl.hash);
 write(dismissedKey,null);
}
export function installedLaunch(){
 // Generic Android WebViews are also used by Facebook/Instagram/TikTok and
 // do not mean the PWA is installed. Only the native Darajati wrapper is a
 // positive user-agent signal; installed PWAs use display-mode/standalone.
 return modes.some(mode=>matchMedia(`(display-mode: ${mode})`).matches)||(navigator as Navigator&{standalone?:boolean}).standalone===true||/DarajatiAndroid\//i.test(navigator.userAgent);
}
// A previously confirmed install prevents a duplicate button after a normal
// browser reopen; a fresh beforeinstallprompt event below clears this hint if
// the user later uninstalls the app.
let confirmed=installedLaunch()||read(installedKey)==='1',related=false,accepted=false;
if(confirmed)write(installedKey,'1');
// Persisted hints are never evidence that an app is currently installed.
let snapshot={installed:confirmed,prompt:null as InstallPrompt|null,checking:true};
function publish(){snapshot={...snapshot,installed:confirmed||related||accepted};if(snapshot.installed)snapshot.prompt=null;listeners.forEach(fn=>fn());}
function confirm(){confirmed=true;write(installedKey,'1');write(dismissedKey,null);publish();}
let relatedCheck:Promise<void>|undefined;
function checkRelated(){
 if(relatedCheck)return relatedCheck;
 const method=(navigator as Navigator&{getInstalledRelatedApps?:()=>Promise<RelatedApp[]>}).getInstalledRelatedApps;
 relatedCheck=(async()=>{
  await Promise.resolve(); // Assign the shared promise before a no-API check can finish.
  try{
   if(method){
    const apps=await Promise.race([method.call(navigator),new Promise<RelatedApp[]>((_,reject)=>setTimeout(()=>reject(Error('Detection timeout')),2500))]);
    related=apps.some(app=>app.platform==='play'&&app.id==='com.darajati.app'||app.platform==='webapp'&&(app.id===new URL(import.meta.env.BASE_URL,location.origin).href||app.url===new URL('manifest.webmanifest',new URL(import.meta.env.BASE_URL,location.origin)).href));
    if(related)write(installedKey,'1');
   }
  }catch{/* An unsupported detector is not proof of installation or removal. */}
  finally{snapshot={...snapshot,checking:false};publish();relatedCheck=undefined;}
 })();return relatedCheck;
}
window.addEventListener('beforeinstallprompt',event=>{
 event.preventDefault();
 void(async()=>{
  await checkRelated();
  if(installedLaunch()||related||accepted)return;
  if(confirmed){confirmed=false;write(installedKey,null);}
  // A fresh browser installability event can correct a stale hint after uninstall.
  write(installedKey,null);
  const mayShow=promptOnExternalArrival||Number(read(dismissedKey)||0)<=Date.now();
  snapshot={...snapshot,prompt:mayShow?event as InstallPrompt:null};publish();
  if(promptOnExternalArrival&&mayShow){promptOnExternalArrival=false;void requestInstallation().catch(()=>{});}
 })();
});
window.addEventListener('appinstalled',confirm);
const refresh=()=>{if(installedLaunch())confirm();void checkRelated();};
modes.forEach(mode=>matchMedia(`(display-mode: ${mode})`).addEventListener('change',refresh));
window.addEventListener('pageshow',refresh);window.addEventListener('focus',refresh);
window.addEventListener('storage',event=>{if(event.key===installedKey)refresh();else if(event.key===dismissedKey)publish();});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refresh();});
void checkRelated();
export const subscribeInstallation=(listener:()=>void)=>{listeners.add(listener);return()=>{listeners.delete(listener);};};
export const getInstallation=()=>snapshot;
export async function requestInstallation(){
 const prompt=snapshot.prompt;if(!prompt||snapshot.installed)return;
 snapshot={...snapshot,prompt:null};publish();
 try{
  await prompt.prompt();const choice=await prompt.userChoice;
  if(choice.outcome==='accepted')accepted=true;
  else write(dismissedKey,String(Date.now()+7*86400000));
 }catch(error){
  // If Chrome required another tap, keep the captured prompt for the visible
  // install button so it can be retried inside a user gesture.
  if(!snapshot.installed)snapshot={...snapshot,prompt};
  throw error;
 }finally{publish();}
}
