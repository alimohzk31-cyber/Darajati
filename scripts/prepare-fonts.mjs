import fs from 'node:fs/promises';
// Same Cairo family and weights as the original UI, served locally for cold/offline startup.
const directory = new URL('../public/fonts/', import.meta.url);
await fs.mkdir(directory, {recursive:true});
const response = await fetch('https://fonts.googleapis.com/css2?family=Cairo:wght@400..800&display=swap', {
  headers:{'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36'},
  signal:AbortSignal.timeout(30000),
});
if(!response.ok) throw Error('Cairo stylesheet download failed');
let css = await response.text();
let index = 0;
for(const match of css.matchAll(/url\((https:\/\/fonts.gstatic.com\/[^)]+\.woff2)\)/g)) {
  const file = `cairo-${index++}.woff2`;
  const font = await fetch(match[1], {signal:AbortSignal.timeout(30000)});
  if(!font.ok) throw Error('Cairo font download failed');
  await fs.writeFile(new URL(file,directory), Buffer.from(await font.arrayBuffer()));
  css = css.replace(match[1],`./${file}`);
}
if(index!==3) throw Error('Expected Arabic, Latin extended and Latin WOFF2 subsets');
const license = await fetch('https://raw.githubusercontent.com/google/fonts/main/ofl/cairo/OFL.txt');
if(!license.ok) throw Error('Cairo license download failed');
await fs.writeFile(new URL('OFL.txt',directory), await license.text());
await fs.writeFile(new URL('cairo.css',directory), css);
const indexFile=new URL('../index.html',import.meta.url);
const html=await fs.readFile(indexFile,'utf8');
await fs.writeFile(indexFile,html.replace(/<style id="darajati-fonts">[\s\S]*?<\/style>/,`<style id="darajati-fonts">${css.replaceAll('url(./','url(/fonts/')}</style>`));
console.log(`Prepared ${index} Cairo WOFF2 subsets and their OFL license`);
