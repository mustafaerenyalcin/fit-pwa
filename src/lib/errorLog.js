/**
 * Hata kaydı. Son hatalar cihazda tutulur; VITE_ERROR_ENDPOINT tanımlıysa oraya da gönderilir.
 * Gönderilen bilgi: hata metni, dosya satırları, sürüm ve ekran adı. Kullanıcı verisi gönderilmez.
 */
import { version } from '../../package.json';

const KEY = 'fit-error-log';
const MAX = 20;
const sent = new Set();

/** Adres satırındaki kod ve belirteçler kayda girmesin */
const clean = (text) =>
  String(text || '')
    .replace(/\?[^\s)'":]*/g, '')
    .slice(0, 1500);

export function reportError(error, where = '') {
  const item = {
    at: new Date().toISOString(),
    version,
    screen: typeof window !== 'undefined' ? window.location.hash.slice(1, 20) : '',
    where,
    message: clean(error?.message || error).slice(0, 300),
    stack: clean(error?.stack)
  };
  // Aynı hata bir oturumda bir kez kaydedilir
  if (!item.message || sent.has(item.message)) return;
  sent.add(item.message);
  try {
    localStorage.setItem(KEY, JSON.stringify([item, ...readErrors()].slice(0, MAX)));
  } catch {}
  const url = import.meta.env?.VITE_ERROR_ENDPOINT;
  if (url) navigator.sendBeacon?.(url, JSON.stringify(item));
}

export function readErrors() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function watchErrors() {
  window.addEventListener('error', (e) => e.error && reportError(e.error, 'window'));
  window.addEventListener('unhandledrejection', (e) => reportError(e.reason, 'promise'));
}
