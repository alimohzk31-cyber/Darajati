// Replace only an obsolete application document, never user storage or a draft.
export function watchApplicationUpdates(){
 if(!('serviceWorker' in navigator))return;
 let controlled=Boolean(navigator.serviceWorker.controller),pending=true,checking=false;
 const entry=document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.getAttribute('src');
 const safe=()=>navigator.onLine&&document.visibilityState==='visible'&&!document.querySelector('form,[aria-modal="true"],.admin-workspace,.voice-search-button[aria-pressed="true"]')&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName||'');
 const check=async()=>{
  if(!pending||checking||!entry||!safe())return;
  checking=true;
  try{
   const response=await fetch(`${import.meta.env.BASE_URL}index.html`,{cache:'no-store'});
   if(!response.ok)return;
   const html=await response.text();const next=new DOMParser().parseFromString(html,'text/html').querySelector('script[type="module"][src]')?.getAttribute('src');
   if(next&&next!==entry&&safe()){pending=false;window.location.reload();}
   else if(next===entry)pending=false;
  }catch{/* Offline keeps the current application and all saved data. */}
  finally{checking=false;}
 };
 navigator.serviceWorker.addEventListener('controllerchange',()=>{if(controlled){pending=true;void check();}controlled=true;});
 document.addEventListener('focusout',()=>window.setTimeout(check,250));
 document.addEventListener('visibilitychange',check);window.addEventListener('online',check);
 // Also check an already-controlled document: activation may precede this listener.
 window.setTimeout(check,0);
 window.setInterval(check,10000);
}
