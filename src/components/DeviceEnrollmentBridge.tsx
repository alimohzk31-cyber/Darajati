import React,{useState} from 'react';
import {startAuthentication,startRegistration} from '@simplewebauthn/browser';
import {createSessionKey,saveSearchKey,searchProof,signDeviceLogin} from '../utils/deviceProof';

async function post(path:string,body:unknown){
 const response=await fetch('/api/device-enrollment/'+path,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-Requested-With':'Darajati-Client'},body:JSON.stringify(body)});
 if(!response.ok)throw new Error('Request rejected');
 return response.json();
}
export default function DeviceEnrollmentBridge(){
 const [token,setToken]=useState(''),[pin,setPin]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[enrolled,setEnrolled]=useState(false);
 async function submit(event:React.FormEvent){
  event.preventDefault();if(busy)return;setBusy(true);setMessage('');
  try{
   if(!enrolled){
    const challenge=await post('start',{pin,token:token.trim()});
    const response=await startRegistration({optionsJSON:challenge.options});
    const proof=await createSessionKey(challenge.id);
    await post('finish',{id:challenge.id,response,searchKey:proof.publicKey,searchSignature:proof.signature});
    await saveSearchKey(proof.privateKey,proof.publicKey);
    setToken('');setEnrolled(true);setMessage('تم اعتماد الجهاز. اضغط تحقق لاختبار الرمز وقفل الشاشة.');
   }else{
    const proof=await searchProof(pin);if(!proof)throw new Error('Missing device proof');
    const challenge=await post('test-start',{pin,proof});
    const response=await startAuthentication({optionsJSON:challenge.options});
    const session=await createSessionKey(challenge.id);
    const deviceSignature=await signDeviceLogin(challenge.id,session.publicKey);
    await post('test-finish',{id:challenge.id,response,proofKey:session.publicKey,proofSignature:session.signature,deviceSignature});
    setPin('');setMessage('نجح التحقق من الرمز والجهاز. أصبح هذا الجهاز جاهزاً للدخول بعد التحديث.');
   }
  }catch{setMessage('تعذّر إكمال الاعتماد أو التحقق. تحقق من الرمز واستخدم قفل الشاشة على الجهاز نفسه.');}
  finally{setBusy(false);}
 }
 return <main dir="rtl" className="min-h-screen bg-slate-50 p-6 flex items-center justify-center"><form onSubmit={submit} className="w-full max-w-md rounded-2xl bg-white p-6 shadow space-y-4"><h1 className="text-xl font-bold">اعتماد الجهاز</h1>{!enrolled&&<label className="block">رمز اعتماد الجهاز<input required autoComplete="off" value={token} onChange={e=>setToken(e.target.value)} className="block w-full rounded-xl border p-3 mt-1"/></label>}<label className="block">رمز الإدارة<input required type="password" autoComplete="off" value={pin} onChange={e=>setPin(e.target.value)} className="block w-full rounded-xl border p-3 mt-1"/></label><button disabled={busy} className="rounded-xl bg-violet-700 px-6 py-3 text-white">{busy?'جارٍ التحقق…':enrolled?'تحقق':'اعتماد'}</button>{message&&<p role="status">{message}</p>}</form></main>;
}
