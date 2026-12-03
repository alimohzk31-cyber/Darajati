// A slow/paused consumer retains one running value and one latest replacement.
// No chain of obsolete snapshots or media batches is retained.
export function latestTask<T>(work:(value:T,isCurrent:()=>boolean)=>Promise<void>,onError?:(error:unknown)=>void){
 let pending:T|undefined,hasPending=false,version=0,running:Promise<void>|undefined;
 const start=():Promise<void>=>{
  if(running)return running;
  running=Promise.resolve().then(async()=>{
   while(hasPending){const value=pending as T,at=version;pending=undefined;hasPending=false;try{await work(value,()=>at===version);}catch(error){onError?.(error);}}
  }).finally(()=>{running=undefined;if(hasPending)void start();});
  return running;
 };
 return {push(value:T){pending=value;hasPending=true;version++;return start();},async flush(){while(running||hasPending)await(running||start());}};
}
