import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {start,server} from './test-installation.mjs';

// Fixture data is served only by the in-memory HTTP interceptor, never Supabase.
const entries=[
 {id:'community-approved',section:'community',title:'منشور منشور',body:'محتوى تجريبي للاختبار',status:'approved',comments:[{id:'comment-1',body:'تعليق للاختبار',status:'pending'}]},
 {id:'community-pending',section:'community',title:'منشور ينتظر',body:'محتوى تجريبي للاختبار',status:'pending',comments:[]},
 {id:'news-archive',section:'news',title:'خبر مؤرشف',body:'محتوى تجريبي للاختبار',status:'approved',archived:true,comments:[]},
 {id:'trip-next',section:'trips',title:'رحلة قادمة',body:'محتوى تجريبي للاختبار',date:'2099-01-01',status:'approved',comments:[]},
 {id:'trip-past',section:'trips',title:'رحلة سابقة',body:'محتوى تجريبي للاختبار',date:'2000-01-01',status:'approved',comments:[]},
];
await start();const browser=await chromium.launch({channel:'chrome',headless:true});
try{for(const width of [320,390]){
 const context=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block'});const page=await context.newPage();
 await page.route('**/api/**',route=>{const req=route.request(),url=new URL(req.url());let body=[];
  if(url.pathname==='/api/health')body={ok:true};
  if(url.pathname==='/api/search')body={items:[],nearResults:[],chips:[]};
  if(['/api/admin/verify-pin','/api/admin/auth-status'].includes(url.pathname))body={authenticated:true,role:'admin',username:'admin',csrfToken:'isolated-test'};
  if(url.pathname==='/api/admin/experience')body=entries;
  return route.fulfill({status:200,json:body,headers:{'X-Darajati-Live':'1'}});
 });
 await page.goto('http://localhost:3010/',{waitUntil:'domcontentloaded'});
 await page.getByRole('searchbox').first().fill('testing12');await page.locator('[data-admin-submit="true"]').click();await page.waitForURL('**/admin');
 const openMenu=async()=>{await page.getByRole('button',{name:'فتح القائمة الجانبية'}).click();await page.getByRole('button',{name:'الخدمات الاجتماعية'}).click()};
 await openMenu();const sidebar=page.getByRole('complementary',{name:'قائمة لوحة الإدارة'});const flyout=page.locator('#admin-social-flyout');await flyout.waitFor();
 assert.equal(await sidebar.getByRole('button',{name:'الأخبار والمجتمع والرحلات'}).count(),0);
 const navLabels=await sidebar.locator('nav > button, nav > .admin-social-trigger').allTextContents();assert.ok(navLabels.findIndex(v=>v.includes('الخدمات الاجتماعية'))===navLabels.findIndex(v=>v.includes('الرئيسية'))+1);
 const listingButton=sidebar.getByRole('button',{name:'المنشورات',exact:true});const before=await listingButton.boundingBox();
 await flyout.getByRole('button',{name:'إدارة المجتمع',exact:true}).click();const after=await listingButton.boundingBox();assert.equal(before.y,after.y);
 const rect=await flyout.boundingBox();assert.ok(rect.x>=0&&rect.x+rect.width<=width&&rect.y>=0&&rect.y+rect.height<=844);
 await flyout.getByRole('button',{name:'المنشورات بانتظار الموافقة'}).click();await page.getByRole('dialog').waitFor();
 await page.getByText('منشور ينتظر',{exact:true}).waitFor();assert.equal(await page.getByText('منشور منشور',{exact:true}).count(),0);assert.equal(await flyout.count(),0);
 await page.getByRole('button',{name:'إغلاق',exact:true}).click();await openMenu();await page.locator('#admin-social-flyout').getByRole('button',{name:'إدارة الأخبار'}).click();await page.getByRole('button',{name:'أرشيف الأخبار'}).click();await page.getByText('خبر مؤرشف',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'استعادة من الأرشيف'}).count(),1);
 await page.getByRole('button',{name:'إغلاق',exact:true}).click();await openMenu();await page.locator('#admin-social-flyout').getByRole('button',{name:'إدارة الرحلات'}).click();await page.getByRole('button',{name:'الرحلات القادمة'}).click();await page.getByText('رحلة قادمة',{exact:true}).waitFor();assert.equal(await page.getByText('رحلة سابقة',{exact:true}).count(),0);
 await page.getByRole('button',{name:'إغلاق',exact:true}).click();await openMenu();await page.locator('#admin-social-flyout').getByRole('button',{name:'إدارة المجتمع'}).click();await page.getByRole('button',{name:'إدارة المجتمعات والتعليقات'}).click();await page.getByText('تعليق للاختبار',{exact:true}).waitFor();
 await page.getByRole('button',{name:'إغلاق',exact:true}).click();await openMenu();await page.locator('#admin-social-flyout').getByRole('button',{name:'إدارة الأخبار'}).click();await page.getByRole('button',{name:'إضافة خبر جديد'}).click();await page.getByRole('heading',{name:'نشر خبر للمنصة'}).waitFor();assert.equal(await page.getByLabel('العنوان').count(),1);
 await page.getByRole('button',{name:'إغلاق',exact:true}).click();await openMenu();await page.locator('#admin-social-flyout').getByRole('button',{name:'إدارة الرحلات'}).click();await page.getByRole('button',{name:'الرحلات السابقة'}).click();await page.getByText('رحلة سابقة',{exact:true}).waitFor();assert.equal(await page.getByText('رحلة قادمة',{exact:true}).count(),0);
 await page.getByRole('button',{name:'إغلاق',exact:true}).click();await openMenu();await page.locator('.admin-workspace header').first().click({position:{x:width-10,y:10},force:true});assert.equal(await page.locator('#admin-social-flyout').count(),0);
 await context.close();console.log(`PASS: ${width}px flyout geometry, no sidebar shift, outside close, and real view routing with isolated fixtures`);
}}finally{await browser.close();await new Promise(r=>server.close(r));}
