import React from 'react';
import {Home,LayoutGrid,Plus,Bookmark,MessageCircle} from 'lucide-react';
import {openExperiencePanel} from '../utils/experienceEvents';
export function BottomNav({activeTab,onSelectHome,onSelectCategories,onOpenAdd,onSelectFavorites,favoritesActive=false}:{activeTab:'home'|'categories';onSelectHome:()=>void;onSelectCategories:()=>void;onOpenAdd:()=>void;onSelectFavorites?:()=>void;favoritesActive?:boolean}){
 return <nav aria-label="التنقل الرئيسي" className="lab-bottom-nav">
  <button className={activeTab==='home'&&!favoritesActive?'is-active':''} onClick={onSelectHome}><Home/><span>الرئيسية</span></button>
  <button onClick={()=>openExperiencePanel('community')}><MessageCircle/><span>المجتمع</span></button>
  <button className="lab-add" aria-label="إضافة إعلان" onClick={onOpenAdd}><i><Plus/></i><span>إضافة إعلان</span></button>
  <button className={favoritesActive?'is-active':''} onClick={onSelectFavorites}><Bookmark/><span>المفضلة</span></button>
  <button className={activeTab==='categories'?'is-active':''} onClick={onSelectCategories}><LayoutGrid/><span>الأقسام</span></button>
 </nav>;
}
