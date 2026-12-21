import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'leaflet/dist/leaflet.css';
import './index.css';
import App from './App';
import { Galat } from './components/Galat';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Galat><App /></Galat>
  </StrictMode>,
);

// Aplikasi web: daftar service worker agar bisa dipasang dan jalan tanpa sinyal (tidak dipakai di dalam APK).
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('./sw.js').catch(() => { /* tanpa cache offline */ });
  });
}
