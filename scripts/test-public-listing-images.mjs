import fs from 'node:fs';import assert from 'node:assert/strict';import sharp from 'sharp';
const base=process.env.TEST_BASE_URL||'http://localhost:3002';
const listingResponse=await fetch(base+'/api/search');assert.ok(listingResponse.ok);const result=await listingResponse.json();assert.ok(result.items.length);
const urls=[...new Set(result.items.flatMap(listing=>listing.images.map(image=>image.url)))];let variants=0;
// Bounded concurrency; production verification is read-only.
for(let start=0;start<urls.length;start+=3)await Promise.all(urls.slice(start,start+3).map(async url=>{
 for(const suffix of ['', '?w=480','?w=960']){const response=await fetch(new URL(url+suffix,base));assert.equal(response.status,200,'Public original/thumbnail must be accessible');assert.equal(response.headers.get('x-darajati-media-scope'),'public');const metadata=await sharp(Buffer.from(await response.arrayBuffer())).metadata();assert.ok(metadata.width&&metadata.height);variants++;}
}));
const report={success:true,base,listings:result.items.length,uniquePhotos:urls.length,decodedOriginalsAndVariants:variants};fs.writeFileSync('.test-production/public-listing-images.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
