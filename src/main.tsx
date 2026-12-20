import { createRoot } from 'react-dom/client';
import { initPwaUpdater } from './lib/pwaUpdates';
import App from './App.tsx';
import './index.css';

declare global {
  interface Window {
    __pwaDeferredPrompt?: Event | null;
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    window.__pwaDeferredPrompt = e;
  });
}

initPwaUpdater();

createRoot(document.getElementById('root')!).render(<App />);
