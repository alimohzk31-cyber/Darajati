export function watchApplicationUpdates(){
 if(!('serviceWorker' in navigator)||import.meta.env.DEV)return;
 let checking=false,reloading=false,lastReload='',lastClean=0;
 try{lastReload=sessionStorage.getItem('darajati-update-reloaded')||'';}catch{}
 const safe=()=>navigator.onLine&&document.visibilityState==='visible'&&!document.querySelector('form,[aria-modal="true"],.admin-workspace,.voice-search-button[aria-pressed="true"],[aria-busy="true"]')&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName||'');
 const check=async()=>{
  const worker=navigator.serviceWorker.controller;
  if(!worker||checking||reloading||!safe())return;
  checking=true;
  try{
   const next=await new Promise<string|undefined>(resolve=>{
    const channel=new MessageChannel();const timer=setTimeout(()=>{channel.port1.close();resolve(undefined);},2000);
    channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(e.data?.build);};
    worker.postMessage({type:'VERSION'},[channel.port2]);
   });
   if(next&&next!==__DARAJATI_BUILD__&&next!==lastReload&&safe()){
    reloading=true;try{sessionStorage.setItem('darajati-update-reloaded',next);}catch{}
    window.location.reload();
   }else if(next===__DARAJATI_BUILD__){
    if(lastReload){lastReload='';try{sessionStorage.removeItem('darajati-update-reloaded');}catch{}}
    if(Date.now()-lastClean>60000){lastClean=Date.now();worker.postMessage({type:'CLEAN_SHELLS'});}
   }
  }finally{checking=false;}
 };
 navigator.serviceWorker.addEventListener('message',event=>{
  if(event.data?.type==='DOCUMENT_BUILD')event.ports[0]?.postMessage({build:__DARAJATI_BUILD__});
 });
 navigator.serviceWorker.addEventListener('controllerchange',()=>void check());
 document.addEventListener('focusout',()=>window.setTimeout(check,250));
 document.addEventListener('visibilitychange',()=>void check());
 window.addEventListener('online',()=>void check());window.addEventListener('focus',()=>void check());
 window.setTimeout(check,0);
 // A just-reloaded client can briefly remain in clients.matchAll; retry cleanup once.
 window.setTimeout(()=>navigator.serviceWorker.controller?.postMessage({type:'CLEAN_SHELLS'}),5000);
 window.setInterval(check,10000);
}
