/**
 * Platformdan bağımsız paylaşım / indirme yardımcıları.
 * - iOS & Android (Capacitor): dosya önbelleğe yazılır, yerel paylaşım sayfası açılır
 *   (WebView'ler <a download> bağlantılarını yok sayar).
 * - Web: Web Share API (dosya destekliyse) → yoksa klasik indirme.
 */
import { Capacitor } from '@capacitor/core';

function isNative() {
  try {
    return Boolean(Capacitor?.isNativePlatform?.());
  } catch {
    return false;
  }
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function downloadBlob(blob, filename) {
  const uri = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = uri;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(uri), 30000);
}

/**
 * Bir dosyayı (Blob) paylaşır ya da indirir.
 * @returns {Promise<'shared'|'downloaded'|'cancelled'>}
 */
export async function shareOrDownloadBlob(blob, filename, { title = 'Fit.', text = '' } = {}) {
  if (!blob) throw new Error('Paylaşılacak dosya oluşturulamadı.');

  if (isNative()) {
    const [{ Filesystem, Directory }, { Share }] = await Promise.all([
      import('@capacitor/filesystem'),
      import('@capacitor/share')
    ]);
    const data = await blobToBase64(blob);
    const written = await Filesystem.writeFile({ path: filename, data, directory: Directory.Cache });
    try {
      await Share.share({ title, text, files: [written.uri], dialogTitle: title });
      return 'shared';
    } catch (err) {
      if (/cancel/i.test(String(err?.message || err))) return 'cancelled';
      throw err;
    }
  }

  try {
    const file = new File([blob], filename, { type: blob.type || 'application/octet-stream' });
    if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ title, text, files: [file] });
      return 'shared';
    }
  } catch (err) {
    if (err?.name === 'AbortError') return 'cancelled';
  }
  downloadBlob(blob, filename);
  return 'downloaded';
}

/**
 * Metin / bağlantı paylaşımı (davet linkleri vb.).
 * @returns {Promise<'shared'|'copied'|'cancelled'|'failed'>}
 */
export async function shareText({ title = 'Fit.', text = '', url = '', copyOnly = false } = {}) {
  if (copyOnly) {
    // Doğrudan panoya
  } else if (isNative()) {
    try {
      const { Share } = await import('@capacitor/share');
      await Share.share({ title, text, url: url || undefined, dialogTitle: title });
      return 'shared';
    } catch (err) {
      if (/cancel/i.test(String(err?.message || err))) return 'cancelled';
    }
  } else if (navigator.share) {
    try {
      await navigator.share({ title, text, url: url || undefined });
      return 'shared';
    } catch (err) {
      if (err?.name === 'AbortError') return 'cancelled';
    }
  }
  try {
    await navigator.clipboard.writeText([text, url].filter(Boolean).join(' '));
    return 'copied';
  } catch {
    return 'failed';
  }
}

/**
 * Yalnızca yerel uygulamada (iOS/Android) sistem paylaşım sayfasını açar.
 * Web'de false döner; çağıran kendi web yedeğini kullanır.
 * @returns {Promise<boolean>} paylaşım sayfası açıldıysa (iptal dahil) true
 */
export async function shareNative({ title = 'Fit.', text = '', url = '' } = {}) {
  if (!isNative()) return false;
  try {
    const { Share } = await import('@capacitor/share');
    await Share.share({ title, text, url: url || undefined, dialogTitle: title });
  } catch {
    /* kullanıcı iptal etti veya paylaşım yapılamadı */
  }
  return true;
}
