/**
 * Fit AI istemcisi
 * Tüm AI çağrıları sunucu fonksiyonuna (netlify/functions/fit-coach) gider.
 * API anahtarı ASLA istemcide bulunmaz; istek kullanıcının Supabase oturum token'ı ile doğrulanır.
 */

import { Capacitor } from '@capacitor/core';
import { createClient } from '@supabase/supabase-js';
import { supabase, getAuthState, getCredentials } from './supabase.js';
import { getLang } from './i18n.js';
import { getSetting } from './store.js';

export const PRODUCTION_ORIGIN = 'https://lighthearted-gaufre-61028a.netlify.app';

/**
 * Fonksiyonun tam adresi.
 * - Netlify'da yayınlanan sitede veya Vite dev sunucusunda: aynı origin
 * - Native mobil uygulama (Capacitor iOS/Android) veya file://: canlı Netlify fonksiyon adresi
 */
export function getApiUrl() {
  const envBase = import.meta.env.VITE_API_BASE;
  if (envBase) return `${envBase.replace(/\/$/, '')}/.netlify/functions/fit-coach`;

  let isNative = false;
  try {
    isNative = Boolean(Capacitor?.isNativePlatform?.());
  } catch {
    isNative = false;
  }

  if (!isNative && typeof window !== 'undefined') {
    const { protocol } = window.location;
    const isWeb = protocol === 'http:' || protocol === 'https:';
    if (isWeb) return '/.netlify/functions/fit-coach';
  }
  return `${PRODUCTION_ORIGIN}/.netlify/functions/fit-coach`;
}

export class AiError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

/* ------------------------------------------------------------------ */
/* Misafir (yerel hesap) AI erişimi                                    */
/* Misafirler için ayrı bir Supabase istemcisiyle anonim oturum açılır;  */
/* böylece sunucu her isteği doğrulayıp kota uygulayabilir. Ana hesap    */
/* oturumu ve senkronizasyon bundan etkilenmez.                         */
/* ------------------------------------------------------------------ */
let guestClient = null;

async function getGuestToken() {
  try {
    if (!guestClient) {
      const { url, key } = getCredentials();
      if (!url || !key) return null;
      guestClient = createClient(url, key, {
        auth: { storageKey: 'fit-ai-guest-session', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
      });
    }
    const { data } = await guestClient.auth.getSession();
    if (data?.session?.access_token) return data.session.access_token;
    const { data: anon, error } = await guestClient.auth.signInAnonymously();
    if (error) return null;
    return anon?.session?.access_token || null;
  } catch {
    return null;
  }
}

/** Hesap silinirken misafir anonim kimliğini ve AI kullanım kayıtlarını kaldırır. */
export async function deleteGuestAiIdentity() {
  try {
    const raw = localStorage.getItem('fit-ai-guest-session');
    if (!raw) return;
    if (!guestClient) {
      const { url, key } = getCredentials();
      guestClient = createClient(url, key, {
        auth: { storageKey: 'fit-ai-guest-session', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
      });
    }
    const { data } = await guestClient.auth.getSession();
    if (data?.session) await guestClient.rpc('delete_my_account');
    await guestClient.auth.signOut().catch(() => {});
  } catch {
    /* yoksay */
  } finally {
    try {
      localStorage.removeItem('fit-ai-guest-session');
    } catch {
      /* yoksay */
    }
  }
}

async function getToken() {
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    if (data?.session?.access_token) return data.session.access_token;
  }
  const { user } = getAuthState();
  if (user?.id && user.isLocal) {
    const guestToken = await getGuestToken();
    if (guestToken) return guestToken;
    // Yalnızca yerel geliştirme sunucusunda (ALLOW_LOCAL_AI) kabul edilir
    return `local:${user.id}`;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* AI veri paylaşım onayı (App Store 5.1.2(i) / KVKK açık rıza)         */
/* İlk AI isteğinden önce kullanıcıya hangi verinin hangi üçüncü taraf   */
/* AI sağlayıcısına gönderildiği gösterilir ve onay alınır.             */
/* ------------------------------------------------------------------ */
const AI_CONSENT_KEY = 'fit-ai-consent-v1';

const CONSENT_TEXT = {
  tr: {
    title: 'AI Koç veri paylaşımı',
    body:
      'AI özelliklerini kullandığında sorduğun soru, ilgili profil bilgilerin (yaş, kilo, hedef vb.), son antrenman/beslenme özetin ve seçtiğin fotoğraf; yanıt üretmek için güvenli sunucumuz üzerinden üçüncü taraf AI sağlayıcılarına (Google Gemini, DeepSeek) iletilir. Bu veriler reklam için kullanılmaz ve satılmaz. AI yanıtları tıbbi tavsiye değildir.',
    accept: 'Kabul ediyorum',
    decline: 'Vazgeç',
    privacy: 'Gizlilik Politikası',
    declined: 'AI özelliklerini kullanmak için veri paylaşımını onaylaman gerekir.'
  },
  en: {
    title: 'AI Coach data sharing',
    body:
      'When you use AI features, your question, relevant profile details (age, weight, goal, etc.), a summary of recent workouts/meals and any photo you choose are sent through our secure server to third-party AI providers (Google Gemini, DeepSeek) to generate a response. This data is never sold or used for advertising. AI responses are not medical advice.',
    accept: 'I agree',
    decline: 'Cancel',
    privacy: 'Privacy Policy',
    declined: 'You need to allow data sharing to use AI features.'
  }
};

export function hasAiConsent() {
  try {
    return localStorage.getItem(AI_CONSENT_KEY) === 'granted';
  } catch {
    return false;
  }
}

export function revokeAiConsent() {
  try {
    localStorage.removeItem(AI_CONSENT_KEY);
  } catch {
    /* yoksay */
  }
}

function askAiConsent() {
  if (hasAiConsent()) return Promise.resolve(true);
  if (typeof document === 'undefined') return Promise.resolve(false);
  const lang = String(getLang() || 'tr').slice(0, 2);
  const tx = CONSENT_TEXT[lang] || CONSENT_TEXT.en;
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.style.cssText =
      'position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.72);display:flex;align-items:center;justify-content:center;padding:20px;padding-bottom:calc(20px + env(safe-area-inset-bottom,0px));';
    const box = document.createElement('div');
    box.style.cssText =
      'max-width:420px;width:100%;background:#11151b;color:#eef2f6;border:1px solid rgba(255,255,255,.12);border-radius:18px;padding:22px;font:14px/1.5 system-ui,-apple-system,sans-serif;box-shadow:0 20px 60px rgba(0,0,0,.5);';
    const h = document.createElement('h3');
    h.textContent = tx.title;
    h.style.cssText = 'margin:0 0 10px;font-size:17px;';
    const p = document.createElement('p');
    p.textContent = tx.body;
    p.style.cssText = 'margin:0 0 12px;opacity:.88;';
    const a = document.createElement('a');
    a.textContent = tx.privacy;
    a.href = `${PRODUCTION_ORIGIN}/gizlilik.html`;
    a.target = '_blank';
    a.rel = 'noopener';
    a.style.cssText = 'color:#7dd3fc;display:inline-block;margin-bottom:16px;';
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:10px;justify-content:flex-end;';
    const btn = (label, primary) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.style.cssText = `min-height:44px;padding:0 16px;border-radius:12px;border:1px solid rgba(255,255,255,.16);font-weight:600;cursor:pointer;${
        primary ? 'background:#eef2f6;color:#0b0e12;' : 'background:transparent;color:#eef2f6;'
      }`;
      return b;
    };
    const no = btn(tx.decline, false);
    const yes = btn(tx.accept, true);
    const done = (ok) => {
      if (ok) {
        try {
          localStorage.setItem(AI_CONSENT_KEY, 'granted');
        } catch {
          /* yoksay */
        }
      }
      overlay.remove();
      resolve(ok);
    };
    no.onclick = () => done(false);
    yes.onclick = () => done(true);
    row.append(no, yes);
    box.append(h, p, a, row);
    overlay.append(box);
    document.body.append(overlay);
    yes.focus();
  });
}

export function getAiDeclinedMessage() {
  const lang = String(getLang() || 'tr').slice(0, 2);
  return (CONSENT_TEXT[lang] || CONSENT_TEXT.en).declined;
}

/**
 * Sunucuya AI isteği gönderir.
 * @param {'chat'|'checkin'|'meal'|'meal_photo'|'weekly'|'program'} mode
 * @param {{ profile?: object, context?: string, question?: string, image?: string }} payload
 * @returns {Promise<{ answer?: string, data?: any, remaining?: number|null }>}
 */
export async function callAI(mode, payload = {}) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new AiError('İnternet bağlantısı yok. AI özellikleri için çevrimiçi olmalısın.', 'OFFLINE');
  }

  const consented = await askAiConsent();
  if (!consented) {
    throw new AiError(getAiDeclinedMessage(), 'CONSENT');
  }

  const token = await getToken();
  if (!token) {
    throw new AiError('AI koçu kullanmak için giriş yapmalısın.', 'AUTH');
  }

  let resp;
  try {
    resp = await fetch(getApiUrl(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ mode, lang: getLang(), ...payload })
    });
  } catch {
    throw new AiError('Sunucuya ulaşılamadı. Bağlantını kontrol et.', 'NETWORK');
  }

  let body = {};
  try {
    body = await resp.json();
  } catch {
    /* boş yanıt */
  }

  if (!resp.ok) {
    throw new AiError(body.error || `AI isteği başarısız (${resp.status}).`, body.code || String(resp.status));
  }
  return body;
}

/* ------------------------------------------------------------------ */
/* Bağlam (context) üretimi: AI'a kullanıcının son verilerini özetler  */
/* ------------------------------------------------------------------ */

const isoDaysAgo = (n) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * Son N günün verilerinden kısa, okunabilir bir özet çıkarır.
 */
export function buildContext({ entries = {}, target = {}, totals = null, days = 7 } = {}) {
  const since = isoDaysAgo(days - 1);
  const inRange = (arr = []) => arr.filter((e) => e.day >= since);

  const workouts = inRange(entries.workout);
  const meals = inRange(entries.meal);
  const habits = inRange(entries.habit);
  const weights = (entries.weight || []).slice(0, 6);
  const checkins = inRange(entries.checkin);

  const mealDays = {};
  for (const m of meals) {
    const d = (mealDays[m.day] ||= { kcal: 0, p: 0 });
    d.kcal += Number(m.payload?.calories || 0);
    d.p += Number(m.payload?.protein || 0);
  }
  const loggedDays = Object.keys(mealDays).length;
  const avgKcal = loggedDays ? Math.round(Object.values(mealDays).reduce((a, x) => a + x.kcal, 0) / loggedDays) : 0;
  const avgProtein = loggedDays ? Math.round(Object.values(mealDays).reduce((a, x) => a + x.p, 0) / loggedDays) : 0;

  const sleeps = habits.map((h) => Number(h.payload?.sleep || 0)).filter(Boolean);
  const avgSleep = sleeps.length ? (sleeps.reduce((a, b) => a + b, 0) / sleeps.length).toFixed(1) : null;

  const lines = [
    `Son ${days} gün antrenman: ${workouts.length} seans` +
      (workouts.length ? ` (${workouts.slice(0, 6).map((w) => `${w.day} ${w.payload?.name || ''}`.trim()).join('; ')})` : ''),
    `Beslenme kaydı olan gün: ${loggedDays}/${days}` +
      (loggedDays ? `, ortalama ${avgKcal} kcal ve ${avgProtein} g protein (protein hedefi ${target.protein || '?'} g)` : ''),
    `Ortalama uyku: ${avgSleep ? `${avgSleep} saat` : 'kayıt yok'}`,
    `Son kilo/ölçüm kayıtları: ${
      weights.length
        ? weights.map((w) => `${w.day}: ${w.payload?.weight} kg${w.payload?.waist ? `, bel ${w.payload.waist} cm` : ''}`).join('; ')
        : 'kayıt yok'
    }`
  ];

  if (checkins.length) {
    lines.push(
      `Son check-in'ler: ${checkins
        .slice(0, 5)
        .map((c) => `${c.day} enerji=${c.payload?.energyLabel || c.payload?.energy}, uyku=${c.payload?.sleep || '?'}s`)
        .join('; ')}`
    );
  }
  if (totals) {
    lines.push(`Bugün şu ana kadar: ${totals.calories} kcal, ${totals.protein} g protein`);
  }
  try {
    const nutProg = getSetting('nutritionProgram');
    if (nutProg && nutProg.name) {
      lines.push(
        `Aktif beslenme programı: ${nutProg.name} (${nutProg.targets?.calories || '?'} kcal, ${nutProg.targets?.protein || '?'} g protein${nutProg.preferences?.preferenceText ? `, istek: "${nutProg.preferences.preferenceText}"` : ''})`
      );
    }
  } catch {}
  return lines.join('\n');
}

/* ------------------------------------------------------------------ */
/* Fotoğraf sıkıştırma                                                 */
/* ------------------------------------------------------------------ */

/**
 * Fotoğrafı en uzun kenarı maxSize px olacak şekilde küçültüp JPEG data URL döndürür.
 */
export function compressImage(file, maxSize = 1024, quality = 0.72) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Fotoğraf okunamadı.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Fotoğraf formatı desteklenmiyor.'));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
