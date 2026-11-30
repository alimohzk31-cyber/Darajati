import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import { initializeOfflineStore, purgeAdminAndSensitiveOfflineCaches } from './utils/offlineStore';

// Purge any legacy or accidental admin / pending / rejected offline caches immediately
await initializeOfflineStore();
void purgeAdminAndSensitiveOfflineCaches();

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.setTimeout(()=>{
  registerSW({
    immediate: true,
    async onRegisteredSW() {
      purgeAdminAndSensitiveOfflineCaches();
    },
  });
  },1500);
}

createRoot(document.getElementById('root')!).render(<App />);
