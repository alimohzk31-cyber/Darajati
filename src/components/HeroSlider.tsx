import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {mediaUrl} from '../utils/paths';
import { SliderItem } from '../types';


export function HeroSlider({
  slides,
  onSlideClick,
  pauseMedia = false,
  captions,
}: {
  slides: SliderItem[];
  onSlideClick?: (slide: SliderItem) => void;
  pauseMedia?: boolean;
  captions?:string[];
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const startXRef = useRef<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const didDragRef = useRef(false);

  const count = slides.length;
  const [visible,setVisible]=useState(()=>!document.hidden);
  const [inView,setInView]=useState(true);
  const [loadedUrl, setLoadedUrl] = useState('');
  const [mediaRetry,setMediaRetry]=useState(0);
  useEffect(()=>{const retry=()=>setMediaRetry(value=>value+1);window.addEventListener('online',retry);return()=>window.removeEventListener('online',retry);},[]);
  const currentUrl = slides[activeIndex]?.image_url;
  const activeImage = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (currentUrl && activeImage.current?.complete && activeImage.current.naturalWidth > 0) {
      setLoadedUrl(currentUrl);
    }
  }, [activeIndex, currentUrl]);
  const preloadNext = !pauseMedia && visible && inView && loadedUrl === currentUrl;
  const [reducedMotion,setReducedMotion]=useState(()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(()=>{const changed=()=>setVisible(!document.hidden);document.addEventListener('visibilitychange',changed);const media=window.matchMedia('(prefers-reduced-motion: reduce)');const motion=()=>setReducedMotion(media.matches);media.addEventListener('change',motion);const observer=new IntersectionObserver(([entry])=>setInView(entry.isIntersecting));if(containerRef.current)observer.observe(containerRef.current);return()=>{document.removeEventListener('visibilitychange',changed);media.removeEventListener('change',motion);observer.disconnect();};},[]);

  useEffect(() => {
    if (activeIndex >= count && count > 0) {
      setActiveIndex(0);
    }
  }, [count, activeIndex]);

  useEffect(() => {
    if (pauseMedia || count <= 1 || isDragging || !visible || !inView || reducedMotion) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % count);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [count, isDragging, visible, inView, reducedMotion, activeIndex, pauseMedia]);

  if (count === 0) return null;

  const goTo = (idx: number) => {
    setActiveIndex((idx + count) % count);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (count <= 1 || (e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    startXRef.current = e.clientX;
    didDragRef.current = false;
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (startXRef.current === null) return;
    const delta = e.clientX - startXRef.current;
    if (Math.abs(delta) > 6) {
      didDragRef.current = true;
    }
    const width = containerRef.current?.offsetWidth || 360;
    const clamped = Math.max(-width * 0.45, Math.min(width * 0.45, delta));
    setDragOffset(clamped);
  };

  const handlePointerEnd = () => {
    if (startXRef.current === null) return;
    const threshold = 45;
    if (dragOffset < -threshold) {
      goTo(activeIndex + 1);
    } else if (dragOffset > threshold) {
      goTo(activeIndex - 1);
    }
    startXRef.current = null;
    setIsDragging(false);
    setDragOffset(0);
  };

  return (
    <section
      ref={containerRef}
      aria-label="عروض دراجتي المميزة"
      className="reference-slider relative w-full overflow-hidden rounded-2xl shadow-md bg-[#0D2545] select-none touch-pan-y"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={() => {startXRef.current=null;setIsDragging(false);setDragOffset(0);}}
      onPointerLeave={handlePointerEnd}
    >
      {/* Keep slide track LTR internally so translateX percentage is deterministic inside frame */}
      <div
        dir="ltr"
        className="flex"
        style={{
          transform: `translate3d(calc(-${activeIndex * 100}% + ${dragOffset}px), 0, 0)`,
          transition: isDragging || reducedMotion ? 'none' : 'transform 320ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        {slides.map((slide, idx) => (
          <div
            key={slide.id}
            dir="rtl"
            onClick={() => {
              if (!didDragRef.current && onSlideClick) {
                onSlideClick(slide);
              }
            }}
            className={`reference-slider__slide relative w-full shrink-0 ${
              slide.link_category_id ? 'cursor-pointer' : ''
            }`}
          >
            {(idx===activeIndex || (preloadNext && idx===(activeIndex+1)%count) ||
              (isDragging && idx===(activeIndex-1+count)%count)) && <img
              key={`${slide.id}:${mediaRetry}`}
              src={mediaUrl(slide.image_url)}
              ref={idx === activeIndex ? activeImage : undefined}
              alt={captions?.[idx] || slide.subtitle || slide.title}
              width={1200} height={400}
              loading={idx===activeIndex?'eager':'lazy'}
              decoding="async"
              fetchPriority={idx===activeIndex?'high':'low'}
              draggable={false}
              onLoad={event => { event.currentTarget.style.visibility='';if (idx === activeIndex) setLoadedUrl(slide.image_url); }}
              onError={event=>{const image=event.currentTarget;const fallback=slides[0]?.image_url;if(fallback && image.getAttribute('src')!==mediaUrl(fallback)){image.src=mediaUrl(fallback);}else{image.style.visibility='hidden';}}}
              className="w-full h-full object-cover object-center pointer-events-none"
            />}
            {/* Measured gradient scrim for WCAG AA contrast */}
            <div
              aria-hidden="true"
              className="reference-slider__scrim absolute inset-0"
            />
            <div className="reference-slider__copy absolute inset-y-0 right-0 flex flex-col justify-center text-white">
              <h2 title={captions?.[idx] || slide.title}>
                {captions?.[idx] || slide.title}
              </h2>
              {/* Signature orange curved underline matching reference */}
              {!captions&&<svg
                viewBox="0 0 160 12"
                className="reference-slider__underline"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M2 8C48 2 112 2 158 7"
                  stroke="#F96B11"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
              </svg>}
              {!captions&&slide.subtitle && (
                <p title={slide.subtitle}>
                  {slide.subtitle}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Desktop prev/next buttons */}
      {count > 1 && (
        <>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goTo(activeIndex - 1);
            }}
            aria-label="الشريحة السابقة"
            className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/35 hover:bg-black/55 text-white items-center justify-center backdrop-blur-sm transition-colors cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goTo(activeIndex + 1);
            }}
            aria-label="الشريحة التالية"
            className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/35 hover:bg-black/55 text-white items-center justify-center backdrop-blur-sm transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        </>
      )}

      {count > 1 && <div className="absolute bottom-1 left-1/2 -translate-x-1/2 rounded-full bg-[#061b34]/85 px-2 py-0.5 text-[10px] sm:text-xs text-white tabular-nums pointer-events-none" dir="ltr" aria-label={`الصورة ${activeIndex+1} من ${count}`} data-slider-counter>{activeIndex+1}/{count}</div>}
    </section>
  );
}
