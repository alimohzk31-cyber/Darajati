import { Worker } from 'node:worker_threads';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs/promises';
const require = createRequire(import.meta.url);
let active = 0;
const workerSource = String.raw `
const {parentPort,workerData}=require('node:worker_threads');
const fs=require('node:fs/promises');
(async()=>{let info;try{
 const imported=await import(workerData.moduleUrl);
 const factory=imported.mediaInfoFactory||imported.default?.mediaInfoFactory||imported.default?.default||imported.default;
 info=await factory({format:'object'});
 const bytes=await fs.readFile(workerData.path);
 const result=await info.analyzeData(bytes.length,(size,offset)=>new Uint8Array(bytes.subarray(offset,offset+size)));
 const tracks=result.media?.track||[];
 const general=tracks.find(t=>t['@type']==='General');
 const video=tracks.find(t=>t['@type']==='Video');
 const allowed=workerData.webm?general?.Format==='WebM':['MPEG-4','QuickTime'].includes(general?.Format);
 parentPort.postMessage(Boolean(allowed&&video&&Number(video.Width)>0&&Number(video.Height)>0&&Number(video.Width)*Number(video.Height)<=40000000&&video.Format));
 }catch{parentPort.postMessage(false);}finally{if(info)info.close();}
})();
`;
export async function validateUploadedVideo(file: {
    path: string;
    filename: string;
    mimetype: string;
}): Promise<boolean> {
    const webm = file.mimetype === 'video/webm';
    const ext = file.filename.toLowerCase().split('.').pop();
    if (!(webm ? ext === 'webm' : file.mimetype === 'video/mp4' ? ext === 'mp4' : file.mimetype === 'video/quicktime' && ext === 'mov'))
        return false;
    const stat = await fs.stat(file.path);
    if (stat.size < 512 || stat.size > 35 * 1024 * 1024 || active >= 2)
        return false;
    active++;
    try {
        return await new Promise<boolean>(resolve => {
            let finished = false;
            const worker = new Worker(workerSource, { eval: true, workerData: { path: file.path, webm, moduleUrl: pathToFileURL(require.resolve('mediainfo.js')).href }, resourceLimits: { maxOldGenerationSizeMb: 128 } });
            const done = (ok: boolean) => { if (finished)
                return; finished = true; clearTimeout(timer); void worker.terminate().finally(() => resolve(ok)); };
            const timer = setTimeout(() => done(false), 10000);
            worker.once('message', value => done(value === true));
            worker.once('error', () => done(false));
            worker.once('exit', () => done(false));
        });
    }
    finally {
        active--;
    }
}
