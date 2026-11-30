import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import { initializeOfflineStore, purgeAdminAndSensitiveOfflineCaches } from './utils/offlineStore';

// Purge any legacy or accidental admin / pending / rejected offline caches immediately
await initializeOfflineStore();
void purgeAdminAndSensitiveOfflineCaches();

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  const register = () => {
  registerSW({
    immediate: true,
    async onRegisteredSW() {
      purgeAdminAndSensitiveOfflineCaches();
    },
  });
  };
  if(navigator.serviceWorker.controller)window.setTimeout(register,1500);
  else {
    // Do not let the offline shell download compete with the first visible image.
    const started=Date.now();
    const timer=window.setInterval(()=>{
      const first=document.querySelector<HTMLImageElement>('article img');
      if((first?.complete&&first.naturalWidth>0)||Date.now()-started>12000){
        window.clearInterval(timer);register();
      }
    },250);
  }
}

createRoot(document.getElementById('root')!).render(<App />);
