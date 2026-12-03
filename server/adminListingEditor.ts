import {cleanServiceDetails,isMaintenance} from '../shared/maintenance.ts';
import path from 'node:path';
import {db} from './postgres.ts';
import {listingPriceIQD,priceForStorage,priceUnitForStorage} from '../shared/listingPrice.ts';

type Result = {ok:true;row:any} | {ok:false;status:number;error:string};
type Sanitize = (value:unknown, kind:'image'|'video'|'any')=>string|null;
const fields=['title','brand','category_id','governorate','area','model_year','engine_cc','motor_watts','condition','price_iqd','negotiable','phone','description','keywords','images','video_url','service_details'];

// Called only behind requireAdmin (HttpOnly session, origin and CSRF validation).
export async function editAdminListing(id:number, body:Record<string,unknown>, ownerHash:string|null, sanitize:Sanitize, normalizePhone:(value:string)=>string):Promise<Result> {
 if(!Number.isSafeInteger(id)||id<=0)return{ok:false,status:400,error:'معرف المنشور غير صالح.'};
 return db.transaction<Result>(async tx=>{
  const requestedCategory=body.category_id===undefined?null:Number(body.category_id);
  const row=await tx.prepare('SELECT l.*,l.xmin::text AS edit_version,c.id AS selected_category_id,c.slug AS selected_category_slug FROM listings l LEFT JOIN categories c ON c.id=COALESCE(?::bigint,l.category_id) WHERE l.id=? FOR UPDATE OF l').get(Number.isSafeInteger(requestedCategory)?requestedCategory:null,id);
  if(!row)return{ok:false,status:404,error:'المنشور غير موجود أو تم حذفه.'};
  if(body.expected_version!==undefined&&body.expected_version!==row.edit_version)return{ok:false,status:409,error:'عُدّل هذا المنشور في جلسة أخرى. ألغِ التعديل وأعد فتحه لتحميل البيانات الحالية.'};
  if(body.expected_updated_at!==undefined&&body.expected_updated_at!==row.updated_at)return{ok:false,status:409,error:'عُدّل هذا المنشور في جلسة أخرى. ألغِ التعديل وأعد فتحه لتحميل البيانات الحالية.'};
  const merged={...row,price_iqd:listingPriceIQD(row),...Object.fromEntries(fields.filter(k=>body[k]!==undefined).map(k=>[k,body[k]]))};
  const text=(key:string,max:number,min=0)=>typeof merged[key]==='string'&&merged[key].trim().length>=min&&merged[key].trim().length<=max;
  const number=(value:unknown)=>value===null||value===''?null:Number(value);
  const price=Number(merged.price_iqd),categoryId=Number(merged.category_id);
  const category=row.selected_category_id?{id:row.selected_category_id,slug:row.selected_category_slug}:null;
  const service=isMaintenance(category);let serviceDetails=null;
  if(service){try{serviceDetails=cleanServiceDetails(merged.service_details);}catch(error){return{ok:false,status:400,error:(error as Error).message};}}
  const year=number(merged.model_year),cc=number(merged.engine_cc),watts=number(merged.motor_watts);
  const validNumber=(n:number|null,min:number,max:number)=>n===null||(Number.isSafeInteger(n)&&n>=min&&n<=max);
  const phone=normalizePhone(String(merged.phone||''));
  if(!text('title',120,3)||!text('description',3000,10)||!text('brand',80)||!text('area',80)||!text('governorate',60,1)||!text('keywords',300)||!Number.isSafeInteger(price)||price<(service?0:1)||price>1e9||!Number.isSafeInteger(categoryId)||!validNumber(year,1970,new Date().getFullYear()+1)||!validNumber(cc,30,2500)||!validNumber(watts,100,20000)||!['new','used'].includes(merged.condition)||!/^07[3-9]\d{8}$/.test(phone)||![true,false,0,1].includes(merged.negotiable))return{ok:false,status:400,error:'يرجى التحقق من الحقول والأرقام ورقم التواصل.'};
  if(!category)return{ok:false,status:400,error:'التصنيف المحدد غير موجود.'};
  const oldImages=JSON.parse(row.images_json||'[]');
  let images=body.images===undefined?oldImages:body.images;
  if(!Array.isArray(images)||images.length>Math.max(3,oldImages.length))return{ok:false,status:400,error:'يمكن حفظ 3 صور كحد أقصى.'};
  const cleanImages:Array<{url:string;isCover:boolean}>=[];
  for(const image of images){const url=sanitize(image?.url,'image');if(!url||cleanImages.some(i=>i.url===url))return{ok:false,status:400,error:'صور غير صالحة أو مكررة.'};cleanImages.push({url,isCover:Boolean(image.isCover)});}
  const cover=Math.max(0,cleanImages.findIndex(i=>i.isCover));
  cleanImages.forEach((i,index)=>{i.isCover=index===cover;});
  const video=merged.video_url?sanitize(merged.video_url,'video'):null;
  if(merged.video_url&&!video)return{ok:false,status:400,error:'رابط الفيديو غير صالح.'};
  const oldUrls=new Set<string>([...oldImages.map((i:any)=>i.url),...(row.video_url?[row.video_url]:[])]);
  const urls=[...cleanImages.map(i=>i.url),...(video?[video]:[])];
  const filenames=urls.filter(url=>url.startsWith('/uploads/')).map(url=>path.posix.basename(url));
  const locked=filenames.length?await tx.prepare('SELECT filename,kind,listing_id,upload_token_hash FROM media_assets WHERE filename=ANY(?::text[]) ORDER BY filename FOR UPDATE').all(filenames):[];
  const assets=new Map(locked.map((asset:any)=>[asset.filename,asset]));
  for(const url of urls){
   if(!url.startsWith('/uploads/'))continue;
   const asset=assets.get(path.posix.basename(url));
   if(oldUrls.has(url))continue; // Preserve legitimate legacy attachments unchanged.
   const kind=url.startsWith('/uploads/images/')?'images':'videos';
   if(!asset||asset.kind!==kind||asset.listing_id&&Number(asset.listing_id)!==id||!asset.listing_id&&(!ownerHash||asset.upload_token_hash!==ownerHash))return{ok:false,status:403,error:'لا يمكن إرفاق ملف تابع لمنشور أو مستخدم آخر.'};
  }
  // Editing never changes moderation, identity or original publication dates.
  // Keep status-only requests compatible with the existing moderation API.
  const editing=fields.some(k=>body[k]!==undefined);
  const status=!editing&&['pending','approved','sold','rejected'].includes(String(body.status))?String(body.status):row.status;
  await tx.prepare(`UPDATE listings SET title=?,brand=?,category_id=?,governorate=?,area=?,model_year=?,engine_cc=?,motor_watts=?,condition=?,price_iqd=?,price_unit=?,negotiable=?,phone=?,description=?,keywords=?,images_json=?,video_url=?,status=?,service_details=?::jsonb,updated_at=datetime('now') WHERE id=?`).run(merged.title.trim(),merged.brand.trim(),categoryId,merged.governorate.trim(),merged.area.trim(),service?null:year,service?null:cc,service?null:watts,merged.condition,priceForStorage(row,price),priceUnitForStorage(row,price),merged.negotiable?1:0,phone,merged.description.trim(),merged.keywords.trim(),JSON.stringify(cleanImages),video,status,serviceDetails?JSON.stringify(serviceDetails):null,id);
  if(filenames.length)await tx.prepare('UPDATE media_assets SET listing_id=? WHERE filename=ANY(?::text[]) AND (listing_id IS NULL OR listing_id=?)').run(id,filenames,id);
  const removed=[...oldUrls].filter(url=>!urls.includes(url)&&url.startsWith('/uploads/')).map(url=>path.posix.basename(url));
  // Unlink removed private attachments in one query; original Storage bytes are retained.
  if(removed.length)await tx.prepare(`UPDATE media_assets a SET listing_id=NULL WHERE a.filename=ANY(?::text[]) AND a.listing_id=? AND NOT EXISTS(SELECT 1 FROM listings l WHERE l.id<>? AND (l.images_json::jsonb @> jsonb_build_array(jsonb_build_object('url','/uploads/'||a.kind||'/'||a.filename)) OR l.video_url='/uploads/'||a.kind||'/'||a.filename))`).run(removed,id,id);
  const updated=await tx.prepare('SELECT l.*,l.xmin::text AS edit_version,c.name_ar AS category_name,c.slug AS category_slug,c.is_parts_or_accessories FROM listings l JOIN categories c ON c.id=l.category_id WHERE l.id=?').get(id);
  return{ok:true,row:updated};
 });
}
