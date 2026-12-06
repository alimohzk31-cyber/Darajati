import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { Download, X } from 'lucide-react';
import {getInstallation,subscribeInstallation,requestInstallation} from '../utils/installation';

export function PWAInstallButton({appearance='button',label='تثبيت التطبيق'}:{appearance?:'button'|'link'|'compact';label?:string}={}) {
  const {installed:isInstalled,prompt:deferredPrompt,checking}=useSyncExternalStore(subscribeInstallation,getInstallation);
  const isIOS=/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const manualIOSInstall=isIOS&&window.isSecureContext&&/safari/i.test(navigator.userAgent)&&!/crios|fxios|edgios|opios/i.test(navigator.userAgent);
  const buttonClass=appearance==='link'?'lab-install-link':appearance==='compact'?'lab-install-compact':'shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-orange-200 hover:border-[#F96B11] text-[#0D2545] text-xs font-bold shadow-2xs transition-colors cursor-pointer';
  const [showIOSGuide,setShowIOSGuide]=useState(false);
  useEffect(()=>{if(isInstalled)setShowIOSGuide(false);},[isInstalled]);
  if(isInstalled||checking)return null;
  const handleInstall=()=>{void requestInstallation().catch(()=>{});};

  if (deferredPrompt) {
    return (
      <button
        type="button"
        onClick={handleInstall}
        className={buttonClass}
      >
        {appearance!=='link'&&<Download className="w-3.5 h-3.5 text-[#F96B11]" />}
        <span>{label}</span>
      </button>
    );
  }

  if (manualIOSInstall) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={buttonClass}
        >
          {appearance!=='link'&&<Download className="w-3.5 h-3.5 text-[#F96B11]" />}
          <span>{label}</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 bg-[#0D2545]/60 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowIOSGuide(false);
            }}
          >
            <div className="w-full max-w-sm bg-white rounded-2xl p-5 shadow-2xl space-y-3 text-right">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-[#0D2545]">
                  تثبيت دراجتي على iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="إغلاق"
                  className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-500" />
                </button>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                1. اضغط على زر <strong>المشاركة (Share)</strong> في متصفح Safari.
                <br />
                2. اختر <strong>إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full h-10 rounded-xl bg-[#0D2545] text-white text-xs font-bold cursor-pointer"
              >
                حسناً
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
