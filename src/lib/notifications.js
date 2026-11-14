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
  if (typeof window === 'undefined') return 'light';
  return localStorage.getItem(THEME_KEY) || 'light';
}

export function setTheme(mode) {
  const next = mode === 'light' ? 'light' : 'dark';
  if (typeof window !== 'undefined') {
    localStorage.setItem(THEME_KEY, next);
    document.documentElement.setAttribute('data-theme', next);
  }
  return next;
}

export function initTheme() {
  const current = getTheme();
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', current);
  }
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
    const pending = await LocalNotifications.getPending();
    if (pending?.notifications?.length) {
      await LocalNotifications.cancel({
        notifications: pending.notifications.map((n) => ({ id: n.id }))
      });
    }
    const items = [];
    if (prefs.water) {
      items.push({
        id: 101,
        title: 'FIT. ATELIER · Hidrasyon Kontrolü',
        body: 'Günlük su hedefine ulaşmak için +500 ml su eklemeyi unutma!',
        schedule: { on: { hour: 14, minute: 30 }, repeats: true, allowWhileIdle: true }
      });
    }
    if (prefs.protein) {
      const [h, m] = String(prefs.eveningHour || '20:00').split(':').map((x) => Number(x) || 0);
      items.push({
        id: 102,
        title: 'FIT. ATELIER · Akşam Protein Kalkanı',
        body: 'Günlük protein hedefin ve +80 XP görevin seni bekliyor.',
        schedule: { on: { hour: h, minute: m }, repeats: true, allowWhileIdle: true }
      });
    }
    if (prefs.streak) {
      items.push({
        id: 103,
        title: 'FIT. ATELIER · Seri Koruma Uyarısı 🔥',
        body: 'Gün bitmeden en az 1 kayıt girerek serini ve +100 XP kombonu koru!',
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
            title: 'FIT. ATELIER · Sabah Check-in 💪',
            body: 'Sabah biyometri & uyku check-inini gir, +40 XP günlük görevini kap!',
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
