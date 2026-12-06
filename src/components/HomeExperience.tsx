import {openExperiencePanel} from '../utils/experienceEvents';
import React from 'react';
import {Bell,UserRound,Newspaper,Users,MapPin,ChevronLeft} from 'lucide-react';
import type {Category,SliderItem} from '../types';
import {BrandLogo} from './BrandLogo';
import {AppSettings} from './AppSettings';
import {HeroSlider} from './HeroSlider';
export {openExperiencePanel} from '../utils/experienceEvents';
export function HomeExperience({sliders,categories,search,onCategory,suspendMedia=false,searchActive=false}:{sliders:SliderItem[];categories:Category[];search:React.ReactNode;onCategory:(c:Category)=>void;suspendMedia?:boolean;searchActive?:boolean}){
 return <div className={searchActive?'lab-home-top is-searching':'lab-home-top'}>
  <header className="lab-hero">
   <div className="lab-hero-art"><HeroSlider pauseMedia={suspendMedia||searchActive} slides={sliders} onSlideClick={slide=>{const category=categories.find(c=>c.id===slide.link_category_id);if(category)onCategory(category);}}/></div>
   <div className="lab-topbar"><div className="lab-account-actions"><button aria-label="حسابي" className="lab-icon-button" onClick={()=>openExperiencePanel('account')}><UserRound/></button><button aria-label="الإشعارات" className="lab-icon-button" onClick={()=>openExperiencePanel('notifications')}><Bell/><i/></button></div><AppSettings/></div>
   <div className="lab-hero-brand"><BrandLogo size="lg"/><span>من العراق إلى كل العالم</span></div>
   <div className="lab-hero-copy"><h1>عالم الدراجات<br/><em>في مكان واحد</em></h1><p>بيع · شراء · قطع غيار · مجتمع · رحلات</p><span/></div>
   <span className="lab-local-label">الإصدار 1.0</span>
  </header>
  <div className="lab-home-content"><div className="lab-search-shell">{search}</div>
   <section className="lab-discover" aria-label="اكتشف دراجتي">
    {[{id:'news',title:'الأخبار',text:'أخبار المنصة ونصائح لعالم الدراجات',icon:Newspaper,image:'/marketing/slider-v1/06.webp'}, {id:'community',title:'المجتمع',text:'شارك شغفك مع مجتمع الدراجين في العراق',icon:Users,image:'/marketing/slider-v1/08.webp'},{id:'trips',title:'الرحلات',text:'اكتشف أجمل الطرق مع مجتمع دراجتي',icon:MapPin,image:'/marketing/slider-v1/04.webp'}].map(({id,title,text,icon:Icon,image})=><button className={'lab-discover-card lab-discover-'+id} key={id} onClick={()=>openExperiencePanel(id)}><img src={suspendMedia||searchActive?undefined:image} alt="" loading="lazy" decoding="async" fetchPriority="low"/><span className="lab-discover-shade"/>{id==='news'&&<span className="lab-newspaper" aria-hidden="true">NEWS<span>عالم الدراجات</span></span>}<span className="lab-discover-copy"><Icon/><strong>{title}</strong><span>{text}</span></span><span className="lab-circle-go" aria-hidden="true"><ChevronLeft/></span></button>)}
   </section>
  </div>
 </div>;
}

export {ExperiencePanels} from './ExperiencePanels';
