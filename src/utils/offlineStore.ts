import {searchLocalListings} from '../../shared/smartSearch';
import {latestTask} from './latestTask';
import {MAINTENANCE_SERVICES} from '../../shared/maintenance';
import {listingPriceIQD} from '../../shared/listingPrice';
import {readSnapshot,persistSnapshot,cachePublicImages,removeCachedImages} from './offlineDb';
import {mediaUrl,thumbnailUrl} from './paths';
import {
  Category,
  IRAQI_GOVERNORATES,
  Listing,
  SearchSuggestionResponse,
  SliderItem,
  SmartSearchChip,
  SmartSearchResponse,
} from '../types';

const PUBLIC_OFFLINE_CACHE_KEY = 'darajati_public_cache_v1';
const MAX_CACHED_LISTINGS = 150;
let memoryCache:PublicOfflineCache|null=null;
const snapshotWrites=latestTask<PublicOfflineCache>(async snapshot=>{await persistSnapshot(snapshot);localStorage.removeItem(PUBLIC_OFFLINE_CACHE_KEY);});
let imageWarmupTimer:ReturnType<typeof setTimeout>|undefined;
let imageWarmupResume:(()=>void)|undefined;
async function removeLegacyDemoImages(cache:PublicOfflineCache|null){
 if(!cache||!Array.isArray(cache.listings))return;
 const demoRows=cache.listings.filter(item=>item?.is_demo===true);if(!demoRows.length)return;
 const retainedUrls=[
  ...cache.listings.filter(item=>item&&item.is_demo!==true).flatMap(item=>Array.isArray(item.images)?item.images.map(image=>image.url):[]),
  ...(Array.isArray(cache.categories)?cache.categories.map(category=>category.image_url):[]),
  ...(Array.isArray(cache.sliders)?cache.sliders.filter(slider=>slider?.is_active!==false).map(slider=>slider.image_url):[]),
 ].filter((url):url is string=>typeof url==='string'&&!!url);
 const retainedPaths=new Set(retainedUrls.map(url=>{try{return new URL(url,location.origin).pathname;}catch{return '';}}).filter(Boolean));
 const demoUrls=[...new Set(demoRows.flatMap(item=>Array.isArray(item.images)?item.images.map(image=>image.url):[]).filter((url):url is string=>typeof url==='string'&&!!url))]
  .filter(url=>{try{return !retainedPaths.has(new URL(url,location.origin).pathname);}catch{return false;}});
 if(demoUrls.length)try{await removeCachedImages(demoUrls);}catch{}
}
export async function initializeOfflineStore(){
 const saved=await readSnapshot();
 try{const parsed=(saved||JSON.parse(localStorage.getItem(PUBLIC_OFFLINE_CACHE_KEY)||'null')) as PublicOfflineCache|null;await removeLegacyDemoImages(parsed);memoryCache=parsed;memoryCache=loadPublicOfflineCache();if(memoryCache)void snapshotWrites.push(memoryCache);}catch{memoryCache=null;}
}
export function lastOfflineUpdate(){return memoryCache?.savedAt||0;}
export async function flushOfflineWrites(){await snapshotWrites.flush();}
export function reconcilePublicIds(ids:number[],checkedIds:number[]){const current=loadPublicOfflineCache();if(!current)return;const allowed=new Set(ids),checked=new Set(checkedIds);const keep=(id:number)=>!checked.has(id)||allowed.has(id);const removed=current.listings.filter(i=>!keep(i.id));void removeCachedImages(removed.flatMap(i=>i.images.map(img=>mediaUrl(img.url))));writePublicOfflineCache({...current,listings:current.listings.filter(i=>keep(i.id)),detailIds:current.detailIds.filter(keep)});}


export interface PublicOfflineCache {
  publicSynonyms?: NonNullable<SmartSearchResponse['publicSynonyms']>;
  publicDictionaryVersion?:string;
  categories: Category[];
  sliders: SliderItem[];
  listings: Listing[];
  detailIds: number[];
  savedAt: number;
}

export interface OfflineListingsQuery {
  q?: string;
  governorate?: string;
  categoryId?: number | null;
  minPrice?: string;
  maxPrice?: string;
  sort?: 'newest' | 'price_asc' | 'price_desc';
  hideDemo?: boolean;
  ignoredChips?: string[];
  condition?: 'new' | 'used' | '';
  brand?: string;
}

function isPublicListingStatus(status: unknown): boolean {
  return status === 'approved' || status === 'sold';
}

function sanitizePublicListing(item: Listing): Listing | null {
  if (!item || !isPublicListingStatus(item.status) || item.is_demo === true) return null;
  return {
    service_details: item.service_details ? {service_type:String(item.service_details.service_type||''),workshop_address:String(item.service_details.workshop_address||''),working_hours:String(item.service_details.working_hours||'')} : null,
    id: Number(item.id),
    title: String(item.title || ''),
    brand: String(item.brand || ''),
    category_id: Number(item.category_id),
    category_name: String(item.category_name || ''),
    category_slug: String(item.category_slug || ''),
    is_parts_or_accessories: Boolean(item.is_parts_or_accessories),
    governorate: String(item.governorate || ''),
    area: String(item.area || ''),
    model_year: item.model_year ?? null,
    engine_cc: item.engine_cc ?? null,
    motor_watts: item.motor_watts ?? null,
    condition: item.condition === 'new' ? 'new' : 'used',
    price_iqd: listingPriceIQD(item) || 0,
    price_unit: 'iqd',
    negotiable: Boolean(item.negotiable),
    phone: String(item.phone || ''),
    description: String(item.description || ''),
    keywords: String(item.keywords || ''),
    images: Array.isArray(item.images) ? item.images.slice(0,5).map(i=>({url:String(i.url),isCover:Boolean(i.isCover)})) : [],
    video_url: item.video_url || null,
    status: item.status,
    is_demo: Boolean(item.is_demo),
    created_at: String(item.created_at || ''),
    updated_at: String(item.updated_at || ''),
    published_at: item.published_at ? String(item.published_at) : null,
  };
}

export function loadPublicOfflineCache(): PublicOfflineCache | null {
  try {
    const parsed = memoryCache;
    if (!parsed || typeof parsed !== 'object') return null;
    const storedListings = Array.isArray(parsed.listings) ? parsed.listings : [];
    const demoRows = storedListings.filter((item: Listing) => item?.is_demo === true);
    if (demoRows.length) {
    }
    const listings = Array.isArray(parsed.listings)
      ? parsed.listings
          .map(sanitizePublicListing)
          .filter((x: Listing | null): x is Listing => x !== null)
      : [];
    const demoCounts = new Map<number, number>();
    for (const item of demoRows) demoCounts.set(Number(item.category_id), (demoCounts.get(Number(item.category_id)) || 0) + 1);
    const categories = Array.isArray(parsed.categories) ? parsed.categories.map((category: Category) => {
      const hidden = demoCounts.get(Number(category.id)) || 0;
      return hidden ? { ...category, listings_count: Math.max(0, Number(category.listings_count) - hidden) } : category;
    }) : [];
    const sliders = Array.isArray(parsed.sliders)
      ? parsed.sliders.filter((s: SliderItem) => s && s.is_active !== false)
      : [];
    const detailIds = Array.isArray(parsed.detailIds)
      ? parsed.detailIds.map((id: any) => Number(id)).filter((id: number) => id > 0)
      : [];
    return {
      categories,
      sliders,
      listings,
      detailIds,
      savedAt: Number(parsed.savedAt) || 0,
      publicDictionaryVersion:typeof parsed.publicDictionaryVersion==='string'&&/^[a-f0-9]{64}$/.test(parsed.publicDictionaryVersion)?parsed.publicDictionaryVersion:undefined,
      publicSynonyms:Array.isArray(parsed.publicSynonyms)?parsed.publicSynonyms.filter(item=>item&&item.is_active===true&&typeof item.term==='string'&&typeof item.canonical_value==='string'&&['brand','category','keyword'].includes(item.target_type)).slice(0,500).map(item=>({term:item.term.slice(0,120),target_type:item.target_type,canonical_value:item.canonical_value.slice(0,240),category_id:Number.isSafeInteger(Number(item.category_id))?Number(item.category_id):null,is_active:true})):[],
    };
  } catch {
    return null;
  }
}

function writePublicOfflineCache(cache:PublicOfflineCache):void {
 const clean={...cache,categories:cache.categories.slice(0,200).map(c=>({id:c.id,slug:c.slug,name_ar:c.name_ar,image_url:c.image_url,is_parts_or_accessories:c.is_parts_or_accessories,sort_order:c.sort_order,listings_count:c.listings_count})),sliders:cache.sliders.slice(0,30).map(s=>({id:s.id,title:s.title,subtitle:s.subtitle,image_url:s.image_url,link_category_id:s.link_category_id,sort_order:s.sort_order,is_active:s.is_active})),listings:cache.listings.map(sanitizePublicListing).filter((i):i is Listing=>i!==null).sort((a,b)=>Date.parse((b.published_at||b.created_at).replace(' ','T')+(/Z$|[+-]\d\d:\d\d$/.test(b.published_at||b.created_at)?'':'Z'))-Date.parse((a.published_at||a.created_at).replace(' ','T')+(/Z$|[+-]\d\d:\d\d$/.test(a.published_at||a.created_at)?'':'Z'))).slice(0,MAX_CACHED_LISTINGS)};
 while(new TextEncoder().encode(JSON.stringify(clean)).byteLength>2*1024*1024 && clean.listings.length)clean.listings.pop();
 const retained=new Set(clean.listings.map(i=>i.id));clean.detailIds=clean.detailIds.filter(id=>retained.has(id));
 memoryCache=clean;
 void snapshotWrites.push(clean);
 window.dispatchEvent(new Event('darajati-cache-updated'));
 if(navigator.onLine){clearTimeout(imageWarmupTimer);if(imageWarmupResume){document.removeEventListener('visibilitychange',imageWarmupResume);imageWarmupResume=undefined;}const warm=()=>{
  // Offline preparation must not compete with the visible page or an editor.
  if(document.hidden){imageWarmupResume=()=>{imageWarmupResume=undefined;warm();};document.addEventListener('visibilitychange',imageWarmupResume,{once:true});return;}
  if(document.querySelector('form,[data-entry-active],.admin-workspace,.voice-search-button[aria-pressed="true"]')||[...document.querySelectorAll<HTMLImageElement>('img[fetchpriority="high"]')].some(image=>!image.complete)){
   imageWarmupTimer=setTimeout(warm,1000);return;
  }
  void cachePublicImages([...clean.listings.map(i=>thumbnailUrl((i.images.find(img=>img.isCover)||i.images[0])?.url||'',480)).filter(Boolean),...clean.sliders.map(s=>thumbnailUrl(s.image_url,960)),...clean.categories.map(c=>thumbnailUrl(c.image_url,480)),...clean.listings.flatMap(i=>i.images.map(img=>thumbnailUrl(img.url,960)))]);
 };imageWarmupTimer=setTimeout(warm,2500);}
}

export function hasSavedOfflineBrowseData(): boolean {
  const cache = loadPublicOfflineCache();
  return Boolean(cache && (cache.categories.length > 0 || cache.listings.length > 0));
}

export function savePublicSearchDictionary(synonyms:NonNullable<SmartSearchResponse['publicSynonyms']>,version?:string){
 const current=loadPublicOfflineCache()||{categories:[],sliders:[],listings:[],detailIds:[],savedAt:Date.now()};
 if(version&&current.publicDictionaryVersion===version)return;
 writePublicOfflineCache({...current,publicDictionaryVersion:version,publicSynonyms:synonyms.filter(s=>s.is_active&&['brand','category','keyword'].includes(s.target_type)).slice(0,500).map(s=>({term:String(s.term).slice(0,120),target_type:s.target_type,canonical_value:String(s.canonical_value).slice(0,240),category_id:s.category_id?Number(s.category_id):null,is_active:true}))});
}

export function savePublicCategoriesOffline(categories: Category[]): void {
  const existing = loadPublicOfflineCache() || {
    categories: [],
    sliders: [],
    listings: [],
    detailIds: [],
    savedAt: Date.now(),
  };
  writePublicOfflineCache({
    ...existing,
    categories: Array.isArray(categories) ? categories : [],
    savedAt: Date.now(),
  });
}

export function savePublicSlidersOffline(sliders: SliderItem[]): void {
  const existing = loadPublicOfflineCache() || {
    categories: [],
    sliders: [],
    listings: [],
    detailIds: [],
    savedAt: Date.now(),
  };
  writePublicOfflineCache({
    ...existing,
    sliders: Array.isArray(sliders)
      ? sliders.filter((s) => s && s.is_active !== false)
      : [],
    savedAt: Date.now(),
  });
}

export function savePublicListingsOffline(items: Listing[], replaceUnfiltered = false): void {
  const existing = loadPublicOfflineCache() || {
    categories: [],
    sliders: [],
    listings: [],
    detailIds: [],
    savedAt: Date.now(),
  };

  const cleanIncoming = items
    .map(sanitizePublicListing)
    .filter((x): x is Listing => x !== null);

  let merged: Listing[];
  if (replaceUnfiltered) {
    // This endpoint returns the complete unfiltered public set (no pagination).
    // Absence is authoritative: never keep a formerly public rejected/deleted row.
    merged = cleanIncoming;
  } else {
    const map = new Map<number, Listing>();
    for (const item of cleanIncoming) map.set(item.id, item);
    for (const prev of existing.listings) {
      if (!map.has(prev.id)) map.set(prev.id, prev);
    }
    merged = Array.from(map.values());
  }

  const detailSet = new Set(existing.detailIds);
  for (const item of cleanIncoming) {
    detailSet.add(item.id);
  }

  writePublicOfflineCache({
    ...existing,
    listings: merged,
    detailIds: Array.from(detailSet).slice(0, MAX_CACHED_LISTINGS * 2),
    savedAt: Date.now(),
  });
}

export function savePublicListingDetailOffline(listing: Listing): void {
  // Strictly ignore pending or rejected listings — never cache them offline
  const clean = sanitizePublicListing(listing);
  if (!clean) return;
  savePublicListingsOffline([clean], false);
}

export function removeListingFromOfflineCache(id: number): void {
  const existing = loadPublicOfflineCache();
  if (!existing) return;
  writePublicOfflineCache({
    ...existing,
    listings: existing.listings.filter((l) => l.id !== id),
    detailIds: existing.detailIds.filter((x) => x !== id),
  });
}

export function getCachedListingByIdOffline(id: number): Listing | null {
  const cache = loadPublicOfflineCache();
  if (!cache) return null;
  const found = cache.listings.find((l) => l.id === id);
  if (!found || !isPublicListingStatus(found.status)) return null;
  return found;
}

/**
 * Purges any legacy or accidental admin/pending/rejected data from localStorage,
 * sessionStorage, and Cache API storage.
 */
export async function purgeAdminAndSensitiveOfflineCaches(): Promise<void> {
  try {
    const lsKeys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k) lsKeys.push(k);
    }
    for (const key of lsKeys) {
      if (/admin|csrf|pending|rejected/i.test(key)) {
        localStorage.removeItem(key);
      }
    }
  } catch {
    // ignore
  }

  try {
    const ssKeys: string[] = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (k) ssKeys.push(k);
    }
    for (const key of ssKeys) {
      if (/admin|csrf|pending|rejected/i.test(key)) {
        sessionStorage.removeItem(key);
      }
    }
  } catch {
    // ignore
  }

  // Re-sanitize public cache so pending/rejected items can never persist
  try {
    const current = loadPublicOfflineCache();
    if (current) {
      writePublicOfflineCache(current);
    }
  } catch {
    // ignore
  }

  // Remove any admin entries or admin caches in Service Worker CacheStorage
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cacheNames = await window.caches.keys();
      await Promise.all(
        cacheNames.map(async (name) => {
          if (/admin/i.test(name)) {
            await window.caches.delete(name);
            return;
          }
          const cache = await window.caches.open(name);
          const requests = await cache.keys();
          await Promise.all(
            requests.map(async (req) => {
              const url = req.url;
              if (
                /\/(admin|api\/admin|api\/health)(\/|$|\?)/i.test(url) ||
                /Admin(?:Dashboard|ListingEditor)/i.test(url)
              ) {
                await cache.delete(req);
              }
            })
          );
        })
      );
    } catch {
      // ignore Cache API errors
    }
  }
}

// ================= OFFLINE SMART SEARCH & FILTERING =================

export function runOfflineSmartSearch(query: OfflineListingsQuery): SmartSearchResponse {
  const cache=loadPublicOfflineCache();
  return searchLocalListings({...query,brandFilter:query.brand,conditionFilter:query.condition||null},cache?.listings||[],cache?.categories||[],cache?.publicSynonyms||[]) as SmartSearchResponse;
}
export function getOfflineSuggestions(q:string):SearchSuggestionResponse {
  const cache=loadPublicOfflineCache();const result=runOfflineSmartSearch({q});
  return {categories:(cache?.categories||[]).filter(category=>result.parsedIntent?.categoryIds.includes(category.id)).slice(0,4),brands:[...new Set(result.items.map(row=>row.brand).filter(Boolean))].slice(0,4),listings:result.items.slice(0,6).map(row=>({id:row.id,title:row.title,brand:row.brand,category_name:row.category_name,governorate:row.governorate,price_iqd:row.price_iqd,engine_cc:row.engine_cc,image_url:(row.images.find(image=>image.isCover)||row.images[0])?.url||null})),clarifications:result.clarifications};
}
