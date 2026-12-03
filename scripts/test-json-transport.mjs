import assert from 'node:assert/strict';import {fetchJsonResponse} from '../src/utils/jsonTransport.ts';
const original=globalThis.fetch;let calls=0;
try{
 globalThis.fetch=async(_url,options)=>{calls++;return new Response(new ReadableStream({start(controller){options.signal.addEventListener('abort',()=>controller.error(new DOMException('Aborted','AbortError')),{once:true});}}));};
 const caller=new AbortController();let at=performance.now();await assert.rejects(fetchJsonResponse('/stalled-body',{signal:caller.signal},40),{name:'AbortError'});assert.ok(performance.now()-at<500);assert.equal(caller.signal.aborted,false);assert.equal(calls,1);
 const cancel=new AbortController();const pending=fetchJsonResponse('/cancelled',{signal:cancel.signal},1000);cancel.abort();await assert.rejects(pending,{name:'AbortError'});assert.equal(calls,2);
 globalThis.fetch=async()=>new Response('{"ok":true}');assert.deepEqual((await fetchJsonResponse('/ok',{},1000)).data,{ok:true});
 globalThis.fetch=async()=>new Response('<html>gateway error</html>');assert.equal((await fetchJsonResponse('/invalid',{},1000)).data,null);
 globalThis.fetch=async(_url,options)=>{calls++;assert.equal(options.method,'POST');return new Response(new ReadableStream({start(controller){options.signal.addEventListener('abort',()=>controller.error(new DOMException('Aborted','AbortError')),{once:true});}}));};
 await assert.rejects(fetchJsonResponse('/mutation',{method:'POST'},40),{name:'AbortError'});assert.equal(calls,3,'A failed mutation is never replayed');
 console.log('PASS: Deadline covers stalled bodies even with caller signal; caller cancellation works; valid/invalid JSON preserve behavior; mutations are sent once');
}finally{globalThis.fetch=original;}
