import { appPath, mediaUrl, thumbnailUrl } from '../utils/paths';
import React, { useEffect, useLayoutEffect, useState } from 'react';
import { Bike, WifiOff } from 'lucide-react';
import {
  getLastKnownServerOnline,
  subscribeServerConnectivity,
} from '../utils/api';

export function BrandLogo({light = true, size = 'md'}: {light?: boolean; size?: 'sm' | 'md' | 'lg'}) {
  const iconClass = size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-11 h-11' : 'w-9 h-9';
  const textClass = size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-2xl' : 'text-xl';
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 select-none">
      <img src={appPath('/brand/header-mark.webp')} alt="" className={`${iconClass} object-contain rounded-md`} width={44} height={44} decoding="async" fetchPriority="high" />
      <span className={`font-extrabold tracking-tight ${textClass} ${light ? 'text-white' : 'text-[#0D2545]'}`}>دراجتي</span>
    </span>
  );
}

export function ProgressiveImage({
  src,
  alt,
  className = '',
  containerClassName = '',
  eager = false,
  width,
}: {
  src?: string | null;
  alt: string;
  className?: string;
  containerClassName?: string;
  eager?: boolean;
  width?: 160 | 480 | 960;
}) {
  const [loaded, setLoaded] = useState(false);
  const [errored, setErrored] = useState(false);
  const [useOriginal, setUseOriginal] = useState(false);
  const [retry, setRetry] = useState(0);
  const [online, setOnline] = useState(() => getLastKnownServerOnline());

  useEffect(() => {
    return subscribeServerConnectivity((isOn) => {
      setOnline(isOn);
    });
  }, []);

  // Automatically retry image loading once internet returns or src changes
  useLayoutEffect(() => {
    setErrored(false);
    setLoaded(false);
    setUseOriginal(false);
    setRetry(0);
  }, [src]);

  useEffect(() => {
    if (online) setErrored(false);
  }, [online]);

  // Retry only failed image reads, with a small bounded backoff. Never retry mutations.
  useEffect(() => {
    if (!errored || !navigator.onLine || retry >= 2) return;
    const timer = window.setTimeout(() => {
      setRetry(value => value + 1);
      setUseOriginal(false);
      setErrored(false);
    }, retry === 0 ? 2000 : 6000);
    return () => window.clearTimeout(timer);
  }, [errored, retry]);

  useEffect(() => {
    const reconnect = () => {
      setRetry(0);
      setUseOriginal(false);
      setErrored(false);
    };
    window.addEventListener('online', reconnect);
    return () => window.removeEventListener('online', reconnect);
  }, []);

  if (!src || errored) {
    const offlineMissing = Boolean(src) && errored && !online;
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 text-slate-500 p-2 ${containerClassName}`}
      >
        {offlineMissing ? (
          <>
            <WifiOff className="w-6 h-6 mb-1.5 text-slate-400" strokeWidth={1.8} />
            <span className="text-[11px] font-bold text-center leading-snug text-slate-500">
              هذا المحتوى يحتاج اتصالًا بالإنترنت
            </span>
          </>
        ) : (
          <>
            <Bike className="w-8 h-8 mb-1 opacity-60" strokeWidth={1.6} />
            <span className="text-[11px] font-medium px-2 text-center line-clamp-1">
              {alt}
            </span>
            {src && <button type="button" className="text-[11px] underline mt-1" onClick={event=>{event.stopPropagation();setRetry(value=>value+1);setErrored(false);}}>إعادة تحميل الصورة</button>}
          </>
        )}
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-slate-100 ${containerClassName}`}>
      {!loaded && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-slate-100 via-slate-200 to-slate-100 animate-pulse"
        />
      )}
      <img
        key={retry}
        src={width && !useOriginal ? thumbnailUrl(src,width) : mediaUrl(src)}
        alt={alt}
        loading={eager ? 'eager' : 'lazy'}
        fetchPriority={eager ? 'high' : 'auto'}
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
        onError={() => {if(width&&!useOriginal)setUseOriginal(true);else setErrored(true);}}
        className={`w-full h-full object-cover transition-opacity duration-300 ${
          loaded ? 'opacity-100' : 'opacity-0'
        } ${className}`}
      />
    </div>
  );
}
