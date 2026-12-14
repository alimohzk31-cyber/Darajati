import React,{useEffect,useRef,useState,useSyncExternalStore} from 'react';
import {createPortal} from 'react-dom';
import {Bell,X,CheckCheck,Download} from 'lucide-react';
import {getNotifications,subscribeNotifications,refreshNotifications,markNotificationsRead} from '../utils/publicNotifications';
import {safeNotificationPath} from '../../shared/notifications';
import {appPath} from '../utils/paths';
import {openExperiencePanel} from '../utils/experienceEvents';
async function pushFetch(input:string,init:RequestInit={}){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);try{return await fetch(input,{...init,signal:controller.signal});}finally{clearTimeout(timer);}}
export function NotificationBell({onListing}:{onListing:(id:number)=>void}){
 const updateMessage='التحديث يُحمّل تلقائياً ويُطبّق في وقت آمن بعد انتهاء الكتابة أو الرفع وإغلاق النوافذ.';
 const state=useSyncExternalStore(subscribeNotifications,getNotifications),[open,setOpen]=useState(false),[pushState,setPushState]=useState<'unknown'|'off'|'on'>('unknown'),[pushBusy,setPushBusy]=useState(false),[notice,setNotice]=useState('');
 const trigger=useRef<HTMLButtonElement>(null),dialog=useRef<HTMLDivElement>(null);
 const unread=state.items.filter(r=>!state.read.includes(r.id));
 const supported=window.isSecureContext&&'Notification' in window&&'serviceWorker' in navigator&&'PushManager' in window;
 useEffect(()=>{const refresh=()=>{if(document.visibilityState==='visible')void refreshNotifications();};refresh();const timer=setInterval(refresh,60000);window.addEventListener('online',refresh);document.addEventListener('visibilitychange',refresh);return()=>{clearInterval(timer);window.removeEventListener('online',refresh);document.removeEventListener('visibilitychange',refresh);};},[]);
 useEffect(()=>{if(!('serviceWorker' in navigator))return;const message=(event:MessageEvent)=>{if(event.data?.type==='NOTIFICATIONS_CHANGED')void refreshNotifications(true);};navigator.serviceWorker.addEventListener('message',message);return()=>navigator.serviceWorker.removeEventListener('message',message);},[]);
 useEffect(()=>{if(!('serviceWorker' in navigator))return;const message=(event:MessageEvent)=>{if(event.data?.type==='NOTIFICATIONS_CHANGED')void refreshNotifications(true);};navigator.serviceWorker.addEventListener('message',message);return()=>navigator.serviceWorker.removeEventListener('message',message);},[]);
 useEffect(()=>{if(!open)return;void refreshNotifications();if(supported)void navigator.serviceWorker.getRegistration().then(async r=>setPushState(await r?.pushManager.getSubscription()?'on':'off')).catch(()=>setPushState('off'));},[open,supported]);
 const close=()=>{setOpen(false);trigger.current?.focus();};
 useEffect(()=>{if(!open)return;const overflow=document.body.style.overflow;document.body.style.overflow='hidden';dialog.current?.querySelector<HTMLButtonElement>('button')?.focus();const key=(e:KeyboardEvent)=>{if(e.key==='Escape')close();if(e.key==='Tab'){const items=Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not([disabled]),a[href]')||[]),first=items[0],last=items.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}};document.addEventListener('keydown',key);return()=>{document.body.style.overflow=overflow;document.removeEventListener('keydown',key);};},[open]);
 async function togglePush(){
  if(pushBusy||!supported)return;if(!navigator.onLine){setNotice('الاتصال مطلوب لتغيير اشتراك الهاتف.');return;}setPushBusy(true);setNotice('');let created:PushSubscription|null=null;
  try{
   if(pushState==='on'){
    const registration=await navigator.serviceWorker.getRegistration(),subscription=await registration?.pushManager.getSubscription();
    if(subscription){const r=await pushFetch(appPath('/api/notifications/push/unsubscribe'),{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-Requested-With':'Darajati-Client'},body:JSON.stringify({endpoint:subscription.endpoint})});if(!r.ok)throw Error('تعذر إلغاء الاشتراك على الخادم.');await subscription.unsubscribe();}
    setPushState('off');setNotice('تم إيقاف إشعارات الهاتف.');return;
   }
   // Permission is requested only in direct response to this button press.
   const permission=await Notification.requestPermission();if(permission!=='granted'){setNotice('لم تُمنح صلاحية الإشعارات. تبقى إشعارات الجرس متاحة.');return;}
   const config=await pushFetch(appPath('/api/notifications/push/config'),{cache:'no-store'}).then(r=>r.json());if(!config.enabled||!config.publicKey)throw Error('إشعارات الهاتف غير مفعلة على هذا الخادم بعد.');
   let registration=await navigator.serviceWorker.getRegistration();if(!registration)registration=await navigator.serviceWorker.register(appPath('/sw.js'),{scope:import.meta.env.BASE_URL,updateViaCache:'none'});
   registration=await Promise.race([navigator.serviceWorker.ready,new Promise<never>((_,reject)=>setTimeout(()=>reject(Error('تعذر تجهيز إشعارات الهاتف. حاول مجدداً.')),15000))]);
   const key=Uint8Array.from(atob(config.publicKey.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));let subscription=await registration.pushManager.getSubscription();if(!subscription){subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});created=subscription;}
   const response=await pushFetch(appPath('/api/notifications/push/subscribe'),{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-Requested-With':'Darajati-Client'},body:JSON.stringify(subscription)});if(!response.ok)throw Error('تعذر تسجيل اشتراك الهاتف. حاول مجدداً.');setPushState('on');setNotice('تم تفعيل إشعارات الهاتف. يمكنك إيقافها من هنا.');
  }catch(e:any){if(created)await created.unsubscribe().catch(()=>{});setNotice(e.message||'تعذر تفعيل الإشعارات.');}finally{setPushBusy(false);}
 }
 return <><button ref={trigger} type="button" aria-label={unread.length?`الإشعارات، ${unread.length} غير مقروءة`:'الإشعارات'} aria-haspopup="dialog" className="lab-icon-button lab-notification-bell" onClick={()=>setOpen(true)}><Bell/>{unread.length>0&&<i aria-hidden="true"/>}</button>
 {open&&createPortal(<div className="lab-panel-overlay" onClick={e=>{if(e.target===e.currentTarget)close();}}><div className="lab-panel notification-panel" ref={dialog} role="dialog" aria-modal="true" aria-labelledby="notification-title"><header><h2 id="notification-title">الإشعارات</h2><button onClick={close} aria-label="إغلاق الإشعارات"><X/></button></header>
 <div className="notification-toolbar"><button onClick={()=>markNotificationsRead(state.items.map(r=>r.id))} disabled={!unread.length}><CheckCheck size={16}/>قراءة الكل</button><button onClick={()=>void refreshNotifications(true)} disabled={state.loading}>{state.loading?'جارٍ التحديث...':'تحديث'}</button></div>
 <div className="notification-phone">{supported?<button disabled={pushBusy} onClick={()=>void togglePush()}><Bell size={16}/>{pushBusy?'جارٍ المعالجة...':pushState==='on'?'إيقاف إشعارات الهاتف':'تفعيل إشعارات الهاتف'}</button>:<p>إشعارات الجرس متاحة هنا. إشعارات الهاتف تحتاج متصفحاً داعماً واتصال HTTPS؛ على iPhone افتح التطبيق المثبت من الشاشة الرئيسية.</p>}{notice&&<p role="status">{notice}</p>}</div>
 {state.error&&<p role="status" className="lab-alert">{state.error}</p>}
 {!state.items.length&&!state.loading&&<p className="notification-empty">لا توجد إشعارات جديدة بعد.</p>}
 <div className="notification-rows">{state.items.map(row=><button key={row.id} className={state.read.includes(row.id)?'notification-row':'notification-row is-unread'} onClick={()=>{const url=safeNotificationPath(row.url);if(!url)return;markNotificationsRead([row.id]);if(url==='/'){setNotice(row.id.startsWith('broadcast-')?row.title:updateMessage);return;}close();const target=new URL(url,location.origin);if(target.searchParams.has('listing'))onListing(Number(target.searchParams.get('listing')));else if(target.searchParams.has('section'))openExperiencePanel(target.searchParams.get('section')!,target.searchParams.get('entry')!);else setNotice('أنت تستخدم أحدث نسخة متاحة من دراجتي.');}}><span>{row.kind==='update'?<Download size={18}/>:<Bell size={18}/>}</span><span><strong>{row.title}</strong><small>{new Date(row.createdAt).toLocaleDateString('ar-IQ')}</small></span>{!state.read.includes(row.id)&&<i/>}</button>)}</div>
 </div></div>,document.body)}</>;
}
