export const API_BASE_URL = String(import.meta.env.VITE_API_BASE_URL || (import.meta.env.MODE === 'single' ? 'https://darajati.up.railway.app' : '')).trim().replace(/\/+$/, '');

export function apiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE_URL}${path}`;
}

export const PUBLIC_APP_ORIGIN = 'https://darajati.up.railway.app';
export const appPath = (path = '/') => `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`;

export function appRoute(): string {
  const base = import.meta.env.BASE_URL;
  return window.location.pathname.startsWith(base)
    ? `/${window.location.pathname.slice(base.length)}`
    : window.location.pathname;
}

export function mediaUrl(value: string): string {
  // Normalize only our historical Railway origins; preserve external media URLs.
  if (/^https?:\/\/darajati(?:-production)?\.up\.railway\.app\//i.test(value)) {
    const parsed = new URL(value);
    if (/^\/(uploads|src\/assets|assets|marketing)\//.test(parsed.pathname)) value = parsed.pathname + parsed.search;
  }
  if (/^(uploads|src\/assets|assets|marketing)\//.test(value)) value = '/' + value;
  if (value.startsWith('/marketing/') || value.startsWith('/src/assets/') || value.startsWith('/assets/')) return appPath(value);
  if (value.startsWith('/uploads/') && API_BASE_URL) return apiUrl(value);
  return value;
}

export function thumbnailUrl(value: string, width: 160 | 480 | 960 = 480): string {
 const url=mediaUrl(value);
 const parsed=new URL(url,window.location.origin);
 const apiBase=API_BASE_URL;
 if((parsed.origin===window.location.origin||(apiBase&&parsed.origin===new URL(apiBase).origin))&&/^\/(uploads\/images|src\/assets\/images)\//.test(parsed.pathname)){
  parsed.searchParams.set('w',String(width));return parsed.origin===window.location.origin?parsed.pathname+parsed.search:parsed.href;
 }
 return url;
}
