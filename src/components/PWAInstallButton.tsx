import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Download, ExternalLink, X } from 'lucide-react';
import { getInstallation, subscribeInstallation, requestInstallation } from '../utils/installation';
import { PUBLIC_APP_ORIGIN } from '../utils/paths';

function getBrowserContext() {
  const ua = navigator.userAgent;
  const embeddedName = /FBAN|FBAV|FB_IAB/i.test(ua) ? 'Facebook' : /Instagram/i.test(ua) ? 'Instagram' : /TikTok|BytedanceWebview/i.test(ua) ? 'TikTok' : /Twitter|Line\//i.test(ua) ? 'التطبيق' : '';
  const ios = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /android/i.test(ua);
  const safari = ios && /safari/i.test(ua) && !/crios|fxios|edgios|opios/i.test(ua);
  const chromeIntent = `intent://${new URL(PUBLIC_APP_ORIGIN).host}/#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(`${PUBLIC_APP_ORIGIN}/`)};end`;
  const chromeIOS = `googlechrome://navigate?url=${encodeURIComponent(`${PUBLIC_APP_ORIGIN}/`)}`;
  return { embeddedName, ios, android, safari, chromeIntent, chromeIOS };
}

export function PWAInstallButton({ appearance = 'button', label = 'تثبيت التطبيق' }: { appearance?: 'button' | 'link' | 'compact'; label?: string } = {}) {
  const { installed, prompt: deferredPrompt } = useSyncExternalStore(subscribeInstallation, getInstallation);
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);
  const context = getBrowserContext();
  const buttonClass = appearance === 'link' ? 'lab-install-link' : appearance === 'compact' ? 'lab-install-compact' : 'shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-orange-200 hover:border-[#F96B11] text-[#0D2545] text-xs font-bold shadow-2xs transition-colors cursor-pointer';

  useEffect(() => { if (installed) setShowGuide(false); }, [installed]);
  if (installed) return null;

  const handleInstall = async () => {
    if (deferredPrompt) {
      try {
        await requestInstallation();
        if (!getInstallation().installed) setShowGuide(true);
      } catch {
        setShowGuide(true);
      }
      return;
    }
    setCopied(false);
    setShowGuide(true);
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${PUBLIC_APP_ORIGIN}/`);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const title = context.embeddedName ? 'افتح دراجتي في المتصفح الخارجي' : context.ios && context.safari ? 'تثبيت دراجتي على iPhone / iPad' : 'تثبيت تطبيق دراجتي';
  const directions = context.embeddedName
    ? context.ios
      ? `في متصفح ${context.embeddedName}، افتح قائمة المشاركة أو (⋯)، ثم اختر «فتح في Safari» أو انسخ الرابط وافتحه في Chrome.`
      : `في متصفح ${context.embeddedName}، إذا لم يفتح Chrome مباشرة، افتح قائمة (⋯) واختر «فتح في متصفح خارجي» أو انسخ الرابط والصقه في Chrome.`
    : context.ios && context.safari
      ? 'اضغط «مشاركة» في Safari ثم اختر «إضافة إلى الشاشة الرئيسية».'
      : context.ios
        ? 'افتح الرابط في Safari أو Chrome. في Safari اضغط «مشاركة» ثم «إضافة إلى الشاشة الرئيسية».'
        : 'افتح الرابط في Chrome أو متصفح يدعم التطبيقات، ثم اختر «تثبيت دراجتي» أو «إضافة إلى الشاشة الرئيسية» من قائمة المتصفح.';

  return <>
    <button type="button" onClick={() => void handleInstall()} className={buttonClass} aria-haspopup="dialog">
      {appearance !== 'link' && <Download className="w-3.5 h-3.5 text-[#F96B11]" />}
      <span>{label}</span>
    </button>
    {showGuide && createPortal(
      <div className="fixed inset-0 z-[100] bg-[#0D2545]/60 backdrop-blur-xs flex items-center justify-center p-4" onClick={e => { if (e.target === e.currentTarget) setShowGuide(false); }}>
        <section role="dialog" aria-modal="true" aria-labelledby="pwa-install-title" className="w-full max-w-sm bg-white rounded-2xl p-5 shadow-2xl space-y-4 text-right">
          <div className="flex items-center justify-between gap-3">
            <h3 id="pwa-install-title" className="text-sm font-extrabold text-[#0D2545]">{title}</h3>
            <button type="button" onClick={() => setShowGuide(false)} aria-label="إغلاق" className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center cursor-pointer"><X className="w-4 h-4 text-slate-500" /></button>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">{directions}</p>
          {context.embeddedName && context.android && <a href={context.chromeIntent} className="w-full h-10 rounded-xl bg-[#0D2545] text-white text-xs font-bold cursor-pointer inline-flex items-center justify-center gap-2"><ExternalLink size={15} />فتح في Chrome</a>}
          {context.embeddedName && context.ios && <a href={context.chromeIOS} className="w-full h-10 rounded-xl bg-[#0D2545] text-white text-xs font-bold cursor-pointer inline-flex items-center justify-center gap-2"><ExternalLink size={15} />محاولة الفتح في Chrome</a>}
          <button type="button" onClick={() => void copyLink()} className="w-full h-10 rounded-xl border border-orange-200 text-[#0D2545] text-xs font-bold hover:border-[#F96B11] cursor-pointer">{copied ? 'تم نسخ رابط دراجتي' : 'نسخ رابط التطبيق'}</button>
          <button type="button" onClick={() => setShowGuide(false)} className="w-full h-9 rounded-xl text-slate-500 hover:bg-slate-50 text-xs font-bold cursor-pointer">حسناً</button>
        </section>
      </div>, document.body
    )}
  </>;
}
