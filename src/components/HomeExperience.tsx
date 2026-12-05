import {openExperiencePanel} from '../utils/experienceEvents';
import React,{useEffect,useRef,useState} from 'react';
import {Bell,UserRound,ShoppingCart,ArrowLeftRight,Settings,Newspaper,Users,MapPin,ChevronLeft,X,Plus,Bookmark,Download} from 'lucide-react';
import type {Category,SliderItem} from '../types';
import {BrandLogo} from './BrandLogo';
import {AppSettings} from './AppSettings';
import {HeroSlider} from './HeroSlider';
import {PWAInstallButton} from './PWAInstallButton';
function PistonIcon({strokeWidth=1.8}:{strokeWidth?:number}){return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><g transform="rotate(35 12 12)"><rect x="6" y="2" width="12" height="7" rx="1"/><path d="M6 5h12M10 9v6M14 9v6"/><circle cx="12" cy="18" r="4"/><circle cx="12" cy="18" r="1.4"/></g></svg>}
function HelmetIcon({strokeWidth=1.8}:{strokeWidth?:number}){return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 1 17 5l-4 4H6l-3-6z"/><path d="M3 10h13l-3 5H4M16 10l4 1M7 18h8"/></svg>}
export {openExperiencePanel} from '../utils/experienceEvents';
export function HomeExperience({sliders,categories,search,onCategory,onBrowse,onSwap,suspendMedia=false,searchActive=false}:{sliders:SliderItem[];categories:Category[];search:React.ReactNode;onCategory:(c:Category)=>void;onBrowse:()=>void;onSwap:()=>void;suspendMedia?:boolean;searchActive?:boolean}){
 const find=(slug:string)=>{const c=categories.find(c=>c.slug===slug);if(c)onCategory(c);else onBrowse();};
 return <div className={searchActive?'lab-home-top is-searching':'lab-home-top'}>
  <header className="lab-hero">
   <div className="lab-hero-art"><HeroSlider pauseMedia={suspendMedia||searchActive} slides={sliders} onSlideClick={slide=>{const category=categories.find(c=>c.id===slide.link_category_id);if(category)onCategory(category);}}/></div>
   <div className="lab-topbar"><div className="lab-account-actions"><button aria-label="حسابي" className="lab-icon-button" onClick={()=>openExperiencePanel('account')}><UserRound/></button><button aria-label="الإشعارات" className="lab-icon-button" onClick={()=>openExperiencePanel('notifications')}><Bell/><i/></button></div><AppSettings/></div>
   <div className="lab-hero-brand"><BrandLogo size="lg"/><span>من العراق إلى كل العالم</span></div>
   <div className="lab-hero-copy"><h1>عالم الدراجات<br/><em>في مكان واحد</em></h1><p>بيع · شراء · قطع غيار · مجتمع · رحلات</p><span/></div>
   <span className="lab-local-label">الإصدار 1.0</span>
  </header>
  <div className="lab-home-content"><div className="lab-search-shell">{search}</div>
   <section className="lab-shortcuts" aria-label="خدمات دراجتي">
    {[{name:'بيع وشراء',icon:ShoppingCart,run:onBrowse},{name:'تبديل',icon:ArrowLeftRight,run:onSwap},{name:'خدمات',icon:Settings,run:()=>find('maintenance')},{name:'مستلزمات',icon:HelmetIcon,run:()=>find('accessories')},{name:'قطع غيار',icon:PistonIcon,run:()=>find('spare-parts')}].map(({name,icon:Icon,run})=><button key={name} onClick={run}><Icon strokeWidth={1.8}/><span>{name}</span></button>)}
   </section>
   <section className="lab-discover" aria-label="اكتشف دراجتي">
    {[{id:'news',title:'الأخبار',text:'أخبار المنصة ونصائح لعالم الدراجات',icon:Newspaper,image:'/marketing/slider-v1/06.webp'}, {id:'community',title:'المجتمع',text:'شارك شغفك مع مجتمع الدراجين في العراق',icon:Users,image:'/marketing/slider-v1/08.webp'},{id:'trips',title:'الرحلات',text:'اكتشف أجمل الطرق مع مجتمع دراجتي',icon:MapPin,image:'/marketing/slider-v1/04.webp'}].map(({id,title,text,icon:Icon,image})=><button className={'lab-discover-card lab-discover-'+id} key={id} onClick={()=>openExperiencePanel(id)}><img src={suspendMedia||searchActive?undefined:image} alt="" loading="lazy" decoding="async" fetchPriority="low"/><span className="lab-discover-shade"/>{id==='news'&&<span className="lab-newspaper" aria-hidden="true">NEWS<span>عالم الدراجات</span></span>}<span className="lab-discover-copy"><Icon/><strong>{title}</strong><span>{text}</span></span><span className="lab-circle-go" aria-hidden="true"><ChevronLeft/></span></button>)}
   </section>
  </div>
 </div>;
}

export {ExperiencePanels} from './ExperiencePanels';
