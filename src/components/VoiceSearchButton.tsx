import React,{useEffect,useRef,useState} from 'react';
import {Mic,Square,X} from 'lucide-react';
type Recognition={lang:string;continuous:boolean;interimResults:boolean;maxAlternatives:number;onstart:(()=>void)|null;onresult:((event:any)=>void)|null;onerror:((event:any)=>void)|null;onend:(()=>void)|null;onspeechend:(()=>void)|null;start:()=>void;stop:()=>void;abort:()=>void};
type VoiceWindow=Window&{SpeechRecognition?:new()=>Recognition;webkitSpeechRecognition?:new()=>Recognition};
export function VoiceSearchButton({value,onTranscript,onFinal,onListeningChange}:{value:string;onTranscript:(text:string)=>void;onFinal:(text:string)=>void;onListeningChange:(active:boolean)=>void}){
 const [phase,setPhase]=useState<'idle'|'listening'|'processing'>('idle'),[message,setMessage]=useState(''),[language,setLanguage]=useState('ar-IQ');
 const session=useRef<Recognition|null>(null),text=useRef(''),active=useRef(false),failed=useRef(false),timers=useRef<number[]>([]),callbacks=useRef({onTranscript,onFinal,onListeningChange});callbacks.current={onTranscript,onFinal,onListeningChange};
 const clearTimers=()=>{timers.current.forEach(clearTimeout);timers.current=[];};
 const cancel=()=>{failed.current=true;active.current=false;clearTimers();const current=session.current;session.current=null;if(current){current.onend=null;current.onresult=null;current.onerror=null;current.abort();}setPhase('idle');callbacks.current.onListeningChange(false);};
 useEffect(()=>()=>{clearTimers();active.current=false;const current=session.current;session.current=null;if(current){current.onend=null;current.onresult=null;current.onerror=null;current.abort();}callbacks.current.onListeningChange(false);},[]);
 useEffect(()=>{if(active.current&&value!==text.current){cancel();setMessage('تگدر تعدّل النص وتبحث بالكتابة.');}},[value]);
 useEffect(()=>{const leave=()=>{if(document.hidden&&active.current){cancel();setMessage('توقف الاستماع عند مغادرة الصفحة.');}};document.addEventListener('visibilitychange',leave);return()=>document.removeEventListener('visibilitychange',leave);},[]);
 const start=(locale=language)=>{
  if(active.current){const current=session.current;setPhase('processing');try{current?.stop();}catch{cancel();}return;}
  const Constructor=(window as VoiceWindow).SpeechRecognition||(window as VoiceWindow).webkitSpeechRecognition;
  if(!Constructor){setMessage('البحث الصوتي غير مدعوم في هذا المتصفح. تگدر تكتب بحثك بالشريط.');return;}
  if(!navigator.onLine){setMessage('التعرف الصوتي عبر المتصفح يحتاج اتصالاً في هذا الجهاز. البحث النصي بالمحفوظات متاح دون إنترنت.');return;}
  clearTimers();const recognition=new Constructor();session.current=recognition;recognition.lang=locale;recognition.continuous=false;recognition.interimResults=true;recognition.maxAlternatives=1;text.current=value;failed.current=false;active.current=true;setMessage('');setPhase('listening');callbacks.current.onListeningChange(true);
  recognition.onstart=()=>{if(session.current===recognition)setPhase('listening');};
  recognition.onresult=event=>{if(session.current!==recognition||!active.current)return;const transcript=Array.from(event.results as ArrayLike<any>).map(result=>result[0]?.transcript||'').join(' ').trim();if(transcript){text.current=transcript;callbacks.current.onTranscript(transcript);}};
  recognition.onspeechend=()=>{if(session.current!==recognition)return;setPhase('processing');try{recognition.stop();}catch{cancel();}};
  recognition.onerror=event=>{if(session.current!==recognition)return;failed.current=true;const messages:Record<string,string>={'not-allowed':'لم يُسمح بالميكروفون. فعّل الإذن من المتصفح أو اكتب بحثك.','service-not-allowed':'خدمة التعرف الصوتي غير متاحة في هذا المتصفح. استخدم البحث النصي.','audio-capture':'الميكروفون غير متاح أو مستخدم من تطبيق آخر.','network':'تعذر الاتصال بخدمة التعرف الصوتي التي يوفرها المتصفح. تگدر تكتب البحث.','no-speech':'ما سمعت كلام واضح. جرّب مرة ثانية أو اكتب بحثك.','language-not-supported':'اللهجة المختارة غير متاحة في خدمة المتصفح. اختر العربية أو الإنجليزية وجرّب مرة ثانية.','aborted':'توقف الاستماع.'};cancel();setMessage(messages[event.error]||'تعذر التعرف على الكلام. البحث النصي متاح دائماً.');};
  recognition.onend=()=>{if(session.current!==recognition)return;session.current=null;active.current=false;clearTimers();setPhase('idle');callbacks.current.onListeningChange(false);if(!failed.current&&text.current.trim()&&text.current!==value){callbacks.current.onFinal(text.current.trim());setMessage('تم تحويل الكلام إلى نص. تگدر تعدّله وتبحث من جديد.');}else if(!failed.current)setMessage('ما وصل نص جديد. جرّب مرة ثانية أو اكتب بحثك.');};
  timers.current.push(window.setTimeout(()=>{if(session.current!==recognition)return;try{recognition.stop();}catch{cancel();return;}setPhase('processing');timers.current.push(window.setTimeout(()=>{if(session.current===recognition){cancel();setMessage('انتهت مهلة خدمة الصوت. تگدر تكتب البحث أو تحاول مرة ثانية.');}},8000));},20000));
  try{recognition.start();}catch{cancel();setMessage('تعذر تشغيل الميكروفون. تحقق من إذن المتصفح أو استخدم الكتابة.');}
 };
 return <>
  <button type="button" aria-label={phase==='idle'?'البحث بالصوت':'إيقاف الاستماع'} aria-pressed={phase!=='idle'} onClick={()=>start()} className={`voice-search-button absolute left-0 top-1/2 -translate-y-1/2 w-11 h-11 rounded-xl flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F96B11] ${phase!=='idle'?'text-[#F96B11]':'text-slate-500 hover:text-[#F96B11]'}`}>
   {phase==='idle'?<Mic className="w-4 h-4"/>:<Square className="w-4 h-4 fill-current"/>}
  </button>
  {(phase!=='idle'||message)&&<div className="voice-search-panel absolute top-full inset-x-0 mt-1.5 rounded-xl border border-slate-200 bg-white text-[#0D2545] shadow-lg p-3 z-60 text-sm" aria-live="polite">
   <div className="flex items-center justify-between gap-2"><div className="flex items-center gap-2" role="status">{phase!=='idle'&&<span className="voice-wave flex items-center gap-0.5 text-[#F96B11]" aria-hidden="true">{[0,1,2,3,4].map(i=><i key={i} style={{animationDelay:`${i*.1}s`}}/>)}</span>}<span>{phase==='listening'?'احچي، جاي أسمعك':phase==='processing'?'جاري تحويل الكلام إلى نص...':message}</span></div><button type="button" aria-label="إغلاق البحث الصوتي" className="w-9 h-9 shrink-0 flex items-center justify-center" onClick={()=>{cancel();setMessage('');}}><X className="w-4 h-4"/></button></div>
   <p className="text-xs text-slate-500 mt-1.5">التعرف خدمة يوفرها متصفحك وقد تعالج الصوت خارج الجهاز. دراجتي لا يحفظ التسجيلات ولا يرفعها إلى Supabase. الكتابة متاحة دائماً.</p>
   {phase==='idle'&&<div className="flex items-center gap-2 mt-2"><select aria-label="لغة البحث الصوتي" value={language} onChange={e=>setLanguage(e.target.value)} className="bg-white text-[#0D2545] border border-slate-200 rounded-lg p-1.5 text-xs"><option value="ar-IQ">العراقية — ar-IQ</option><option value="ar-SA">العربية</option><option value="en-US">English</option></select><button type="button" onClick={()=>start()} className="text-[#F96B11] font-bold text-xs">ابدأ الاستماع</button></div>}
  </div>}
 </>;
}
