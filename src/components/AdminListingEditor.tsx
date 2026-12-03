import {ServiceFields,emptyServiceDetails} from './ServiceFields';
import {isMaintenance} from '../../shared/maintenance';
import React, {useEffect, useRef, useState} from 'react';
import {ChevronDown, ChevronUp, ImagePlus, Loader2, Trash2, X} from 'lucide-react';
import {Category, IRAQI_GOVERNORATES, Listing} from '../types';
import {fetchAdminListingById, updateListingFields, uploadImagesApi, uploadVideoApi} from '../utils/api';
import {mediaUrl} from '../utils/paths';

type ImageDraft={key:string;url?:string;file?:File;preview:string};
const inputClass='w-full min-w-0 h-10 px-3 rounded-lg bg-[#040E24] border border-sky-400/30 text-white text-sm focus:outline-none focus:ring-2 focus:ring-amber-400';
const buttonClass='px-3 py-2 rounded-lg border border-sky-400/30 text-sky-100 text-xs font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';

export function AdminListingEditor({listing,categories,onSaved,onCancel,onDirtyChange,onBusyChange}:{listing:Listing;categories:Category[];onSaved:(listing:Listing)=>void;onCancel:()=>void;onDirtyChange:(dirty:boolean)=>void;onBusyChange:(busy:boolean)=>void}) {
 const [base,setBase]=useState(listing);
 const [draft,setDraft]=useState(listing);
 const [images,setImages]=useState<ImageDraft[]>([]);
 const [video,setVideo]=useState<string|null>(listing.video_url);
 const [videoFile,setVideoFile]=useState<File|null>(null);
 const [loaded,setLoaded]=useState(false);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState<string|null>(null);
 const [reload,setReload]=useState(0);
 const service=isMaintenance(categories.find(c=>c.id===draft.category_id));
 const previews=useRef(new Set<string>());
 const uploads=useRef(new Map<File,string>());
 const videoUpload=useRef<{file:File;url:string}|null>(null);
 const counter=useRef(0);
 useEffect(()=>{
  const back=(event:Event)=>{event.preventDefault();if(!busy)onCancel();};
  window.addEventListener('darajati-native-back',back);
  return()=>window.removeEventListener('darajati-native-back',back);
 },[busy,onCancel]);
 useEffect(()=>{
  let active=true;setLoaded(false);setError(null);
  fetchAdminListingById(listing.id).then(({listing:current})=>{
   if(!active)return;
   setBase(current);setDraft(current);setVideo(current.video_url);setVideoFile(null);
   const ordered=[...current.images];const cover=ordered.findIndex(i=>i.isCover);if(cover>0)ordered.unshift(ordered.splice(cover,1)[0]);
   setImages(ordered.map((i,index)=>({key:`saved-${index}`,url:i.url,preview:mediaUrl(i.url)})));setLoaded(true);
  }).catch(e=>{if(active)setError(e.message||'تعذر تحميل بيانات المنشور.');});
  return()=>{active=false;};
 },[listing.id,reload]);
 useEffect(()=>()=>{previews.current.forEach(url=>URL.revokeObjectURL(url));},[]);
 function preview(file:File){const url=URL.createObjectURL(file);previews.current.add(url);return url;}
 function change<K extends keyof Listing>(key:K,value:Listing[K]){setDraft(current=>({...current,[key]:value}));onDirtyChange(true);}
 function selectImages(files:FileList|null,replace?:number){
  if(!files?.length)return;
  const selected=Array.from(files);
  if(selected.some(file=>!['image/jpeg','image/png','image/webp'].includes(file.type))){setError('الصيغ المدعومة: JPG وPNG وWebP.');return;}
  if(replace===undefined&&images.length+selected.length>3){setError('يمكن حفظ 3 صور كحد أقصى.');return;}
  const additions=selected.map(file=>({key:`new-${++counter.current}`,file,preview:preview(file)}));
  setImages(current=>replace===undefined?[...current,...additions]:current.map((image,index)=>index===replace?additions[0]:image));
  onDirtyChange(true);setError(null);
 }
 function move(index:number,target:number){setImages(current=>{const next=[...current];next.splice(target,0,next.splice(index,1)[0]);return next;});onDirtyChange(true);}
 async function save(event:React.FormEvent){
  event.preventDefault();if(busy||!loaded)return;
  setBusy(true);onBusyChange(true);setError(null);
  try {
   const pending=images.filter(image=>image.file&&!uploads.current.has(image.file));
   if(pending.length){const urls=await uploadImagesApi(pending.map(image=>image.file!),{adminMode:true});pending.forEach((image,index)=>uploads.current.set(image.file!,urls[index]));}
   let videoUrl=videoFile?videoUpload.current?.file===videoFile?videoUpload.current.url:undefined:video;
   if(videoFile&&!videoUrl){videoUrl=await uploadVideoApi(videoFile,{adminMode:true});videoUpload.current={file:videoFile,url:videoUrl};}
   const payload={service_details:service?draft.service_details||emptyServiceDetails:undefined,title:draft.title,brand:draft.brand,category_id:draft.category_id,governorate:draft.governorate,area:draft.area,model_year:draft.model_year,engine_cc:draft.engine_cc,motor_watts:draft.motor_watts,condition:draft.condition,price_iqd:draft.price_iqd,negotiable:draft.negotiable,phone:draft.phone,description:draft.description,keywords:draft.keywords,images:images.map((image,index)=>({url:image.file?uploads.current.get(image.file):image.url,isCover:index===0})),video_url:videoUrl||null,expected_updated_at:base.updated_at,expected_version:base.edit_version};
   const result=await updateListingFields(base.id,payload,{adminMode:true});
   onDirtyChange(false);onSaved(result.listing);
  }catch(e:any){setError(e.message||'تعذر حفظ التعديلات. لم تُجدول أي عملية لإرسالها لاحقاً.');}
  finally{setBusy(false);onBusyChange(false);}
 }
 const field=(label:string,control:React.ReactElement<any>)=><label className="block min-w-0 space-y-1.5"><span className="text-sm font-bold text-slate-200">{label}</span>{React.cloneElement(control,{'aria-label':label})}</label>;
 const numberField=(label:string,key:'model_year'|'engine_cc'|'motor_watts',min:number,max:number)=>field(label,<input className={inputClass} type="number" min={min} max={max} value={draft[key]??''} onChange={e=>change(key,e.target.value===''?null:Number(e.target.value))}/>);
 return <form onSubmit={save} data-admin-editor={listing.id} aria-label={`تعديل المنشور ${listing.id}`} className="md:col-span-2 rounded-2xl bg-[#0A1C42] border border-amber-400/50 p-4 sm:p-5 space-y-4 min-w-0">
  <div className="flex justify-between gap-3 items-start"><div><h3 className="text-base font-extrabold text-amber-300">تعديل: {base.title}</h3><p className="text-xs text-slate-300 mt-1">معرّف المنشور: {base.id} · لن تتغير حالة النشر عند حفظ التعديلات.</p></div><button type="button" aria-label="إلغاء التعديل" disabled={busy} onClick={onCancel} className={buttonClass}><X className="w-4 h-4"/></button></div>
  {error&&<div role="alert" className="rounded-lg bg-red-500/15 border border-red-400/40 text-red-200 text-sm p-3">{error}{!loaded&&<button type="button" className="underline mr-2" onClick={()=>setReload(v=>v+1)}>إعادة تحميل البيانات</button>}</div>}
  {!loaded&&!error&&<p role="status" className="text-sm text-slate-300 flex gap-2"><Loader2 className="w-4 h-4 animate-spin"/>جاري تحميل بيانات المنشور...</p>}
  <fieldset disabled={!loaded||busy} className="space-y-4 disabled:opacity-60">
   <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
    {field('العنوان',<input required minLength={3} maxLength={120} className={inputClass} value={draft.title} onChange={e=>change('title',e.target.value)}/>)}
    {field('التصنيف',<select className={inputClass} value={draft.category_id} onChange={e=>change('category_id',Number(e.target.value))}>{categories.map(c=><option key={c.id} value={c.id}>{c.name_ar}</option>)}</select>)}
    {field('السعر — ألف دينار',<input required type="number" step="0.001" min={service?0:0.001} max={1000000} className={inputClass} value={draft.price_iqd / 1000} onChange={e=>change('price_iqd',Math.round(Number(e.target.value) * 1000))}/>)}
    {field('المحافظة',<select className={inputClass} value={draft.governorate} onChange={e=>change('governorate',e.target.value)}>{IRAQI_GOVERNORATES.map(g=><option key={g} value={g}>{g}</option>)}</select>)}
    {field('المنطقة',<input maxLength={80} className={inputClass} value={draft.area} onChange={e=>change('area',e.target.value)}/>)}
    {field('رقم التواصل',<input required type="tel" className={inputClass} value={draft.phone} onChange={e=>change('phone',e.target.value)}/>)}
    {!service&&<>
    {field('الماركة',<input maxLength={80} className={inputClass} value={draft.brand} onChange={e=>change('brand',e.target.value)}/>)}
    {field('حالة السلعة',<select className={inputClass} value={draft.condition} onChange={e=>change('condition',e.target.value as Listing['condition'])}><option value="new">جديدة</option><option value="used">مستعملة</option></select>)}
    {numberField('سنة الصنع','model_year',1970,new Date().getFullYear()+1)}
    {numberField('سعة المحرك CC','engine_cc',30,2500)}
    {numberField('قدرة المحرك بالواط','motor_watts',100,20000)}
    </>}
    <label className="flex items-center gap-2 text-sm text-white"><input type="checkbox" checked={draft.negotiable} onChange={e=>change('negotiable',e.target.checked)}/>السعر قابل للتفاوض</label>
   </div>
   {service&&<ServiceFields value={draft.service_details} onChange={value=>change('service_details',value)}/>}
   {field('الوصف',<textarea required minLength={10} maxLength={3000} rows={4} className={`${inputClass} h-auto p-3`} value={draft.description} onChange={e=>change('description',e.target.value)}/>)}
   {field('الكلمات الدلالية',<input maxLength={300} className={inputClass} value={draft.keywords} onChange={e=>change('keywords',e.target.value)}/>)}
   <section aria-label="صور المنشور" className="space-y-3"><div className="flex flex-wrap justify-between gap-2 items-center"><h4 className="text-sm font-bold text-white">الصور ({images.length}/3)</h4><label className={`${buttonClass} flex gap-2 items-center`}><ImagePlus className="w-4 h-4"/>إضافة صور<input aria-label="إضافة صور" type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={e=>{selectImages(e.target.files);e.target.value='';}}/></label></div>
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">{images.map((image,index)=><div key={image.key} data-editor-image={index} className="rounded-xl overflow-hidden border border-sky-400/25 bg-[#040E24] min-w-0"><img alt={`الصورة ${index+1}`} src={image.preview} className="w-full aspect-square object-cover"/><div className="p-2 space-y-2"><p className="text-xs text-amber-300">{index===0?'صورة الغلاف':`الصورة ${index+1}`}</p><div className="flex flex-wrap gap-1"><button type="button" className={buttonClass} disabled={index===0} aria-label={`تقديم الصورة ${index+1}`} onClick={()=>move(index,index-1)}><ChevronUp className="w-3.5 h-3.5"/></button><button type="button" className={buttonClass} disabled={index===images.length-1} aria-label={`تأخير الصورة ${index+1}`} onClick={()=>move(index,index+1)}><ChevronDown className="w-3.5 h-3.5"/></button><button type="button" className={buttonClass} aria-label={`حذف الصورة ${index+1}`} onClick={()=>{setImages(current=>current.filter((_,i)=>i!==index));onDirtyChange(true);}}><Trash2 className="w-3.5 h-3.5"/></button></div><label className={`${buttonClass} block text-center`}>استبدال<input type="file" aria-label={`استبدال الصورة ${index+1}`} accept="image/jpeg,image/png,image/webp" className="hidden" onChange={e=>{selectImages(e.target.files,index);e.target.value='';}}/></label>{index>0&&<button type="button" className={`${buttonClass} w-full`} onClick={()=>move(index,0)}>تعيين كغلاف</button>}</div></div>)}</div>
   </section>
   <section aria-label="فيديو المنشور" className="space-y-3"><h4 className="text-sm font-bold text-white">الفيديو</h4>{(video||videoFile)&&<video key={video} src={video||undefined} controls preload="metadata" className="w-full max-h-64 rounded-xl bg-black"/>}<div className="flex flex-wrap gap-2"><label className={buttonClass}>إضافة أو استبدال الفيديو<input type="file" aria-label="إضافة أو استبدال الفيديو" accept="video/mp4,video/webm,video/quicktime" className="hidden" onChange={e=>{const file=e.target.files?.[0];if(file){if(file.size>35*1024*1024){setError('الحد الأقصى للفيديو 35 ميجابايت.');return;}setVideoFile(file);setVideo(preview(file));onDirtyChange(true);}e.target.value='';}}/></label>{(video||videoFile)&&<button type="button" className={`${buttonClass} text-red-300`} onClick={()=>{setVideo(null);setVideoFile(null);onDirtyChange(true);}}>حذف الفيديو</button>}</div></section>
  </fieldset>
  <div className="flex flex-wrap gap-2 border-t border-sky-400/20 pt-4"><button type="submit" disabled={!loaded||busy} className="bg-amber-400 hover:bg-amber-300 text-[#051029] px-5 py-2.5 rounded-xl text-sm font-extrabold disabled:opacity-50 cursor-pointer inline-flex gap-2 items-center">{busy&&<Loader2 className="w-4 h-4 animate-spin"/>}{busy?'جاري الحفظ...':'حفظ التعديلات'}</button><button type="button" disabled={busy} onClick={onCancel} className={buttonClass}>إلغاء</button></div>
 </form>;
}
