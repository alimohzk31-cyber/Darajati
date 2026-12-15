import React,{useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {ChevronDown,ChevronRight,MapPin,Newspaper,Users} from 'lucide-react';
import './admin-social-flyout.css';
export type ExperienceSection='community'|'news'|'trips';
export type ExperienceView='create'|'approved'|'pending'|'rejected'|'upcoming'|'past'|'archived'|'manage';
const groups: Array<{id:ExperienceSection;label:string;icon:typeof Users;items:Array<{label:string;view:ExperienceView}>}>=[
 {id:'community',label:'إدارة المجتمع',icon:Users,items:[{label:'إضافة منشور جديد',view:'create'},{label:'المنشورات المنشورة',view:'approved'},{label:'المنشورات بانتظار الموافقة',view:'pending'},{label:'المنشورات المرفوضة',view:'rejected'},{label:'إدارة المجتمعات والتعليقات',view:'manage'}]},
 {id:'news',label:'إدارة الأخبار',icon:Newspaper,items:[{label:'إضافة خبر جديد',view:'create'},{label:'الأخبار المنشورة',view:'approved'},{label:'الأخبار بانتظار الموافقة',view:'pending'},{label:'الأخبار المرفوضة',view:'rejected'},{label:'أرشيف الأخبار',view:'archived'}]},
 {id:'trips',label:'إدارة الرحلات',icon:MapPin,items:[{label:'إضافة رحلة جديدة',view:'create'},{label:'الرحلات القادمة',view:'upcoming'},{label:'الرحلات السابقة',view:'past'},{label:'الرحلات بانتظار الموافقة',view:'pending'},{label:'الرحلات المرفوضة',view:'rejected'}]},
];
export function AdminSocialFlyout({onNavigate}:{onNavigate:()=>boolean}){
 const [open,setOpen]=useState(false),[expanded,setExpanded]=useState<ExperienceSection|null>(null);
 const [position,setPosition]=useState({left:8,top:8,width:240});
 const trigger=useRef<HTMLButtonElement>(null),menu=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(!open)return;
  const positionMenu=()=>{const rect=trigger.current?.getBoundingClientRect();if(!rect)return;const width=Math.min(248,window.innerWidth-16);setPosition({width,left:Math.max(8,Math.min(rect.right+8,window.innerWidth-width-8)),top:Math.max(8,Math.min(rect.top,window.innerHeight-100))});};
  const outside=(event:PointerEvent)=>{if(!trigger.current?.contains(event.target as Node)&&!menu.current?.contains(event.target as Node))setOpen(false)};
  const key=(event:KeyboardEvent)=>{if(event.key==='Escape'){setOpen(false);trigger.current?.focus()}};
  positionMenu();document.addEventListener('pointerdown',outside);document.addEventListener('keydown',key);window.addEventListener('resize',positionMenu);window.addEventListener('scroll',positionMenu,true);
  return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',key);window.removeEventListener('resize',positionMenu);window.removeEventListener('scroll',positionMenu,true)};
 },[open]);
 const choose=(section:ExperienceSection,view:ExperienceView)=>{if(!onNavigate())return;setOpen(false);setExpanded(null);window.dispatchEvent(new CustomEvent('darajati-experience-panel',{detail:{section:'moderation',adminTab:section,view}}))};
 return <><button ref={trigger} type="button" aria-expanded={open} aria-controls="admin-social-flyout" onClick={()=>setOpen(v=>!v)} className="admin-social-trigger"><span><Users aria-hidden="true"/>الخدمات الاجتماعية</span><ChevronRight aria-hidden="true"/></button>
 {open&&createPortal(<div ref={menu} id="admin-social-flyout" dir="rtl" aria-label="الخدمات الاجتماعية" className="admin-social-flyout" style={{left:position.left,top:position.top,width:position.width,maxHeight:`calc(100dvh - ${position.top+8}px)`}}>{groups.map(group=>{const Icon=group.icon,active=expanded===group.id;return <div key={group.id}><button type="button" className="admin-social-group" aria-expanded={active} onClick={()=>setExpanded(active?null:group.id)}><span><Icon aria-hidden="true"/>{group.label}</span><ChevronDown aria-hidden="true" className={active?'is-open':''}/></button>{active&&<div className="admin-social-options">{group.items.map(item=><button key={item.view} type="button" onClick={()=>choose(group.id,item.view)}>{item.label}</button>)}</div>}</div>})}</div>,document.body)}</>;
}
