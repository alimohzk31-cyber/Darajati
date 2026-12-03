// One deadline covers headers AND response body, including cancellable searches.
export async function fetchJsonResponse(url:string,options:RequestInit,timeoutMs:number){
 const controller=new AbortController();
 const cancel=()=>controller.abort(options.signal?.reason);
 if(options.signal?.aborted)cancel();else options.signal?.addEventListener('abort',cancel,{once:true});
 const timer=setTimeout(()=>controller.abort(),timeoutMs);
 try{
  const response=await fetch(url,{...options,signal:controller.signal});
  if(response.status>=500){void response.body?.cancel().catch(()=>{});return{response,data:null};}
  let data:any=null;
  try{data=await response.json();}catch(error){if(controller.signal.aborted)throw error;}
  return {response,data};
 }finally{clearTimeout(timer);options.signal?.removeEventListener('abort',cancel);}
}
