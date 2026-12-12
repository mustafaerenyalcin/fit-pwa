import { Capacitor } from '@capacitor/core';

/** Canlı Netlify adresi. Telefon uygulaması sunucuya buradan ulaşır. */
export const PRODUCTION_ORIGIN = 'https://lighthearted-gaufre-61028a.netlify.app';

/**
 * Netlify fonksiyonunun tam adresi.
 * - Yayınlanan sitede veya Vite dev sunucusunda: aynı origin
 * - Telefon uygulaması (Capacitor) veya file://: canlı adres (VITE_API_BASE ile değişir)
 */
export function functionUrl(name) {
  const path = `/.netlify/functions/${name}`;
  const envBase = import.meta.env.VITE_API_BASE;
  if (envBase) return `${envBase.replace(/\/$/, '')}${path}`;

  let isNative = false;
  try {
    isNative = Boolean(Capacitor?.isNativePlatform?.());
  } catch {
    isNative = false;
  }
  if (!isNative && typeof window !== 'undefined' && /^https?:$/.test(window.location.protocol)) return path;
  return `${PRODUCTION_ORIGIN}${path}`;
}
