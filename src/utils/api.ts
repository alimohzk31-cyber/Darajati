import type {ServiceDetails} from '../../shared/maintenance';
import {isReservedSearchText} from '../../shared/privateSearchEntry';
import {API_BASE_URL, apiUrl} from './paths';
import {fetchJsonResponse} from './jsonTransport';
import {reconcilePublicIds} from './offlineStore';
import {
  AdminAuditLog,
  AdminNotification,
  AdminOverview,
  Category,
  Listing,
  ListingImage,
  ReportItem,
  SavedOwnership,
  SearchSuggestionResponse,
  SearchSynonym,
  SliderItem,
  SmartSearchResponse,
} from '../types';
import {
  getCachedListingByIdOffline,
  getOfflineSuggestions,
  hasSavedOfflineBrowseData,
  loadPublicOfflineCache,
  purgeAdminAndSensitiveOfflineCaches,
  removeListingFromOfflineCache,
  runOfflineSmartSearch,
  savePublicCategoriesOffline,
  savePublicListingDetailOffline,
  savePublicListingsOffline,
  savePublicSearchDictionary,
  savePublicSlidersOffline,
} from './offlineStore';

const PREFS_GOV_KEY = 'darajati_gov_pref';
const PREFS_HIDE_DEMO_KEY = 'darajati_hide_demo';
const FAVORITES_KEY = 'darajati_favorites';
const DRAFT_KEY = 'darajati_add_draft';
const MY_POSTS_KEY = 'darajati_my_posts';
const VISIT_SESSION_KEY = 'darajati_visit_session';

// CSRF token stored strictly in memory (never in localStorage or sessionStorage!)
let adminCsrfToken = '';
let verifiedAdminIdentity:{username:string;role:string;at:number}|null=null;
// A recent successful server response can paint the shell; every data/mutation
// request still requires the HttpOnly session on the server. Never persisted.
export function getVerifiedAdminIdentity(){return verifiedAdminIdentity&&Date.now()-verifiedAdminIdentity.at<5000?verifiedAdminIdentity:null;}

export function clearAdminCsrfToken(): void {
  adminCsrfToken = '';
  verifiedAdminIdentity=null;
}

// ================= REAL SERVER CONNECTIVITY TRACKING =================

let lastKnownServerOnline: boolean =
  typeof navigator !== 'undefined' ? navigator.onLine : true;
let successfulResponseVersion = 0;
let reachabilityCheck: Promise<boolean> | undefined;
let reachabilityController:AbortController|undefined;
let reachabilityGeneration=0;
const HEALTH_TIMEOUT_MS = 15000;
let connectivityReason: 'offline'|'server'|'slow' = 'slow';
export function getConnectivityMessage(): string {
 if(typeof navigator!=='undefined'&&!navigator.onLine)return 'اتصال الإنترنت منقطع — تعرض بيانات محفوظة';
 return connectivityReason==='server'?'خادم التطبيق غير متاح — تعرض بيانات محفوظة':'الاتصال بطيء أو تعذر التحقق منه — تعرض بيانات محفوظة';
}
const connectivityListeners = new Set<(online: boolean) => void>();

const isStaticWithoutBackend = import.meta.env.MODE === 'single' && !API_BASE_URL;
const isFileProtocol = typeof window !== 'undefined' && window.location.protocol === 'file:';


export function getLastKnownServerOnline(): boolean {
  if (isFileProtocol) {
    throw new ApiError('فتح الملف مباشرة عبر file:// لا يسمح للتطبيق بتحميل البيانات. شغّل الخادم باستخدام npm run dev ثم افتح العنوان المحلي، أو استضف الواجهة عبر HTTP مع إعداد خادم API.', 0, undefined, false);
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return false;
  }
  return lastKnownServerOnline;
}

export function setServerConnectivityState(online: boolean, reason: 'offline'|'server'|'slow' = 'slow'): void {
  connectivityReason=reason;
  const effective =
    typeof navigator !== 'undefined' && !navigator.onLine ? false : online;
  if (effective) successfulResponseVersion++;
  if (lastKnownServerOnline !== effective) {
    lastKnownServerOnline = effective;
    connectivityListeners.forEach((cb) => {
      try {
        cb(effective);
      } catch {
        // ignore listener errors
      }
    });
  }
}

export function subscribeServerConnectivity(
  listener: (online: boolean) => void
): () => void {
  connectivityListeners.add(listener);
  return () => {
    connectivityListeners.delete(listener);
  };
}

/**
 * Verifies real reachability to the origin server rather than trusting navigator.onLine alone.
 */
export async function checkServerReachable(forceFresh=false): Promise<boolean> {
  if (isStaticWithoutBackend) return false;
  if (isFileProtocol) {
    setServerConnectivityState(true);
    return true;
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    setServerConnectivityState(false);
    return false;
  }

  // Startup, focus, visibility and writes often check at the same time. Share
  // one live probe instead of racing several independent timeout results.
  if(forceFresh){reachabilityController?.abort();reachabilityCheck=undefined;}
  if (reachabilityCheck) return reachabilityCheck;
  const generation=++reachabilityGeneration;
  const versionAtStart = successfulResponseVersion;
  reachabilityCheck = (async () => {
    const controller = new AbortController();
    reachabilityController=controller;
    const timeout = window.setTimeout(() => controller.abort(), HEALTH_TIMEOUT_MS);
    try {
      const res = await fetch(apiUrl(`/api/health?_t=${Date.now()}`), {
        method: 'GET', cache: 'no-store', credentials: 'include', signal: controller.signal,
      });
      const data = res.ok ? await res.json().catch(() => null) : null;
      const reachable = Boolean(res.ok && res.headers.get('X-Darajati-Live') === '1' && data?.ok === true);
      if(generation!==reachabilityGeneration)return false;
      if (reachable) setServerConnectivityState(true);
      else if (successfulResponseVersion === versionAtStart) setServerConnectivityState(false,res.status>=500?'server':'slow');
      return reachable;
    } catch {
      // A slow/failed old probe cannot invalidate a newer successful API call.
      if (generation===reachabilityGeneration&&successfulResponseVersion === versionAtStart) setServerConnectivityState(false);
      return false;
    } finally {
      window.clearTimeout(timeout);
      if(generation===reachabilityGeneration){reachabilityCheck = undefined;reachabilityController=undefined;}
    }
  })();
  return reachabilityCheck;
}

export interface AddListingDraft {
  price_unit?: 'thousands';
  service_details?: ServiceDetails;
  governorate: string;
  title: string;
  brand: string;
  category_id: string;
  model_year: string;
  engine_cc: string;
  motor_watts: string;
  condition: 'new' | 'used';
  price_iqd: string;
  negotiable: boolean;
  phone: string;
  area: string;
  description: string;
  keywords: string;
  images: ListingImage[];
  video_url: string | null;
}

export class ApiError extends Error {
  status: number;
  fieldErrors?: Record<string, string>;
  isOffline?: boolean;

  constructor(
    message: string,
    status = 0,
    fieldErrors?: Record<string, string>,
    isOffline = false
  ) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
    this.isOffline = isOffline;
  }
}

const pendingReads = new Map<string,Promise<unknown>>();
function requestJson<T>(url: string, options: RequestInit = {}): Promise<T> {
  if(String(options.method||'GET').toUpperCase()!=='GET'||options.signal)return performRequestJson<T>(url,options);
  const key=url+JSON.stringify(options.headers||{});
  const pending=pendingReads.get(key);if(pending)return pending as Promise<T>;
  const task=performRequestJson<T>(url,options).finally(()=>pendingReads.delete(key));
  pendingReads.set(key,task);return task;
}
async function performRequestJson<T>(url: string, options: RequestInit = {}): Promise<T> {
  if (isStaticWithoutBackend && (typeof navigator === 'undefined' || navigator.onLine)) {
    throw new ApiError('هذه النسخة مستضافة على GitHub Pages. عرض البيانات الأصلية يتطلب ربط خادم Darajati الخلفي عبر VITE_API_BASE_URL.');
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    setServerConnectivityState(false);
      throw new ApiError(
        isFileProtocol ? 'افتح التطبيق عبر خادم HTTP ليتمكن من تحميل البيانات. شغّل npm run dev أو استضف الواجهة مع خادم API.' : 'هذا المحتوى يحتاج اتصالًا بالإنترنت',
      0,
      undefined,
      true
    );
  }

  const method = String(options.method || 'GET').toUpperCase();
  if(method!=='GET' && !url.startsWith('/api/admin/') && !adminCsrfToken && !(await checkServerReachable()))throw new ApiError('هذه العملية تحتاج اتصالاً بالخادم. لم يتم إرسالها أو جدولتها.',0,undefined,true);
  const headers = new Headers(options.headers || {});
  headers.set('X-Requested-With', 'Darajati-Client');
  if (adminCsrfToken && ['POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) {
    headers.set('X-CSRF-Token', adminCsrfToken);
  }

  let res: Response;
  let data:any;
  const versionAtStart = successfulResponseVersion;
  try {
    ({response:res,data}=await fetchJsonResponse(apiUrl(url), {
      ...options,
      headers,
      credentials: 'include',
    },method === 'GET' ? 30000 : 120000));
  } catch (error) {
    if(options.signal?.aborted)throw error;
    // A failed individual request is not proof the entire server is down.
    // Confirm reachability; never replay a POST/PATCH/DELETE automatically.
    if (successfulResponseVersion === versionAtStart) void checkServerReachable();
    throw new ApiError(
      isFileProtocol ? 'افتح التطبيق عبر خادم HTTP. تشغيل index.html مباشرة لا يتيح تحميل البيانات.' : (typeof navigator !== 'undefined' && !navigator.onLine ? 'انقطع اتصال الإنترنت. ستظهر البيانات المحفوظة عند توفرها.' : `تعذر الوصول إلى خادم التطبيق (${API_BASE_URL || 'المسار الحالي'}). تحقق من تشغيل الخادم الخلفي وإعداد VITE_API_BASE_URL.`),
      0,
      undefined,
      true
    );
  }

  // Detect proxy / gateway offline responses
  if (res.status >= 500) {
    if (successfulResponseVersion === versionAtStart) void checkServerReachable();
    throw new ApiError(
      'الخادم الخلفي غير متاح حالياً؛ اتصال الإنترنت موجود لكن تعذر الوصول إلى الخدمة.',
      res.status,
      undefined,
      true
    );
  }

  if (data === null || typeof data !== 'object') {
    if (successfulResponseVersion === versionAtStart) void checkServerReachable();
    throw new ApiError('تعذر قراءة استجابة خادم التطبيق. حاول مجدداً عند عودة الخدمة.', 502, undefined, true);
  }
  setServerConnectivityState(true);

  if (!res.ok) {
    if (res.status === 401 && url.startsWith('/api/admin')) {
      adminCsrfToken = '';
      verifiedAdminIdentity=null;
    }
    throw new ApiError(
      data?.error || `تعذّر المتابعة (${res.status}).`,
      res.status,
      data?.fieldErrors
    );
  }

  return data as T;
}

// Client-side image compression using Canvas (max 1600px, WebP/JPEG 0.82)
export async function compressImageFile(file: File): Promise<File> {
  if (!file.type.startsWith('image/')) return file;
  if (typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined') {
    const compressed = await new Promise<File | null>(resolve => {
      let worker:Worker;
      try{worker=new Worker(new URL('./imageCompression.worker.ts', import.meta.url), {type: 'module'});}catch{resolve(null);return;}
      const finish = (result: File | null) => { clearTimeout(timer); worker.terminate(); resolve(result); };
      const timer = setTimeout(() => finish(null), 30000);
      worker.onerror = () => finish(null);
      worker.onmessage = ({data}) => finish(data.error ? null : new File([data.blob], file.name.replace(/\.[^.]+$/, '') + (data.blob.type === 'image/webp' ? '.webp' : file.name.slice(file.name.lastIndexOf('.'))), {type: data.blob.type}));
      worker.postMessage(file);
    });
    if (compressed) return compressed;
  }
  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxDim = 1280;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const targetType = file.type === 'image/png' ? 'image/jpeg' : file.type;
      canvas.toBlob(
        (blob) => {
          if (!blob || blob.size >= file.size) {
            resolve(file);
            return;
          }
          const ext = targetType === 'image/webp' ? '.webp' : '.jpg';
          const baseName = file.name.replace(/\.[^.]+$/, '');
          resolve(new File([blob], `${baseName}${ext}`, { type: targetType }));
        },
        targetType,
        0.82
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

export async function uploadImagesApi(files: File[], options: {adminMode?: boolean; onProgress?: (percent: number) => void} = {}): Promise<string[]> {
  if (files.length > 3) {
    throw new ApiError('يمكن إضافة 3 صور كحد أقصى.', 400);
  }
  if (!options.adminMode && !(await checkServerReachable())) {
    throw new ApiError('إضافة دراجة تحتاج اتصالًا بالإنترنت', 0, undefined, true);
  }
  // Process one full-resolution bitmap at a time to bound mobile memory.
  const compressed: File[] = [];
  for (const file of files) compressed.push(await compressImageFile(file));
  const formData = new FormData();
  for (const f of compressed) {
    formData.append('images', f);
  }
  const data = await new Promise<{urls: string[]} >((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', apiUrl(options.adminMode ? '/api/admin/upload/images' : '/api/upload/images'));
    xhr.withCredentials = true;
    xhr.timeout = 120000;
    xhr.setRequestHeader('X-Requested-With', 'Darajati-Client');
    if (adminCsrfToken) xhr.setRequestHeader('X-CSRF-Token', adminCsrfToken);
    xhr.upload.onprogress = event => {
      if (event.lengthComputable) options.onProgress?.(Math.floor(event.loaded / event.total * 100));
    };
    xhr.onerror = xhr.ontimeout = () => reject(new ApiError('تعذر رفع الصور. احتفظنا ببيانات الإعلان؛ أعد المحاولة عند عودة الاتصال.', 0, undefined, true));
    xhr.onload = () => {
      let body: any;
      try { body = JSON.parse(xhr.responseText); } catch { reject(new ApiError('استجابة رفع الصور غير صالحة.', 502)); return; }
      if (xhr.status < 200 || xhr.status >= 300 || !Array.isArray(body.urls)) {
        reject(new ApiError(body.error || 'تعذر حفظ الصور.', xhr.status)); return;
      }
      setServerConnectivityState(true);
      resolve(body);
    };
    xhr.send(formData);
  });
  return data.urls;
}

export async function uploadVideoApi(file: File, options: {adminMode?: boolean} = {}): Promise<string> {
  if (!options.adminMode && !(await checkServerReachable())) {
    throw new ApiError('إضافة دراجة تحتاج اتصالًا بالإنترنت', 0, undefined, true);
  }
  const formData = new FormData();
  formData.append('video', file);
  const data = await requestJson<{ url: string }>(options.adminMode ? '/api/admin/upload/video' : '/api/upload/video', {
    method: 'POST',
    body: formData,
  });
  return data.url;
}

// Public API (caches strictly approved/sold public content for offline browsing)
export async function fetchCategories(): Promise<Category[]> {
  try {
    const data = await requestJson<Category[]>('/api/categories');
    savePublicCategoriesOffline(data);
    return data;
  } catch (err) {
    if (err instanceof ApiError && err.isOffline) {
      const cached = loadPublicOfflineCache();
      if (cached && cached.categories.length > 0) {
        return cached.categories;
      }
      throw new ApiError(
        navigator.onLine ? 'تعذر الوصول إلى خادم الأقسام، ولا توجد نسخة محفوظة على هذا الجهاز.' : 'يحتاج التطبيق اتصالًا بالإنترنت في المرة الأولى لحفظ الأقسام والتصفح.',
        0,
        undefined,
        true
      );
    }
    throw err;
  }
}

export async function fetchSliders(): Promise<SliderItem[]> {
  try {
    const data = await requestJson<SliderItem[]>('/api/sliders');
    savePublicSlidersOffline(data);
    return data;
  } catch (err) {
    if (err instanceof ApiError && err.isOffline) {
      const cached = loadPublicOfflineCache();
      if (cached) {
        return cached.sliders;
      }
      return [];
    }
    throw err;
  }
}

export interface ListingsQuery {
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

let searchCacheVersion=0;
export async function fetchSmartSearch(
  query: ListingsQuery,
  signal?: AbortSignal
): Promise<SmartSearchResponse> {
  if(isReservedSearchText(query.q||''))return runOfflineSmartSearch(query);
  const cacheVersion=++searchCacheVersion;
  const params = new URLSearchParams();
  const dictionaryVersion=loadPublicOfflineCache()?.publicDictionaryVersion;
  if(dictionaryVersion)params.set('dictionaryVersion',dictionaryVersion);
  if (query.q?.trim()) params.set('q', query.q.trim());
  if (query.governorate && query.governorate !== 'جميع المحافظات') {
    params.set('governorate', query.governorate);
  }
  if (query.categoryId) params.set('categoryId', String(query.categoryId));
  if (query.minPrice) params.set('minPrice', query.minPrice);
  if (query.maxPrice) params.set('maxPrice', query.maxPrice);
  if (query.sort) params.set('sort', query.sort);
  if (query.hideDemo) params.set('hideDemo', '1');
  if (query.condition) params.set('condition', query.condition);
  if (query.brand) params.set('brand', query.brand);
  if (query.ignoredChips && query.ignoredChips.length > 0) {
    params.set('ignoredChips', query.ignoredChips.join(','));
  }

  const qs = params.toString();
  const isUnfilteredHome =
    !query.q?.trim() &&
    (!query.governorate || query.governorate === 'جميع المحافظات') &&
    !query.categoryId &&
    !query.minPrice &&
    !query.maxPrice &&
    !query.condition &&
    !query.brand &&
    (!query.sort || query.sort === 'newest');

  try {
    const res = await requestJson<SmartSearchResponse>(
    `/api/search${qs ? `?${qs}` : ''}`, {signal}
    );
    signal?.throwIfAborted();
    if(cacheVersion!==searchCacheVersion)return res;
    if(res.publicSynonyms)savePublicSearchDictionary(res.publicSynonyms,res.publicDictionaryVersion);
    savePublicListingsOffline(res.items, isUnfilteredHome);
    const cached=loadPublicOfflineCache();
    if(!isUnfilteredHome&&cached?.listings.length){const checkedIds=cached.listings.map(i=>i.id);void requestJson<{ids:number[]}>(`/api/offline/status?ids=${checkedIds.join(',')}`).then(status=>{if(cacheVersion===searchCacheVersion&&!signal?.aborted)reconcilePublicIds(status.ids,checkedIds);}).catch(()=>{/* Retain snapshots during a transient outage. */});}
    return res;
  } catch (err) {
    if(signal?.aborted)throw err;
    if (err instanceof ApiError && err.isOffline) {
      if (hasSavedOfflineBrowseData()) {
        return runOfflineSmartSearch(query);
      }
      throw new ApiError(
        navigator.onLine ? 'تعذر الوصول إلى خادم الإعلانات، ولا توجد نسخة محفوظة على هذا الجهاز.' : 'يحتاج التطبيق اتصالًا بالإنترنت في المرة الأولى لحفظ الواجهة ومحتوى التصفح.',
        0,
        undefined,
        true
      );
    }
    throw err;
  }
}

export async function fetchSearchSuggestions(
  q: string,
  signal?: AbortSignal
): Promise<SearchSuggestionResponse> {
  if(isReservedSearchText(q))return {categories:[],brands:[],listings:[],clarifications:[]};
  try {
    return await requestJson<SearchSuggestionResponse>(
      apiUrl(`/api/search/suggestions?q=${encodeURIComponent(q)}`), {signal}
    );
  } catch (err) {
    if(signal?.aborted)throw err;
    if (err instanceof ApiError && err.isOffline) {
      return getOfflineSuggestions(q);
    }
    throw err;
  }
}

export function fetchListings(query: ListingsQuery): Promise<Listing[]> {
  const params = new URLSearchParams();
  if (query.q?.trim()) params.set('q', query.q.trim());
  if (query.governorate && query.governorate !== 'جميع المحافظات') {
    params.set('governorate', query.governorate);
  }
  if (query.categoryId) params.set('categoryId', String(query.categoryId));
  if (query.minPrice) params.set('minPrice', query.minPrice);
  if (query.maxPrice) params.set('maxPrice', query.maxPrice);
  if (query.sort) params.set('sort', query.sort);
  if (query.hideDemo) params.set('hideDemo', '1');

  const qs = params.toString();
  return requestJson<Listing[]>(`/api/listings${qs ? `?${qs}` : ''}`);
}

export async function fetchListingById(
  id: number,
  ownerToken?: string
): Promise<{ listing: Listing; isOwner: boolean; fromOfflineCache?: boolean }> {
  const headers: Record<string, string> = {};
  if (ownerToken) headers['X-Owner-Token'] = ownerToken;
  try {
    const res = await requestJson<{ listing: Listing; isOwner: boolean }>(
      `/api/listings/${id}`,
      { headers }
    );
    // Only cache publicly approved/sold listings for offline browsing
    if (res.listing.status === 'approved' || res.listing.status === 'sold') {
      savePublicListingDetailOffline(res.listing);
    }
    return { ...res, fromOfflineCache: false };
  } catch (err) {
    if (err instanceof ApiError && err.isOffline) {
      const cached = getCachedListingByIdOffline(id);
      if (cached) {
        return { listing: cached, isOwner: false, fromOfflineCache: true };
      }
      throw new ApiError('هذا المحتوى يحتاج اتصالًا بالإنترنت', 0, undefined, true);
    }
    throw err;
  }
}

export async function createListingApi(payload: {
  service_details?: ServiceDetails;
  title: string;
  brand?: string;
  category_id: number;
  governorate: string;
  area: string;
  model_year: number | null;
  engine_cc?: number | null;
  motor_watts?: number | null;
  condition: 'new' | 'used';
  price_iqd: number;
  negotiable: boolean;
  phone: string;
  description: string;
  keywords?: string;
  images: ListingImage[];
  video_url: string | null;
}): Promise<{ listing: Listing; ownerToken: string; ownerCode: string }> {
  return requestJson('/api/listings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function verifyListingOwnerCode(
  id: number,
  ownerCode: string
): Promise<{ ownerToken: string }> {
  return requestJson(`/api/listings/${id}/verify-owner`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ownerCode }),
  });
}

export function updateListingStatus(
  id: number,
  status: 'sold' | 'approved' | 'pending' | 'rejected',
  auth: { ownerToken?: string; adminMode?: boolean } = {}
): Promise<{ listing: Listing }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (auth.ownerToken) headers['X-Owner-Token'] = auth.ownerToken;
  return requestJson(auth.adminMode?`/api/admin/listings/${id}/status`:`/api/listings/${id}/status`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ status }),
  }).then((res: any) => {
    if (status === 'pending' || status === 'rejected') {
      removeListingFromOfflineCache(id);
    } else if (res?.listing) {
      savePublicListingDetailOffline(res.listing);
    }
    return res;
  });
}

export function updateListingFields(
  id: number,
  payload: Record<string, any>,
  auth: { ownerToken?: string; adminMode?: boolean } = {}
): Promise<{ listing: Listing }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (auth.ownerToken) headers['X-Owner-Token'] = auth.ownerToken;
  return requestJson(auth.adminMode ? `/api/admin/listings/${id}` : `/api/listings/${id}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(payload),
  });
}

export function deleteListingApi(
  id: number,
  auth: { ownerToken?: string; adminMode?: boolean } = {}
): Promise<{ ok: boolean }> {
  const headers: Record<string, string> = {};
  if (auth.ownerToken) headers['X-Owner-Token'] = auth.ownerToken;
  return requestJson(auth.adminMode ? `/api/admin/listings/${id}` : `/api/listings/${id}`, { method: 'DELETE', headers }).then(
    (res: any) => {
      removeListingFromOfflineCache(id);
      return res;
    }
  );
}

export function submitReportApi(
  listing_id: number,
  reason: string,
  details: string
): Promise<{ ok: boolean }> {
  return requestJson('/api/reports', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ listing_id, reason, details }),
  });
}

// Admin API (strictly online + HttpOnly cookie session + in-memory CSRF token)
export async function fetchAdminAuthStatus(): Promise<{
  authenticated: boolean;
  username: string | null;
  role?: string;
  csrfToken: string | null;
}> {
  try {
    let res = await requestJson<{
      retryable?: boolean;
      authenticated: boolean;
      username: string | null;
      role?: string;
      csrfToken: string | null;
    }>('/api/admin/auth-status');
    for(let retry=0;res.retryable&&retry<2;retry++){await new Promise(resolve=>setTimeout(resolve,250*(retry+1)));res=await requestJson<typeof res>('/api/admin/auth-status');}
    adminCsrfToken = res.authenticated && res.role==='admin' && res.csrfToken ? res.csrfToken : '';
    verifiedAdminIdentity=res.authenticated&&res.role==='admin'&&res.username?{username:res.username,role:res.role,at:Date.now()}:null;
    return res;
  } catch {
    verifiedAdminIdentity=null;
    adminCsrfToken = '';
    return { authenticated: false, username: null, csrfToken: null };
  }
}

async function verifyAdminCredentialApi(path:string,pin:string): Promise<{
  authenticated: boolean;
  username: string;
  role: string;
}> {
  const res = await requestJson<{
    authenticated: boolean;
    username: string;
    role: string;
    csrfToken: string;
  }>(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin }),
  });
  adminCsrfToken = res.csrfToken || '';
  verifiedAdminIdentity=res.authenticated&&res.role==='admin'?{username:res.username,role:res.role,at:Date.now()}:null;
  return {
    authenticated: res.authenticated,
    username: res.username,
    role: res.role,
  };
}
export function verifyAdminPinApi(pin:string) {
  return verifyAdminCredentialApi('/api/admin/verify-pin',pin);
}
export function verifyAdminSearchPinApi(pin:string) {
  return verifyAdminCredentialApi('/api/admin/search-entry',pin);
}

export async function fetchAdminListingById(
  id: number
): Promise<{ listing: Listing; isOwner: boolean }> {
  return requestJson<{ listing: Listing; isOwner: boolean }>(`/api/admin/listings/${id}`);
}

export async function logoutAdminApi(): Promise<{ ok: boolean }> {
  try {
    return await requestJson('/api/admin/logout', {
      method: 'POST',
    });
  } finally {
    clearAdminCsrfToken();
    purgeAdminAndSensitiveOfflineCaches();
  }
}

export function fetchAdminListings(status = 'all'): Promise<Listing[]> {
  return requestJson(`/api/admin/listings?status=${encodeURIComponent(status)}`);
}

export function deleteAllDemoListingsApi(): Promise<{ deleted: number }> {
  return requestJson('/api/admin/demo-listings', {
    method: 'DELETE',
  });
}

export function createCategoryApi(payload: {
  name_ar: string;
  image_url: string;
  is_parts_or_accessories: boolean;
  sort_order: number;
}): Promise<Category> {
  return requestJson('/api/admin/categories', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function updateCategoryApi(
  id: number,
  payload: Partial<{
    name_ar: string;
    image_url: string;
    is_parts_or_accessories: boolean;
    sort_order: number;
  }>
): Promise<Category> {
  return requestJson(`/api/admin/categories/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function deleteCategoryApi(id: number): Promise<{ ok: boolean }> {
  return requestJson(`/api/admin/categories/${id}`, {
    method: 'DELETE',
  });
}

export function fetchAdminSliders(): Promise<SliderItem[]> {
  return requestJson('/api/admin/sliders');
}

export function createSliderApi(payload: {
  title: string;
  subtitle: string;
  image_url: string;
  link_category_id: number | null;
  sort_order: number;
  is_active: boolean;
}): Promise<SliderItem> {
  return requestJson('/api/admin/sliders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function updateSliderApi(
  id: number,
  payload: Partial<SliderItem>
): Promise<SliderItem> {
  return requestJson(`/api/admin/sliders/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function deleteSliderApi(id: number): Promise<{ ok: boolean }> {
  return requestJson(`/api/admin/sliders/${id}`, {
    method: 'DELETE',
  });
}

export function fetchAdminReports(): Promise<ReportItem[]> {
  return requestJson('/api/admin/reports');
}

export function updateReportStatusApi(
  id: number,
  status: 'open' | 'reviewed' | 'dismissed'
): Promise<{ ok: boolean }> {
  return requestJson(`/api/admin/reports/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  });
}

export function fetchAdminOverview(
  days: 7 | 30 = 7,
  isBackgroundPoll = false
): Promise<AdminOverview> {
  const headers: Record<string, string> = {};
  if (isBackgroundPoll) {
    headers['X-Background-Poll'] = '1';
  }
  return requestJson(`/api/admin/overview?days=${days}`, { headers });
}

export function searchAdminApi(
  q: string,signal?:AbortSignal
): Promise<{ listings: Listing[]; categories: Category[] }> {
  return requestJson(`/api/admin/search?q=${encodeURIComponent(q)}`,{signal});
}

export function fetchAdminNotifications(): Promise<AdminNotification[]> {
  return requestJson('/api/admin/notifications');
}

export function markNotificationReadApi(id: number): Promise<{ ok: boolean }> {
  return requestJson(`/api/admin/notifications/${id}/read`, {
    method: 'PATCH',
  });
}

export function markAllNotificationsReadApi(): Promise<{ ok: boolean }> {
  return requestJson('/api/admin/notifications/read-all', {
    method: 'POST',
  });
}

export function fetchAdminAuditLogs(): Promise<AdminAuditLog[]> {
  return requestJson('/api/admin/audit-logs');
}

export function fetchAdminSettings(): Promise<Record<string, string>> {
  return requestJson('/api/admin/settings');
}

export function updateAdminSettings(
  payload: Record<string, string>
): Promise<{ ok: boolean }> {
  return requestJson('/api/admin/settings', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export async function updateAdminPinApi(
  currentPin: string,
  newPin: string
): Promise<{ ok: boolean }> {
  const res = await requestJson<{ ok: boolean; csrfToken?: string }>(
    '/api/admin/settings/pin',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPin, newPin }),
    }
  );
  if (res.csrfToken) {
    adminCsrfToken = res.csrfToken;
  }
  return { ok: res.ok };
}

export function fetchAdminSynonyms(): Promise<{
  synonyms: SearchSynonym[];
  knownBrands: string[];
}> {
  return requestJson('/api/admin/synonyms');
}

export function createAdminSynonym(payload: {
  term: string;
  target_type: 'brand' | 'category' | 'keyword' | 'ambiguous';
  canonical_value: string;
  category_id?: number | null;
  disambiguation_options?: Array<{
    label: string;
    categorySlug?: string;
    brand?: string;
    query?: string;
  }>;
  is_active?: boolean;
  notes?: string;
}): Promise<SearchSynonym> {
  return requestJson('/api/admin/synonyms', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function updateAdminSynonym(
  id: number,
  payload: Partial<{
    term: string;
    target_type: 'brand' | 'category' | 'keyword' | 'ambiguous';
    canonical_value: string;
    category_id: number | null;
    disambiguation_options: Array<{
      label: string;
      categorySlug?: string;
      brand?: string;
      query?: string;
    }>;
    is_active: boolean;
    notes: string;
  }>
): Promise<SearchSynonym> {
  return requestJson(`/api/admin/synonyms/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function deleteAdminSynonym(id: number): Promise<{ ok: boolean }> {
  return requestJson(`/api/admin/synonyms/${id}`, {
    method: 'DELETE',
  });
}

export async function recordPublicVisitOncePerSession(): Promise<void> {
  if (isStaticWithoutBackend) return;
  try {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    let sid = sessionStorage.getItem(VISIT_SESSION_KEY);
    if (!sid) {
      sid = `${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
      sessionStorage.setItem(VISIT_SESSION_KEY, sid);
    } else {
      return;
    }
    await fetch(apiUrl('/api/analytics/visit'), {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: sid }),
    });
  } catch {
    // ignore analytics errors silently
  }
}

// LocalStorage strictly for non-admin user preferences, favorites, drafts, and listing owner tokens
export function getSavedGovernorate(): string {
  try {
    return localStorage.getItem(PREFS_GOV_KEY) || 'جميع المحافظات';
  } catch {
    return 'جميع المحافظات';
  }
}

export function setSavedGovernorate(gov: string): void {
  try {
    localStorage.setItem(PREFS_GOV_KEY, gov);
  } catch {
    // ignore
  }
}

export function getSavedHideDemo(): boolean {
  try {
    return localStorage.getItem(PREFS_HIDE_DEMO_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSavedHideDemo(hide: boolean): void {
  try {
    localStorage.setItem(PREFS_HIDE_DEMO_KEY, hide ? '1' : '0');
  } catch {
    // ignore
  }
}

export function getFavorites(): number[] {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function toggleFavoriteLocal(id: number): number[] {
  const current = getFavorites();
  const exists = current.includes(id);
  const next = exists ? current.filter((x) => x !== id) : [...current, id];
  try {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function loadAddDraft(): AddListingDraft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveAddDraft(draft: AddListingDraft): void {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // ignore
  }
}

export function clearAddDraft(): void {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    // ignore
  }
}

export function getMyOwnerships(): SavedOwnership[] {
  try {
    const raw = localStorage.getItem(MY_POSTS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveOwnership(entry: SavedOwnership): void {
  const list = getMyOwnerships().filter(
    (item) => item.listingId !== entry.listingId
  );
  list.unshift(entry);
  try {
    localStorage.setItem(MY_POSTS_KEY, JSON.stringify(list.slice(0, 50)));
  } catch {
    // ignore
  }
}

export function getOwnerTokenForListing(listingId: number): string | undefined {
  return getMyOwnerships().find((x) => x.listingId === listingId)?.ownerToken;
}
// Experience features share the original API transport, connectivity and CSRF policy.
export function fetchExperience(section:'news'|'community'|'trips'|'notifications') {
  return requestJson<any[]>(section==='notifications'?'/api/experience/notifications/mine':`/api/experience/${section}`);
}
export function createExperience(section:'community'|'trips',payload:Record<string,FormDataEntryValue>) {
  return requestJson<any>(`/api/experience/${section}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
}
export function toggleTripParticipation(id:string) {
  return requestJson<any>(`/api/experience/trips/${encodeURIComponent(id)}/join`,{method:'POST'});
}
export function fetchAdminExperience(){return requestJson<any[]>('/api/admin/experience');}
export function publishAdminExperience(section:'news'|'trips'|'community',payload:Record<string,FormDataEntryValue>){return requestJson<any>('/api/admin/experience',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,section})});}
export function moderateExperience(id:string,status:'approved'|'rejected'){return requestJson<any>(`/api/admin/experience/${encodeURIComponent(id)}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({status})});}
export function archiveExperience(id:string,archived:boolean){return requestJson<any>(`/api/admin/experience/${encodeURIComponent(id)}/archive`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({archived})});}
export function createExperienceComment(id:string,body:string){return requestJson<any>(`/api/experience/community/${encodeURIComponent(id)}/comments`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({body})});}
export function moderateExperienceComment(id:string,commentId:string,status:'approved'|'rejected'){return requestJson<any>(`/api/admin/experience/${encodeURIComponent(id)}/comments/${encodeURIComponent(commentId)}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({status})});}
export function deleteExperienceComment(id:string,commentId:string){return requestJson<void>(`/api/admin/experience/${encodeURIComponent(id)}/comments/${encodeURIComponent(commentId)}`,{method:'DELETE'});}
export function saveAdminExperience(id:string,payload:Record<string,unknown>){return requestJson<any>(`/api/admin/experience/${encodeURIComponent(id)}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});}
export function deleteAdminExperience(id:string){return requestJson<void>(`/api/admin/experience/${encodeURIComponent(id)}`,{method:'DELETE'});}

export function broadcastNotification(title:string){return requestJson('/api/admin/notifications/broadcast',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({title})});}
