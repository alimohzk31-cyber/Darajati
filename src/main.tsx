import {initializeTheme} from './utils/theme';
import './utils/installation';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {watchApplicationUpdates} from './utils/appUpdate';
import { initializeOfflineStore, purgeAdminAndSensitiveOfflineCaches } from './utils/offlineStore';

initializeTheme();
if(import.meta.env.VITE_READ_ONLY_PREVIEW==='true')await (await import('./utils/prepareReadOnlyPreview')).prepareReadOnlyPreview();
watchApplicationUpdates();
// Purge any legacy or accidental admin / pending / rejected offline caches immediately
await initializeOfflineStore();
void purgeAdminAndSensitiveOfflineCaches();

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  const register = () => {
  void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`,{scope:import.meta.env.BASE_URL,updateViaCache:'none'}).then(registration=>{
      purgeAdminAndSensitiveOfflineCaches();
      if(!registration)return;
      let lastCheck=0,inFlight=false,retry=0;
      const check=()=>{
        if(inFlight||!navigator.onLine||document.visibilityState==='hidden')return;
        if(Date.now()-lastCheck<5000){if(!retry)retry=window.setTimeout(()=>{retry=0;check();},5000);return;}
        lastCheck=Date.now();inFlight=true;void registration.update().catch(()=>{}).finally(()=>{inFlight=false;});
      };
      window.addEventListener('online',check);window.addEventListener('focus',check);
      document.addEventListener('visibilitychange',check);
      window.setInterval(check,15*60*1000);check();
  }).catch(()=>{/* An offline launch keeps the existing worker and data. */});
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

const DeviceEnrollmentBridge=window.location.pathname==='/device-enrollment'?(await import('./components/DeviceEnrollmentBridge')).default:null;
createRoot(document.getElementById('root')!).render(DeviceEnrollmentBridge?<DeviceEnrollmentBridge/>:<App />);

import './home-theme.css';
