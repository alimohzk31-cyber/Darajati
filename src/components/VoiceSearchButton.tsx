import React,{useEffect,useRef,useState} from 'react';
import {Mic} from 'lucide-react';

type Recognition={lang:string;continuous:boolean;interimResults:boolean;maxAlternatives:number;onstart:(()=>void)|null;onresult:((event:any)=>void)|null;onerror:((event:any)=>void)|null;onend:(()=>void)|null;onspeechend:(()=>void)|null;start:()=>void;stop:()=>void;abort:()=>void};
type VoiceWindow=Window&{SpeechRecognition?:new()=>Recognition;webkitSpeechRecognition?:new()=>Recognition};
export function VoiceSearchButton({value,onTranscript,onFinal,onListeningChange}:{value:string;onTranscript:(text:string)=>void;onFinal:(text:string)=>void;onListeningChange:(active:boolean)=>void}){
 const [phase,setPhase]=useState<'idle'|'starting'|'listening'|'processing'>('idle');
 const [error,setError]=useState('');
 const session=useRef<Recognition|null>(null),text=useRef(''),received=useRef(false),timers=useRef<number[]>([]);
 const callbacks=useRef({onTranscript,onFinal,onListeningChange});callbacks.current={onTranscript,onFinal,onListeningChange};
 const clearTimers=()=>{timers.current.forEach(clearTimeout);timers.current=[];};
 const release=()=>{
  clearTimers();const current=session.current;session.current=null;
  if(current){current.onstart=null;current.onend=null;current.onresult=null;current.onerror=null;current.onspeechend=null;try{current.abort();}catch{/* Already stopped by the browser. */}}
 };
 const cancel=()=>{release();setPhase('idle');callbacks.current.onListeningChange(false);};
 const fail=(message:string)=>{cancel();setError(message);};
 useEffect(()=>()=>{release();callbacks.current.onListeningChange(false);},[]);
 useEffect(()=>{if(session.current&&value!==text.current)cancel();},[value]);
 useEffect(()=>{const leave=()=>{if(document.hidden&&session.current)cancel();};document.addEventListener('visibilitychange',leave);return()=>document.removeEventListener('visibilitychange',leave);},[]);
 const start=()=>{
  if(session.current){cancel();return;}
  setError('');
  const Constructor=(window as VoiceWindow).SpeechRecognition||(window as VoiceWindow).webkitSpeechRecognition;
  if(!Constructor){setError('البحث الصوتي غير مدعوم في هذا المتصفح. تگدر تكتب بحثك بالشريط.');return;}
  if(!navigator.onLine){setError('التعرف الصوتي عبر المتصفح يحتاج اتصالاً في هذا الجهاز. البحث النصي بالمحفوظات متاح دون إنترنت.');return;}
  let recognition:Recognition;
  try{recognition=new Constructor();}catch{setError('تعذر تشغيل الميكروفون. استخدم الكتابة.');return;}
  clearTimers();session.current=recognition;recognition.lang='ar-IQ';recognition.continuous=false;recognition.interimResults=true;recognition.maxAlternatives=1;
  text.current=value;received.current=false;setPhase('starting');callbacks.current.onListeningChange(true);
  const processing=()=>{
   if(session.current!==recognition)return;
   setPhase('processing');clearTimers();
   timers.current.push(window.setTimeout(()=>{if(session.current===recognition)fail('انتهت مهلة خدمة الصوت. تگدر تكتب البحث أو تحاول مرة ثانية.');},8000));
   try{recognition.stop();}catch{cancel();}
  };
  recognition.onstart=()=>{if(session.current===recognition)setPhase('listening');};
  recognition.onresult=event=>{
   if(session.current!==recognition)return;
   const transcript=Array.from(event.results as ArrayLike<any>).map(result=>result[0]?.transcript||'').join(' ').trim();
   if(transcript){received.current=true;text.current=transcript;callbacks.current.onTranscript(transcript);}
  };
  recognition.onspeechend=processing;
  recognition.onerror=event=>{
   if(session.current!==recognition)return;
   const messages:Record<string,string>={'not-allowed':'لم يُسمح بالميكروفون. فعّل الإذن من المتصفح أو اكتب بحثك.','service-not-allowed':'خدمة التعرف الصوتي غير متاحة في هذا المتصفح. استخدم البحث النصي.','audio-capture':'الميكروفون غير متاح أو مستخدم من تطبيق آخر.','network':'تعذر الاتصال بخدمة التعرف الصوتي. تگدر تكتب البحث.','no-speech':'ما سمعت كلام واضح. جرّب مرة ثانية أو اكتب بحثك.','language-not-supported':'اللهجة العراقية غير متاحة في خدمة هذا المتصفح. استخدم البحث النصي.'};
   fail(messages[event.error]||'تعذر التعرف على الكلام. البحث النصي متاح دائماً.');
  };
  recognition.onend=()=>{
   if(session.current!==recognition)return;
   session.current=null;clearTimers();setPhase('idle');callbacks.current.onListeningChange(false);
   if(received.current&&text.current.trim())callbacks.current.onFinal(text.current.trim());
  };
  timers.current.push(window.setTimeout(processing,20000));
  try{recognition.start();}catch{fail('تعذر تشغيل الميكروفون. تحقق من إذن المتصفح أو استخدم الكتابة.');}
 };
 return <>
  <button type="button" aria-label={phase==='idle'?'البحث بالصوت':'إيقاف الاستماع'} aria-pressed={phase!=='idle'} title={error||undefined} onClick={start} className="voice-search-button absolute left-0 top-1/2 -translate-y-1/2 z-10 w-11 h-11 rounded-xl flex items-center justify-center text-[#F96B11] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F96B11]">
   <Mic className="w-4 h-4 shrink-0"/>
   {phase==='listening'&&<span className="voice-wave absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-px pointer-events-none" aria-hidden="true">{[0,1,2].map(i=><i key={i} style={{animationDelay:`${i*.1}s`}}/>)}</span>}
  </button>
  <span className={error?'voice-search-notice absolute left-0 top-full mt-1 z-60 max-w-full rounded-lg border border-slate-200 bg-white text-[#0D2545] px-2 py-1 text-xs shadow-sm':'sr-only'} role="status" aria-live="polite">{error}</span>
 </>;
}
