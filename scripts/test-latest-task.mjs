import assert from 'node:assert/strict';import {latestTask} from '../src/utils/latestTask.ts';
let release;const paused=new Promise(resolve=>release=resolve),seen=[];let active=0,maxActive=0;
const queue=latestTask(async(value,isCurrent)=>{active++;maxActive=Math.max(maxActive,active);seen.push(value);if(value===0){await paused;assert.equal(isCurrent(),false);}active--;});
const first=queue.push(0);await Promise.resolve();let last;for(let i=1;i<=10000;i++)last=queue.push(i);assert.equal(first,last);release();await queue.flush();assert.deepEqual(seen,[0,10000]);assert.equal(maxActive,1);
let errors=0;const recovery=latestTask(async value=>{if(value===1)throw Error('Injected failure');seen.push(value);},()=>errors++);await recovery.push(1);await recovery.push(2);await recovery.flush();assert.equal(errors,1);assert.equal(seen.at(-1),2);console.log('PASS: 10,000 queued updates retain only running/latest work, remain serial, flush the latest value, and recover after failure');
