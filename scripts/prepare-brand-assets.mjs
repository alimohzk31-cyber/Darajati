import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import sharp from 'sharp';
const root=path.resolve(import.meta.dirname,'..');
const source=path.join(root,'branding/official-logo-transparent.png');
if(!fs.existsSync(source))throw Error('The transparent official logo is required; never generate a substitute.');
const original=fs.readFileSync(source);const originalHash=crypto.createHash('sha256').update(original).digest('hex');
const background={r:244,g:246,b:249,alpha:1};const transparent={r:0,g:0,b:0,alpha:0};
const outputs=[];
async function output(relative,buffer){const file=path.join(root,relative);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,buffer);const meta=await sharp(buffer).metadata().catch(()=>({}));outputs.push({path:relative,bytes:buffer.length,width:meta.width,height:meta.height,sha256:crypto.createHash('sha256').update(buffer).digest('hex')});}
async function padded(canvas,subject,bg=transparent){const image=await sharp(original).rotate().resize(subject,subject,{fit:'inside',kernel:'lanczos3'}).png().toBuffer();return sharp({create:{width:canvas,height:canvas,channels:4,background:bg}}).composite([{input:image,gravity:'centre'}]).png({compressionLevel:9}).toBuffer();}
// Preserve the complete extracted artwork; no cropping, recoloring or distortion.
for(const size of [16,32,48])await output(`public/favicon-${size}.png`,await sharp(original).resize(size,size,{fit:'contain',background:transparent}).png({compressionLevel:9}).toBuffer());
for(const size of [192,512])await output(`public/pwa-${size}x${size}.png`,await padded(size,size));
await output('public/pwa-maskable-512x512.png',await padded(512,396,background));
await output('public/apple-touch-icon.png',await padded(180,180));
await output('public/brand/header-mark.webp',await sharp(original).resize(144,144,{fit:'contain',background:transparent}).webp({quality:95,effort:6}).toBuffer());
// The extracted artwork has transparent corners. Keep its contours in the 66dp safe circle
// at a 64dp subject size, filling the visible 72dp icon without the old navy border.
await output('android/app/src/main/res/drawable-nodpi/brand_icon.png',await padded(432,256,transparent));
await output('android/app/src/main/res/drawable-nodpi/brand_splash.png',await padded(432,256,transparent));
for(const [density,size]of [['mdpi',48],['hdpi',72],['xhdpi',96],['xxhdpi',144],['xxxhdpi',192]]){
 await output(`android/app/src/main/res/mipmap-${density}/ic_launcher.png`,await padded(size,size));
 await output(`android/app/src/main/res/mipmap-${density}/ic_launcher_round.png`,await padded(size,Math.round(size*.94)));
}
await output('release/android/store-assets/google-play-icon-512.png',await padded(512,512,background));
await output('release/android/store-assets/uptodown-icon-512.png',await padded(512,512));
await output('release/android/store-assets/official-logo-1024.png',await padded(1024,1024));
const faviconFrames=await Promise.all([16,32,48].map(size=>sharp(original).resize(size,size,{fit:'contain',background:transparent}).png().toBuffer()));
const header=Buffer.alloc(6+16*faviconFrames.length);header.writeUInt16LE(1,2);header.writeUInt16LE(faviconFrames.length,4);let offset=header.length;
faviconFrames.forEach((bytes,i)=>{const entry=6+16*i;header[entry]=[16,32,48][i];header[entry+1]=[16,32,48][i];header.writeUInt16LE(1,entry+4);header.writeUInt16LE(32,entry+6);header.writeUInt32LE(bytes.length,entry+8);header.writeUInt32LE(offset,entry+12);offset+=bytes.length;});
fs.writeFileSync(path.join(root,'public/favicon.ico'),Buffer.concat([header,...faviconFrames]));
const svgImage=await sharp(original).resize(256,256,{fit:'contain',background:transparent}).webp({quality:95}).toBuffer();
fs.writeFileSync(path.join(root,'public/icon.svg'),`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><title>دراجتي</title><image width="256" height="256" href="data:image/webp;base64,${svgImage.toString('base64')}"/></svg>\n`);
fs.writeFileSync(path.join(root,'branding/identity.json'),JSON.stringify({source:'official-logo-transparent.png',sourceSha256:originalHash,referenceOriginal:'official-logo-original.png',referenceOriginalUnmodified:true,backgroundRemoved:true,noCropping:true,iconBackground:'#F4F6F9',adaptiveCanvasDp:108,adaptiveSafeCircleDp:66,adaptiveSubjectDp:64,outputs},null,2));
fs.mkdirSync(path.join(root,'release/branding'),{recursive:true});fs.copyFileSync(path.join(root,'branding/identity.json'),path.join(root,'release/branding/asset-verification.json'));
console.log(JSON.stringify({sourceSha256:originalHash,assets:outputs.length,totalBytes:outputs.reduce((sum,item)=>sum+item.bytes,0)}));
