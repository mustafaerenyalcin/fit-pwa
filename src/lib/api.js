/**
 * Fit AI istemcisi
 * Tüm AI çağrıları sunucu fonksiyonuna (netlify/functions/fit-coach) gider.
 * API anahtarı ASLA istemcide bulunmaz; istek kullanıcının Supabase oturum token'ı ile doğrulanır.
 */

import { createClient } from '@supabase/supabase-js';
import { accountKind, supabase, getAuthState, getCredentials } from './supabase.js';
import { getLang } from './i18n.js';
import { getSetting, scopedKey } from './store.js';
import { PRODUCTION_ORIGIN, functionUrl } from './apiBase.js';
import { CaptchaError, getCaptchaToken } from './captcha.js';
import { getAiQuota, recordAiUse, QUOTA_DEPLETED_MESSAGE } from './aiQuota.js';

export { PRODUCTION_ORIGIN };
export const getApiUrl = () => functionUrl('fit-coach');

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
    const { data: anon, error } = await guestClient.auth.signInAnonymously({
      options: { captchaToken: await getCaptchaToken() }
    });
    if (error) return null;
    return anon?.session?.access_token || null;
  } catch (err) {
    if (err instanceof CaptchaError) throw new AiError('Robot doğrulaması tamamlanmadı. Tekrar dene.', 'CAPTCHA');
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

/** Misafire AI yalnızca Supabase'de anonim giriş ve CAPTCHA açıldıktan sonra açılmalı. */
export const GUEST_AI = import.meta.env.VITE_GUEST_AI === 'true';

/** AI isteği şu anki kullanıcı için sunucuda kabul edilebilir mi? */
export const aiAvailable = () => GUEST_AI || accountKind() === 'member';

async function getToken() {
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    if (data?.session?.access_token) return data.session.access_token;
  }
  const { user } = getAuthState();
  if (user?.id && user.isLocal) {
    if (!GUEST_AI) {
      throw new AiError(
        accountKind(user) === 'pending'
          ? `Önce e-postanı onayla: ${user.email} adresine gönderdiğimiz bağlantıya dokun, sonra giriş yap.`
          : 'Yapay zekâ koçu için ücretsiz hesap gerekir. Ayarlar > Hesap bölümünden açabilirsin.',
        'ACCOUNT'
      );
    }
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
    return localStorage.getItem(scopedKey(AI_CONSENT_KEY)) === 'granted';
  } catch {
    return false;
  }
}

export function revokeAiConsent() {
  try {
    localStorage.removeItem(scopedKey(AI_CONSENT_KEY));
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
    const el = (tag, className, text) => {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text) node.textContent = text;
      return node;
    };
    // React ağacının dışında açılır: istek hangi ekrandan gelirse gelsin onay alınır
    const overlay = el('div', 'fx-modalBackdrop dz-consent');
    const box = el('div', 'fx-modal dz-modal');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-labelledby', 'fit-consent-title');
    const head = el('header', 'dz-modalHead');
    const title = el('h3', '', tx.title);
    title.id = 'fit-consent-title';
    const titleWrap = el('div');
    titleWrap.append(title);
    head.append(titleWrap);
    const body = el('div', 'dz-modalBody dz-stack');
    const a = el('a', 'dz-textLink', tx.privacy);
    a.href = `${PRODUCTION_ORIGIN}/gizlilik.html`;
    a.target = '_blank';
    a.rel = 'noopener';
    body.append(el('p', 'dz-sub', tx.body), a);
    const row = el('footer', 'dz-modalFoot dz-btnRow');
    const no = el('button', 'fx-btn fx-btn--ghost', tx.decline);
    const yes = el('button', 'fx-btn fx-btn--primary', tx.accept);
    no.type = 'button';
    yes.type = 'button';
    const done = (ok) => {
      if (ok) {
        try {
          localStorage.setItem(scopedKey(AI_CONSENT_KEY), 'granted');
        } catch {
          /* yoksay */
        }
      }
      overlay.remove();
      resolve(ok);
    };
    no.onclick = () => done(false);
    yes.onclick = () => done(true);
    overlay.onkeydown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        done(false);
      } else if (e.key === 'Tab') {
        // Odak iki düğme ve bağlantı arasında döner
        const stops = [a, no, yes];
        const i = stops.indexOf(document.activeElement);
        e.preventDefault();
        stops[(i + (e.shiftKey ? -1 : 1) + stops.length) % stops.length].focus();
      }
    };
    row.append(no, yes);
    box.append(head, body, row);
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

  if (getAiQuota().remaining <= 0) {
    throw new AiError(QUOTA_DEPLETED_MESSAGE, 'QUOTA');
  }

  const token = await getToken();
  if (!token) {
    throw new AiError('AI koçu kullanmak için giriş yapmalısın.', 'AUTH');
  }

  const consented = await askAiConsent();
  if (!consented) {
    throw new AiError(getAiDeclinedMessage(), 'CONSENT');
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

  if (resp.status === 429) {
    if (body.code === 'QUOTA') recordAiUse(0);
    throw new AiError(body.code === 'QUOTA' ? QUOTA_DEPLETED_MESSAGE : body.error || 'Çok sık istek gönderildi. Biraz bekle.', body.code || '429');
  }
  if (!resp.ok) {
    throw new AiError(body.error || `AI isteği başarısız (${resp.status}).`, body.code || String(resp.status));
  }
  recordAiUse(body.remaining);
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
