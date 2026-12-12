/**
 * Bildirim & Hatırlatıcı Yöneticisi
 * - Web / PWA: Web Notifications API
 * - iOS / Android Native (Capacitor): @capacitor/local-notifications günlük tekrarlı zamanlayıcı
 * Ayrıca Açık/Koyu tema tercihini yönetir.
 */

import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

const THEME_KEY = 'fit-theme-mode';
const REMINDER_KEY = 'fit-morning-reminder';

export function isNativeCapacitor() {
  try {
    return typeof window !== 'undefined' && Boolean(Capacitor?.isNativePlatform?.());
  } catch {
    return false;
  }
}

export function getTheme() {
  if (typeof window === 'undefined') return 'dark';
  return localStorage.getItem(THEME_KEY) || 'dark';
}

export function setTheme(mode) {
  const next = mode === 'light' ? 'light' : 'dark';
  if (typeof window !== 'undefined') {
    localStorage.setItem(THEME_KEY, next);
    document.documentElement.setAttribute('data-theme', next);
  }
  syncNativeStatusBar(next);
  return next;
}

/** iOS/Android durum çubuğu (saat, pil) rengini temaya göre ayarlar; koyu zeminde açık yazı. */
export async function syncNativeStatusBar(mode = getTheme()) {
  if (!isNativeCapacitor()) return;
  try {
    const { StatusBar, Style } = await import('@capacitor/status-bar');
    await StatusBar.setStyle({ style: mode === 'light' ? Style.Light : Style.Dark });
    if (Capacitor.getPlatform() === 'android') {
      await StatusBar.setBackgroundColor({ color: mode === 'light' ? '#f4f5f7' : '#0b0d10' }).catch(() => {});
    }
  } catch {
    /* eklenti yoksa yoksay */
  }
}

export function initTheme() {
  const current = getTheme();
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', current);
  }
  syncNativeStatusBar(current);
  return current;
}

export function getReminderConfig() {
  try {
    const raw = localStorage.getItem(REMINDER_KEY);
    return raw ? JSON.parse(raw) : { enabled: false, time: '09:00' };
  } catch {
    return { enabled: false, time: '09:00' };
  }
}

/** İzin istemeden mevcut durumu söyler: 'granted' | 'denied' | 'default' | 'unsupported' */
export async function getNotificationAccess() {
  if (isNativeCapacitor()) {
    const status = await LocalNotifications.checkPermissions().catch(() => null);
    return status?.display === 'granted' ? 'granted' : 'denied';
  }
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

export async function requestNotificationAccess() {
  if (isNativeCapacitor()) {
    const status = await LocalNotifications.requestPermissions();
    return status?.display === 'granted' ? 'granted' : 'denied';
  }
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.requestPermission();
}

export async function syncNativeSmartReminders(prefs = {}) {
  if (!isNativeCapacitor()) return false;
  try {
    // Yalnızca bu üç hatırlatıcı yenilenir; sabah check-in ve dinlenme bildirimlerine dokunma
    await LocalNotifications.cancel({ notifications: [{ id: 101 }, { id: 102 }, { id: 103 }] }).catch(() => {});
    const items = [];
    if (prefs.water) {
      items.push({
        id: 101,
        title: 'Su zamanı',
        body: 'Günlük su hedefin için bir bardak iç ve kaydet.',
        schedule: { on: { hour: 14, minute: 30 }, repeats: true, allowWhileIdle: true }
      });
    }
    if (prefs.protein) {
      const [h, m] = String(prefs.eveningHour || '20:00').split(':').map((x) => Number(x) || 0);
      items.push({
        id: 102,
        title: 'Protein hedefin',
        body: 'Bugünkü protein hedefini tamamladın mı?',
        schedule: { on: { hour: h, minute: m }, repeats: true, allowWhileIdle: true }
      });
    }
    if (prefs.streak) {
      items.push({
        id: 103,
        title: 'Serini koru',
        body: 'Bugün henüz kayıt girmediysen serin kopabilir.',
        schedule: { on: { hour: 21, minute: 30 }, repeats: true, allowWhileIdle: true }
      });
    }
    if (items.length > 0) {
      await LocalNotifications.schedule({ notifications: items });
    }
    return true;
  } catch {
    return false;
  }
}

export async function toggleMorningReminder(enabled, time = '09:00') {
  const perm = await requestNotificationAccess();
  if (perm === 'unsupported') {
    throw new Error('Tarayıcın veya cihazın bildirimleri desteklemiyor.');
  }

  if (enabled) {
    if (perm !== 'granted') {
      throw new Error('Bildirim izni verilmedi. Tarayıcı/telefon ayarlarından izin verebilirsin.');
    }
    if (isNativeCapacitor()) {
      const [hour, minute] = String(time || '09:00').split(':').map((x) => Number(x) || 0);
      await LocalNotifications.cancel({ notifications: [{ id: 100 }] }).catch(() => {});
      await LocalNotifications.schedule({
        notifications: [
          {
            id: 100,
            title: 'Günaydın',
            body: 'Uykunu ve enerjini girerek güne başla.',
            schedule: { on: { hour, minute }, repeats: true, allowWhileIdle: true }
          }
        ]
      });
    } else {
      try {
        new Notification('Fit Koç Bildirimleri Aktif 💪', {
          body: `Her gün ${time} civarında sabah check-in ve su hatırlatması alacaksın.`,
          icon: '/icons/icon-192.png'
        });
      } catch {}
    }
  } else if (isNativeCapacitor()) {
    await LocalNotifications.cancel({ notifications: [{ id: 100 }] }).catch(() => {});
  }

  const cfg = { enabled: !!enabled, time };
  localStorage.setItem(REMINDER_KEY, JSON.stringify(cfg));
  return cfg;
}


/* ------------------------------------------------------------------ */
/* Dinlenme bitiş bildirimi (uygulama arka plandayken / ekran kapalıyken) */
/* ------------------------------------------------------------------ */
const REST_NOTIFICATION_ID = 9101;

export async function scheduleRestEndNotification(atMs, body = 'Dinlenme bitti, sıradaki sete geç.') {
  if (!isNativeCapacitor() || !atMs || atMs <= Date.now() + 1000) return;
  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return;
    await LocalNotifications.cancel({ notifications: [{ id: REST_NOTIFICATION_ID }] }).catch(() => {});
    await LocalNotifications.schedule({
      notifications: [
        {
          id: REST_NOTIFICATION_ID,
          title: 'Fit.',
          body,
          schedule: { at: new Date(atMs), allowWhileIdle: true }
        }
      ]
    });
  } catch {
    /* yoksay */
  }
}

export async function cancelRestEndNotification() {
  if (!isNativeCapacitor()) return;
  try {
    await LocalNotifications.cancel({ notifications: [{ id: REST_NOTIFICATION_ID }] });
  } catch {
    /* yoksay */
  }
}
