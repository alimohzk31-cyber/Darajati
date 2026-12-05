export type AppTheme = 'light'|'dark';
export function initializeTheme():AppTheme {
  let theme:AppTheme='dark';
  try { if(localStorage.getItem('darajati_theme')==='light')theme='light'; } catch {/* Private browsing still supports a session theme. */}
  document.documentElement.dataset.theme=theme;
  document.documentElement.style.colorScheme=theme;
  return theme;
}
export function setAppTheme(theme:AppTheme) {
  document.documentElement.dataset.theme=theme;
  document.documentElement.style.colorScheme=theme;
  try {localStorage.setItem('darajati_theme',theme);}catch{/* The current view remains usable. */}
}
