import React from 'react';
import {ListingCard} from './ListingCard';
import type {Listing,NearListingResult} from '../types';
export function SearchResults({items,nearResults,favorites,onToggleFavorite,onSelect}:{items:Listing[];nearResults:NearListingResult[];favorites:number[];onToggleFavorite:(id:number)=>void;onSelect:(listing:Listing)=>void}){
 const similar=!items.length&&nearResults.length>0;
 const rows=items.length?items:nearResults;
 if(!rows.length)return <p className="text-sm text-slate-500 py-1" data-search-empty>لا توجد نتائج مطابقة</p>;
 return <div className="space-y-2" data-search-results>
  {similar&&<h3 className="text-sm font-semibold text-slate-500">نتائج مشابهة</h3>}
  <div className="latest-listings">{rows.map((listing,index)=><ListingCard key={listing.id} listing={listing} eager={index<2} isFavorite={favorites.includes(listing.id)} onToggleFavorite={onToggleFavorite} onSelect={onSelect}/>)}</div>
 </div>;
}
