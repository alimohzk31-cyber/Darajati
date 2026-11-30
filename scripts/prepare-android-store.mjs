import fs from 'node:fs';
import path from 'node:path';
import {chromium} from 'playwright';
const root=path.resolve(import.meta.dirname,'..');
const output=path.join(root,'release/android/store-assets');
fs.mkdirSync(output,{recursive:true});
fs.copyFileSync(path.join(root,'public/pwa-512x512.png'),path.join(output,'icon-512.png'));
fs.copyFileSync(path.join(root,'android/publishing/listing-ar.txt'),path.join(output,'listing-ar.txt'));
const logo=fs.readFileSync(path.join(root,'public/pwa-512x512.png')).toString('base64');
const html=`<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><style>*{box-sizing:border-box}html,body{margin:0;width:1024px;height:500px;background:#0D2545;color:white;font-family:"Segoe UI",Tahoma,Arial,sans-serif}.graphic{width:1024px;height:500px;display:flex;align-items:center;justify-content:space-between;padding:64px;gap:48px}.copy{flex:1;text-align:right}h1{font-size:82px;margin:0 0 16px;font-weight:800;line-height:1.2}p{font-size:30px;line-height:1.8;margin:0;color:#E9EEF5}.accent{width:88px;height:7px;background:#F96B11;border-radius:4px;margin:24px 0 24px auto}.logo{width:260px;height:260px;flex-shrink:0}.logo img{width:100%;height:100%}.brand{font-size:22px;color:#F96B11;direction:ltr;text-align:right;margin-top:18px}</style><div class="graphic"><div class="copy"><h1>دراجتي</h1><div class="accent"></div><p>الدراجات وقطع الغيار<br>في العراق</p><div class="brand">Darajati • Android</div></div><div class="logo"><img alt="دراجتي" src="data:image/png;base64,${logo}" /></div></div></html>`;
fs.writeFileSync(path.join(output,'feature-graphic.html'),html);
const browser=await chromium.launch({headless:true,channel:'chrome'});
try{const page=await browser.newPage({viewport:{width:1024,height:500},deviceScaleFactor:1});await page.setContent(html);await page.screenshot({path:path.join(output,'feature-graphic-1024x500.png')});}finally{await browser.close();}
for(const name of ['home','details','offline']){
 const source=path.join(root,'.test-production/android',name+'.png');
 if(fs.existsSync(source))fs.copyFileSync(source,path.join(output,'screenshot-'+name+'.png'));
}
console.log(JSON.stringify({prepared:true,output,files:fs.readdirSync(output)}));
