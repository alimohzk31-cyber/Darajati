import type {PublicNotification} from '../../shared/notifications';
import {safeNotificationPath} from '../../shared/notifications';
import {appPath} from './paths';
const key='darajati-public-notifications-v1';
interface State {items:PublicNotification[];read:string[];error:string;loading:boolean;}
let stored:any;try{if(import.meta.env.VITE_READ_ONLY_PREVIEW!=='true'||localStorage.getItem('darajati-preview-real-public-v1')==='1')stored=JSON.parse(localStorage.getItem(key)||'{}');}catch{}
const clean=(items:any):PublicNotification[]=>Array.isArray(items)?Array.from(new Map<string,PublicNotification>(items.filter(r=>r&&typeof r.id==='string'&&r.id.length<=160&&typeof r.title==='string'&&r.title.length<=200&&Number.isFinite(Date.parse(r.createdAt))&&safeNotificationPath(r.url)&&['listing','maintenance','parts','news','community','trips','update'].includes(r.kind)).slice(0,100).map(r=>[r.id,r])).values()):[];
let state:State={items:clean(stored?.items),read:Array.isArray(stored?.read)?stored.read.filter((s:any)=>typeof s==='string').slice(-300):[],error:'',loading:false};
const listeners=new Set<()=>void>();let task:Promise<void>|null=null,lastFetch=0;
function publish(){listeners.forEach(fn=>fn());try{localStorage.setItem(key,JSON.stringify({items:state.items,read:state.read}));}catch{}}
export const subscribeNotifications=(fn:()=>void)=>{listeners.add(fn);return()=>{listeners.delete(fn);};};
export const getNotifications=()=>state;
export function markNotificationsRead(ids:string[]){state={...state,read:[...new Set([...state.read,...ids])].slice(-300)};publish();}
export function refreshNotifications(force=false){
 if(task)return task;if(!navigator.onLine||(!force&&Date.now()-lastFetch<30000))return Promise.resolve();
 lastFetch=Date.now();state={...state,loading:true};publish();
 task=(async()=>{const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);try{
  const response=await fetch(appPath('/api/notifications'),{credentials:'same-origin',cache:'no-store',signal:controller.signal});if(!response.ok)throw Error();
  state={...state,items:clean(await response.json()),error:''};
 }catch{state={...state,error:'تعذر تحديث الإشعارات. المحفوظة للقراءة فقط حتى عودة الاتصال.'};}finally{clearTimeout(timer);state={...state,loading:false};task=null;publish();}})();return task;
}
window.addEventListener('storage',event=>{if(event.key!==key)return;try{const next=JSON.parse(event.newValue||'{}');state={...state,items:clean(next.items),read:Array.isArray(next.read)?next.read.filter((s:any)=>typeof s==='string').slice(-300):[]};listeners.forEach(fn=>fn());}catch{}});
