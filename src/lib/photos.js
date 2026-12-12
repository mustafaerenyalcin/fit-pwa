/**
 * Gelişim fotoğrafları: yalnızca bu cihazda, hesap başına ayrı saklanır.
 * Kayıt biçimi: { id, day, dataUrl, weight? }, yeniden eskiye sıralı.
 */
import { getStoreUser } from './store.js';

const PREFIX = 'fit-private-photos';
/** Hesaba bağlanmadan tutulmuş eski kayıtlar; ilk açan hesaba taşınır. */
const LEGACY_KEYS = ['fit-private-photos', 'fit-progress-photos-v1'];

export const photosKey = (uid = getStoreUser()) => `${PREFIX}:${uid || 'anon'}`;

function readList(key) {
  try {
    const list = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/** Cihazda yer yoksa false döner ve kayıt değişmez. */
export function savePhotos(photos, uid = getStoreUser()) {
  try {
    localStorage.setItem(photosKey(uid), JSON.stringify(photos));
    return true;
  } catch {
    return false;
  }
}

export function loadPhotos(uid = getStoreUser()) {
  const own = readList(photosKey(uid));
  const legacy = LEGACY_KEYS.flatMap(readList)
    .map((p) => ({ ...p, dataUrl: p.dataUrl || p.url, url: undefined }))
    .filter((p) => p.dataUrl && !own.some((o) => o.id === p.id));
  if (!legacy.length) return own;

  const merged = [...own, ...legacy].sort((a, b) => String(b.day).localeCompare(String(a.day)));
  // Eski anahtarı önce silmek gerekir: ikisi birlikte depolama sınırına takılabilir
  const backup = LEGACY_KEYS.map((k) => [k, localStorage.getItem(k)]);
  LEGACY_KEYS.forEach((k) => localStorage.removeItem(k));
  if (!savePhotos(merged, uid)) {
    backup.forEach(([k, v]) => v && localStorage.setItem(k, v));
  }
  return merged;
}
