import sharp from 'sharp';

// Derived bytes only; originals in Storage are never modified.
const variants = new Map<string, Buffer>();
const pending = new Map<string, Promise<Buffer>>();
let size = 0;
export function cachedImageVariant(key: string, width: number): Buffer | undefined {
 const id = `${key}:${width}`;
 const cached = variants.get(id);
 if(cached){variants.delete(id);variants.set(id,cached);}
 return cached;
}
export async function imageVariant(key: string, original: Buffer, width: number): Promise<Buffer> {
 const id = `${key}:${width}`;
 const cached = cachedImageVariant(key, width);
 if (cached) return cached;
 const running = pending.get(id); if (running) return running;
 const task = sharp(original, {limitInputPixels: 40_000_000}).rotate().resize({width, withoutEnlargement:true}).webp({quality:80}).toBuffer().then(bytes => {
  if(bytes.length <= 4*1024*1024){variants.set(id,bytes);size+=bytes.length;
   while(size>32*1024*1024){const oldest=variants.keys().next().value!;size-=variants.get(oldest)!.length;variants.delete(oldest);}}
  return bytes;
 }).finally(()=>pending.delete(id));
 pending.set(id,task); return task;
}
