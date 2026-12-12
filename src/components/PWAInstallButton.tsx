import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Download, X } from 'lucide-react';
import { getInstallation, subscribeInstallation, requestInstallation } from '../utils/installation';
import { PUBLIC_APP_ORIGIN } from '../utils/paths';

function getBrowserContext() {
  const ua = navigator.userAgent;
  const embeddedName = /FBAN|FBAV|FB_IAB/i.test(ua) ? 'Facebook' : /Instagram/i.test(ua) ? 'Instagram' : /TikTok|BytedanceWebview/i.test(ua) ? 'TikTok' : /Twitter|Line\/|LinkedInApp|Snapchat|Pinterest|MicroMessenger|WhatsApp|Discord|Telegram|Reddit|GSA\//i.test(ua) || /;\s*wv\)/i.test(ua) ? 'التطبيق' : '';
  const ios = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /android/i.test(ua);
  const safari = ios && /safari/i.test(ua) && !/crios|fxios|edgios|opios/i.test(ua);
  const androidWebView = android && (/;\s*wv\)|Version\/\d+(?:\.\d+)*.*Chrome\//i.test(ua) || /Android.*(?:FBAN|FBAV|Instagram|TikTok|BytedanceWebview|LinkedInApp|Snapchat|Pinterest|MicroMessenger|WhatsApp|Discord|Telegram|Reddit|GSA\/|;\s*wv)/i.test(ua));
  const iosWebView = ios && /AppleWebKit/i.test(ua) && !/Safari\//i.test(ua) && !/CriOS\//i.test(ua);
  const androidChrome = android && /Chrome\/\d/i.test(ua) && !/(?:;\s*wv\)|FBAN|FBAV|Instagram|TikTok|BytedanceWebview|EdgA|OPR\/|SamsungBrowser)/i.test(ua);
  // Keep install hand-offs on the exact host the user is reviewing. The
  // production hostname still resolves to the official origin; preview
  // tunnels must never send the user back to production during installation.
  const installOrigin = location.hostname === 'darajati-production.up.railway.app' ? PUBLIC_APP_ORIGIN : location.origin;
  const destination = new URL(installOrigin);
  destination.searchParams.set('darajati_install', '1');
  const chromeAndroid = `intent://${destination.host}${destination.pathname}${destination.search}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(destination.href)};end`;
  const chromeIOS = `googlechromes://navigate?url=${encodeURIComponent(destination.href)}`;
  return { embeddedName, ios, android, safari, androidWebView, iosWebView, androidChrome, chromeAndroid, chromeIOS };
}

export function PWAInstallButton({ appearance = 'button', label = 'تثبيت التطبيق' }: { appearance?: 'button' | 'link' | 'compact'; label?: string } = {}) {
  const { installed, prompt: deferredPrompt } = useSyncExternalStore(subscribeInstallation, getInstallation);
  const [showFallback, setShowFallback] = useState(false);
  const context = getBrowserContext();
  const buttonClass = appearance === 'link' ? 'lab-install-link' : appearance === 'compact' ? 'lab-install-compact' : 'shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-orange-200 hover:border-[#F96B11] text-[#0D2545] text-xs font-bold shadow-2xs transition-colors cursor-pointer';

  useEffect(() => { if (installed) setShowFallback(false); }, [installed]);
  if (installed) return null;

  const showFallbackIfExternalOpenWasBlocked = () => {
    window.setTimeout(() => {
      if (document.visibilityState !== 'hidden') setShowFallback(true);
    }, 1100);
  };

  const handleInstall = async () => {
    // A captured native prompt is the shortest path and must be called from
    // this click's user activation, even when the browser is an in-app view.
    if (deferredPrompt) {
      try {
        await requestInstallation();
        if (!getInstallation().installed && !getInstallation().prompt) setShowFallback(true);
      } catch {
        setShowFallback(true);
      }
      return;
    }

    // Embedded Android browsers should hand off directly to Chrome. The query
    // parameter makes Chrome request its native install prompt on arrival.
    // The native event is authoritative; when it is absent, Android's user
    // agent may still identify an embedded browser as Chrome. Try the Chrome
    // intent in the click itself before showing any fallback instructions.
    if (context.android) {
      try {
        window.location.assign(context.chromeAndroid);
        showFallbackIfExternalOpenWasBlocked();
      } catch {
        setShowFallback(true);
      }
      return;
    }

    // iOS may launch Chrome if it is installed; otherwise offer the shortest
    // supported Safari/Add to Home Screen fallback.
    if (context.ios && !context.safari && (context.embeddedName || context.iosWebView)) {
      try {
        window.location.assign(context.chromeIOS);
        showFallbackIfExternalOpenWasBlocked();
      } catch {
        setShowFallback(true);
      }
      return;
    }

    setShowFallback(true);
  };

  const title = context.embeddedName ? 'خطوة أخيرة لتثبيت دراجتي' : context.ios ? 'إضافة دراجتي إلى الشاشة الرئيسية' : 'تثبيت تطبيق دراجتي';
  const instructions = context.android
    ? `لم تظهر نافذة التثبيت ولم يفتح Chrome تلقائياً. جرّب «فتح Chrome»، أو اختر «فتح في متصفح خارجي» من قائمة (⋯)${context.embeddedName ? ` في ${context.embeddedName}` : ''}.`
    : context.embeddedName && context.ios
      ? `إذا لم يفتح Chrome، اختر «فتح في Safari» من قائمة ${context.embeddedName}، ثم اضغط مشاركة واختر «إضافة إلى الشاشة الرئيسية».`
      : context.ios
        ? context.safari ? 'اضغط مشاركة في Safari ثم اختر «إضافة إلى الشاشة الرئيسية».' : 'افتح الرابط في Safari، واضغط مشاركة ثم «إضافة إلى الشاشة الرئيسية». '
        : context.androidChrome ? 'افتح قائمة Chrome (⋮) واختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».' : 'من قائمة المتصفح اختر «تثبيت دراجتي» أو «إضافة إلى الشاشة الرئيسية». ';

  const retryExternal = () => {
    try {
      window.location.assign(context.android ? context.chromeAndroid : context.chromeIOS);
      showFallbackIfExternalOpenWasBlocked();
    } catch {
      setShowFallback(true);
    }
  };

  return <>
    <button type="button" onClick={() => void handleInstall()} className={buttonClass} aria-haspopup="dialog">
      {appearance !== 'link' && <Download className="w-3.5 h-3.5 text-[#F96B11]" />}
      <span>{label}</span>
    </button>
    {showFallback && createPortal(
      <div className="fixed inset-0 z-[100] bg-[#0D2545]/60 backdrop-blur-xs flex items-center justify-center p-4" onClick={e => { if (e.target === e.currentTarget) setShowFallback(false); }}>
        <section role="dialog" aria-modal="true" aria-labelledby="pwa-install-title" className="w-full max-w-sm bg-white rounded-2xl p-5 shadow-2xl space-y-3 text-right">
          <div className="flex items-center justify-between gap-3">
            <h3 id="pwa-install-title" className="text-sm font-extrabold text-[#0D2545]">{title}</h3>
            <button type="button" onClick={() => setShowFallback(false)} aria-label="إغلاق" className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center cursor-pointer"><X className="w-4 h-4 text-slate-500" /></button>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">{instructions}</p>
          {context.android && <button type="button" onClick={retryExternal} className="w-full h-10 rounded-xl bg-[#0D2545] text-white text-xs font-bold cursor-pointer">فتح Chrome</button>}
          {context.ios && !context.safari && <button type="button" onClick={retryExternal} className="w-full h-10 rounded-xl bg-[#0D2545] text-white text-xs font-bold cursor-pointer">محاولة فتح Chrome</button>}
          {deferredPrompt && <button type="button" onClick={() => void requestInstallation().then(() => { if (getInstallation().installed) setShowFallback(false); }).catch(() => {})} className="w-full h-10 rounded-xl bg-[#0D2545] text-white text-xs font-bold cursor-pointer">إظهار نافذة التثبيت</button>}
          <button type="button" onClick={() => setShowFallback(false)} className="w-full h-8 rounded-xl text-slate-500 hover:bg-slate-50 text-xs font-bold cursor-pointer">حسناً</button>
        </section>
      </div>, document.body
    )}
  </>;
}
