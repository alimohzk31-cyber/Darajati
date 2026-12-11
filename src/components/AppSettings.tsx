import {createPortal} from 'react-dom';
import React,{useEffect,useRef,useState} from 'react';
import {Menu,Sun,Moon,Info,Tag,X,Check,ChevronRight} from 'lucide-react';
import {BrandLogo} from './BrandLogo';
import {setAppTheme,type AppTheme} from '../utils/theme';



export function AppSettings(){
 const [open,setOpen]=useState(false),[section,setSection]=useState<'theme'|'version'|null>(null),[about,setAbout]=useState(false);
 const [theme,setTheme]=useState<AppTheme>(()=>document.documentElement.dataset.theme==='dark'?'dark':'light');
 const root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null),dialog=useRef<HTMLDivElement>(null);
 const menu=useRef<HTMLDivElement>(null);
 const close=()=>{setOpen(false);setSection(null);setAbout(false);trigger.current?.focus();};
 useEffect(()=>{const outside=(event:PointerEvent)=>{if(!root.current?.contains(event.target as Node)&&!menu.current?.contains(event.target as Node)){setOpen(false);setSection(null);}};const key=(event:KeyboardEvent)=>{if(event.key==='Escape'&&(open||about)){close();}if(event.key==='Tab'&&about){const items=dialog.current?.querySelectorAll<HTMLElement>('button,a[href]');if(items?.length){const first=items[0],last=items[items.length-1];if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}}}};const back=(event:Event)=>{if(open||about){event.preventDefault();close();}};document.addEventListener('pointerdown',outside);document.addEventListener('keydown',key);window.addEventListener('darajati-native-back',back);return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',key);window.removeEventListener('darajati-native-back',back);};},[open,about]);
 useEffect(()=>{if(!about)return;const previous=document.body.style.overflow;document.body.style.overflow='hidden';dialog.current?.querySelector('button')?.focus();return()=>{document.body.style.overflow=previous;};},[about]);
 return <div ref={root} className="app-settings">
  <button ref={trigger} type="button" className="settings-trigger" aria-label="إعدادات التطبيق" aria-expanded={open} aria-controls="app-settings-menu" onClick={()=>{setOpen(!open);setSection(null);}}><Menu size={20}/></button>
  {open&&createPortal(<div ref={menu} id="app-settings-menu" style={{position:'fixed',top:(trigger.current?.getBoundingClientRect().bottom||0)+12,left:Math.max(12,Math.min(trigger.current?.getBoundingClientRect().left||12,window.innerWidth-Math.min(280,window.innerWidth-24)-12))}} className={'settings-menu'+(section?' settings-menu-expanded':'')} role="menu" aria-label="إعدادات التطبيق">
   <div className="settings-branch"><button role="menuitem" aria-expanded={section==='theme'} onClick={()=>setSection(section==='theme'?null:'theme')}><Sun size={18}/>لون التطبيق<ChevronRight className="settings-branch-arrow" size={14}/></button>
   {section==='theme'&&<div className="settings-submenu settings-flyout" role="group" aria-label="لون التطبيق">{(['light','dark'] as const).map(value=><button key={value} role="menuitemradio" aria-checked={theme===value} onClick={()=>{setAppTheme(value);setTheme(value);}}>{value==='light'?<Sun size={17}/>:<Moon size={17}/>}<span>{value==='light'?'فاتح':'غامق'}</span>{theme===value&&<Check size={15}/>}</button>)}</div>}</div>
   <button role="menuitem" onClick={()=>{setOpen(false);setAbout(true);}}><Info size={18}/>نبذة عن التطبيق</button>
   <div className="settings-branch"><button role="menuitem" aria-expanded={section==='version'} onClick={()=>setSection(section==='version'?null:'version')}><Tag size={18}/>رقم الإصدار<ChevronRight className="settings-branch-arrow" size={14}/></button>
   {section==='version'&&<dl className="settings-version settings-flyout"><dt>اسم التطبيق</dt><dd>Darajati</dd><dt>الإصدار الأول</dt><dd dir="ltr">V 1.0</dd><dt>تاريخ الإصدار الأول</dt><dd>الاثنين، 30 نوفمبر 2026</dd><dt>الإصدار الحالي</dt><dd dir="ltr">1.0.13</dd><dt>تاريخ آخر تحديث</dt><dd>الأربعاء، 2 ديسمبر 2026</dd></dl>}</div>
  </div>,document.body)}
  {about&&createPortal(<div className="about-overlay" onClick={event=>{if(event.target===event.currentTarget)close();}}><div ref={dialog} className="about-dialog" role="dialog" aria-modal="true" aria-labelledby="about-title"><button className="about-close" aria-label="إغلاق نبذة التطبيق" onClick={close}><X size={19}/></button><div className="about-brand"><BrandLogo size="lg"/></div><h2 id="about-title">دراجتي | Darajati</h2><p>دراجتي منصة عراقية متخصصة في بيع وشراء الدراجات النارية والهوائية والكهربائية والسكوترات وقطع الغيار، بالإضافة إلى خدمات صيانة وتصليح الدراجات.</p><p>تجمع المنصة الأفراد وأصحاب المحلات والمعارض والشركات في مكان واحد، وتتيح نشر الإعلانات والبحث في جميع محافظات العراق والتواصل المباشر بين البائع والمشتري بكل سهولة.</p><p>نسعى إلى تطوير تجربة رقمية عصرية وآمنة تخدم جميع عشاق الدراجات.</p><p className="about-motto">دراجتي — من العراق إلى كل العالم.</p><a href="https://darajati.up.railway.app/" target="_blank" rel="noopener noreferrer">الموقع الرسمي: darajati.up.railway.app</a></div></div>,document.body)}
 </div>;
}
