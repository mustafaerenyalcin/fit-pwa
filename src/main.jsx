import './webBridge.js';
// Yazı tipleri uygulamayla paketlenir (çevrimdışı çalışır, Google Fonts'a istek gitmez)
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/plus-jakarta-sans/800.css';
import '@fontsource/syne/700.css';
import '@fontsource/syne/800.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/700.css';
import '@fontsource/jetbrains-mono/800.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import { watchErrors } from './lib/errorLog.js';
import { getLang, loadLang } from './lib/i18n.js';
import './styles/base.css';
import './design.css';
import './styles/home.css';
import './styles/training.css';
import './styles/nutrition.css';
import './styles/coach.css';
import './styles/tools.css';
import './styles/settings.css';

watchErrors();

// Yeni sürüm yayınlanınca eski ekran dosyaları sunucudan kalkar; açık kalan sayfa bir kez yenilenir
window.addEventListener('vite:preloadError', () => {
  const last = Number(sessionStorage.getItem('fit-reloaded-at'));
  if (!navigator.onLine || Date.now() - last < 60000) return;
  sessionStorage.setItem('fit-reloaded-at', String(Date.now()));
  window.location.reload();
});

const start = () =>
  createRoot(document.getElementById('root')).render(
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );

document.documentElement.lang = getLang();
loadLang().catch(() => {}).finally(start);
