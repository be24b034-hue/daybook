import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import App from './App';
import { desktop } from './platform';
import './theme.css';
import './layout.css';
import './screens.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import './paper.css';
import '@fontsource-variable/space-grotesk';
import '@fontsource-variable/dm-sans';
import './pulse.css';

if (!desktop() && !Capacitor.isNativePlatform() && import.meta.env.PROD && 'serviceWorker' in navigator) {
  const worker = new URL('../sw.js', location.href);
  const scope = new URL('./', location.href).pathname;
  const register = () => {
    void navigator.serviceWorker.register(worker, { scope }).catch(error => console.warn('Daybook offline cache could not start.', error));
  };
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}
createRoot(document.getElementById('root')!).render(<App />);

