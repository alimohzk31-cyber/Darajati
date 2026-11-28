export const appPath = (path = '/') => `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`;

export function appRoute(): string {
  const base = import.meta.env.BASE_URL;
  return window.location.pathname.startsWith(base)
    ? `/${window.location.pathname.slice(base.length)}`
    : window.location.pathname;
}

export function mediaUrl(value: string): string {
  if (value.startsWith('/src/assets/') || value.startsWith('/assets/')) return appPath(value);
  const apiBase = String(import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  if (value.startsWith('/uploads/') && apiBase) return `${apiBase}${value}`;
  return value;
}
