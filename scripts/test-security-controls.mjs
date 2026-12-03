import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import {validateUploadedVideo} from '../server/videoInspector.ts';
import {createRateLimit,normalizeUploadedImage,securityHeaders} from '../server/security.ts';
const checks=[];const pass=name=>{checks.push(name);console.log('PASS: '+name);};
function invoke(middleware,ip='test'){let next=false;let status=200;const headers={};const response={setHeader(k,v){headers[k]=v;},status(n){status=n;return this;},json(){}};middleware({ip,socket:{},secure:true},response,()=>next=true);return{next,status,headers};}
const limit=createRateLimit(2,60000,2);assert.equal(invoke(limit).next,true);assert.equal(invoke(limit).next,true);const blocked=invoke(limit);assert.equal(blocked.status,429);assert.ok(Number(blocked.headers['Retry-After'])>0);assert.equal(invoke(limit,'second').next,true);assert.equal(invoke(limit,'third').status,429);assert.equal(invoke(limit).status,429);pass('Rate limits block excess requests, bound identities and do not evict active limits');
const old=process.env.NODE_ENV;process.env.NODE_ENV='production';const headers=invoke(securityHeaders).headers;process.env.NODE_ENV=old;assert.equal(headers['Permissions-Policy'],'camera=(), microphone=(self), geolocation=()');assert.equal(headers['X-Frame-Options'],'DENY');assert.match(headers['Content-Security-Policy'],/frame-ancestors 'none'/);assert.match(headers['Content-Security-Policy'],/script-src 'self';/);assert.equal(headers['Strict-Transport-Security'],'max-age=31536000');pass('Production CSP, clickjacking protection and HTTPS HSTS are enabled');
const dir=await fs.mkdtemp(path.resolve('.test-production/security-image-'));try{
 const good=await sharp({create:{width:32,height:32,channels:3,background:'#237aca'}}).jpeg().toBuffer();const file={path:path.join(dir,'image.jpg'),filename:'image.jpg',mimetype:'image/jpeg'};await fs.writeFile(file.path,Buffer.concat([good,Buffer.from('SECURITY_POLYGLOT_TRAILER')]));assert.equal(await normalizeUploadedImage(file),true);assert.equal((await fs.readFile(file.path)).includes(Buffer.from('SECURITY_POLYGLOT_TRAILER')),false);pass('Valid images are decoded and rewritten; trailing injected data is discarded');
 await fs.writeFile(file.path,Buffer.from([0x89,0x50,0x4e,0x47,13,10,26,10,0,0,0,0,0,0,0,0]));assert.equal(await normalizeUploadedImage({...file,filename:'fake.png',mimetype:'image/png'}),false);pass('Magic-byte-only corrupt images are rejected');
 await fs.writeFile(file.path,good);assert.equal(await normalizeUploadedImage({...file,filename:'fake.png',mimetype:'image/png'}),false);assert.equal(await normalizeUploadedImage({...file,filename:'fake.webp'}),false);pass('Image decoder format, MIME and filename extension must agree');
 const fakeVideo=path.join(dir,'fake.mp4');const container=Buffer.alloc(512);container.writeUInt32BE(512,0);container.write('ftyp',4);container.write('isom',8);await fs.writeFile(fakeVideo,container);assert.equal(await validateUploadedVideo({path:fakeVideo,filename:'fake.mp4',mimetype:'video/mp4'}),false);
 assert.equal(await validateUploadedVideo({path:'.test-production/diagnostic-video.webm',filename:'valid.webm',mimetype:'video/webm'}),true);
 assert.equal(await validateUploadedVideo({path:'.test-production/diagnostic-video.webm',filename:'wrong.mp4',mimetype:'video/mp4'}),false);pass('Video inspection accepts genuine WebM, rejects fake MP4 and mismatched containers');
}finally{for(const f of await fs.readdir(dir))await fs.unlink(path.join(dir,f));await fs.rmdir(dir);}
await fs.mkdir('.test-production/security-audit',{recursive:true});await fs.writeFile('.test-production/security-audit/controls.json',JSON.stringify({success:true,checks},null,2));
