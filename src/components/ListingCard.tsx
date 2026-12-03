import React from 'react';
import { Heart, MapPin } from 'lucide-react';
import { formatArabicDate, formatPriceThousands, Listing } from '../types';
import { ProgressiveImage } from './BrandLogo';

export const ListingCard=React.memo(function ListingCard({listing,isFavorite,onToggleFavorite,onSelect,eager=false}: {
  listing: Listing;
  isFavorite: boolean;
  onToggleFavorite: (id: number) => void;
  onSelect: (listing: Listing) => void;
  eager?: boolean;
}) {
  const coverImage=listing.images.find(image=>image.isCover)?.url||listing.images[0]?.url;
  const publishedAt=listing.published_at||listing.created_at;
  const agreedPrice=listing.category_slug==='maintenance'&&listing.price_iqd===0;
  const metadata=[listing.category_slug==='maintenance'?listing.service_details?.service_type:listing.brand,listing.model_year?`موديل ${listing.model_year}`:null].filter(Boolean).join(' · ');
  return <article data-layout="row" data-listing-id={listing.id} className="listing-card group bg-white border border-slate-200/70 shadow-sm hover:shadow-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F96B11]"
    role="button" tabIndex={0} onClick={()=>onSelect(listing)} onKeyDown={event=>{if(event.target===event.currentTarget&&(event.key==='Enter'||event.key===' ')){event.preventDefault();onSelect(listing);}}}>
    <div className="listing-card__image relative overflow-hidden bg-slate-100">
      <ProgressiveImage src={coverImage} width={480} eager={eager} alt={listing.title} containerClassName="w-full h-full" className="group-hover:scale-[1.03] transition-transform duration-300"/>
      {listing.status==='sold'&&<div className="absolute inset-0 bg-[#0D2545]/60 flex items-center justify-center"><span className="text-white font-extrabold text-sm px-3 py-1 bg-[#0D2545]/90 rounded-lg">تم البيع</span></div>}
    </div>
    <div className="listing-card__body">
      <h3 className="font-bold text-[#0D2545] line-clamp-1">{listing.title}</h3>
      {metadata&&<p className="listing-card__metadata text-slate-500 truncate">{metadata}</p>}
      <p className="listing-card__location text-slate-500 flex items-center gap-1 min-w-0"><MapPin className="w-3.5 h-3.5 shrink-0"/><span className="truncate">{listing.governorate}{listing.area?` — ${listing.area}`:''}</span></p>
      <div className="flex items-baseline flex-wrap gap-x-1.5">
        <span className="listing-card__price text-[#F96B11] font-extrabold tabular-nums">{agreedPrice?'حسب الاتفاق':formatPriceThousands(listing.price_iqd)}</span>
        {!agreedPrice&&<span className="listing-card__currency text-[#F96B11] font-bold">ألف دينار</span>}
        {listing.negotiable&&<span className="listing-card__negotiable text-slate-500">قابل للتفاوض</span>}
      </div>
      <time className="listing-card__date text-slate-500" dateTime={publishedAt}>نُشر: {formatArabicDate(publishedAt)}</time>
    </div>
    <button type="button" className="listing-card__favorite text-slate-400 hover:text-[#F96B11]" aria-label={isFavorite?'إزالة من المفضلة':'إضافة إلى المفضلة'} aria-pressed={isFavorite} onClick={event=>{event.stopPropagation();onToggleFavorite(listing.id);}}><Heart className={`w-5 h-5 ${isFavorite?'fill-[#F96B11] text-[#F96B11]':''}`}/></button>
  </article>;
});
