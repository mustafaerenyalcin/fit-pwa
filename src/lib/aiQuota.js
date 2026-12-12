/**
 * AI kullanım hakkı, yanıt önbelleği ve aile grubu kaydı.
 * Uygulama ücretsizdir; günlük sınırlar netlify/functions/fit-coach.js ile aynı olmalı
 * (AI_GUEST_DAILY_LIMIT / AI_DAILY_LIMIT). Asıl denetim sunucudadır.
 */

const STORAGE_GROUP_KEY = 'fit-ai-membership-v1';
const STORAGE_QUOTA_KEY = 'fit-ai-daily-quota-v1';
const STORAGE_CACHE_KEY = 'fit-ai-semantic-cache-v1';
const ACTIVE_USER_KEY = 'fit-active-user-id';
const ACTIVE_USER_GUEST_KEY = 'fit-active-user-guest';

export const GUEST_DAILY_CREDITS = 10;
export const MEMBER_DAILY_CREDITS = 40;
export const MAX_CACHE_ENTRIES = 80;

function getScopedKey(baseKey) {
  if (typeof window === 'undefined') return baseKey;
  try {
    const uid = localStorage.getItem(ACTIVE_USER_KEY);
    if (uid && uid !== 'default') {
      return `${baseKey}:${uid}`;
    }
  } catch {}
  return baseKey;
}

/**
 * Aktif kullanıcıyı bildirir: kota ve grup kaydı hesap başına ayrı tutulur.
 * Misafir oturumun günlük hakkı sunucudaki gibi daha düşüktür.
 */
export function setQuotaUserScope(userId, { guest = true } = {}) {
  if (typeof window === 'undefined') return;
  try {
    if (userId) {
      localStorage.setItem(ACTIVE_USER_KEY, String(userId));
      localStorage.setItem(ACTIVE_USER_GUEST_KEY, guest ? '1' : '0');
    } else {
      localStorage.removeItem(ACTIVE_USER_KEY);
      localStorage.removeItem(ACTIVE_USER_GUEST_KEY);
    }
  } catch {}
  notifyChange();
}

/** Sunucu günü UTC ile sayar; yerel sayaç da aynı anda yenilensin */
const quotaDay = () => new Date().toISOString().slice(0, 10);

function groupKey(userId) {
  return userId && userId !== 'default' ? `${STORAGE_GROUP_KEY}:${userId}` : getScopedKey(STORAGE_GROUP_KEY);
}

/** Aktif hesabın aile grubu kaydı; grup yoksa null */
export function getGroupMembership() {
  if (typeof window === 'undefined') return null;
  try {
    const parsed = JSON.parse(localStorage.getItem(groupKey()) || 'null');
    return parsed?.familyGroupId ? parsed : null;
  } catch {
    return null;
  }
}

export function setGroupMembership(userId, meta) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(groupKey(userId), JSON.stringify(meta));
  } catch {}
  notifyChange();
}

export function clearGroupMembership(userId) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(groupKey(userId));
  } catch {}
  notifyChange();
}

function dailyLimit() {
  try {
    if (localStorage.getItem(ACTIVE_USER_GUEST_KEY) === '0') return MEMBER_DAILY_CREDITS;
  } catch {}
  return GUEST_DAILY_CREDITS;
}

/** Bugünkü AI hakkı */
export function getAiQuota() {
  const max = typeof window === 'undefined' ? GUEST_DAILY_CREDITS : dailyLimit();
  const date = quotaDay();
  let used = 0;
  try {
    const parsed = JSON.parse(localStorage.getItem(getScopedKey(STORAGE_QUOTA_KEY)) || 'null');
    if (parsed?.date === date) used = Number(parsed.used) || 0;
  } catch {}
  return { remaining: Math.max(0, max - used), max, usedToday: used, date };
}

function writeUsed(used) {
  try {
    localStorage.setItem(getScopedKey(STORAGE_QUOTA_KEY), JSON.stringify({ date: quotaDay(), used }));
  } catch {}
  notifyChange();
}

/**
 * Başarılı bir AI isteğinden sonra çağrılır.
 * @param {number|null} [serverRemaining] sunucunun bildirdiği kalan hak; varsa yerel sayacın yerine geçer
 */
export function recordAiUse(serverRemaining = null) {
  const quota = getAiQuota();
  const used = Number.isFinite(serverRemaining) ? quota.max - serverRemaining : quota.usedToday + 1;
  writeUsed(Math.max(0, used));
}

export const QUOTA_DEPLETED_MESSAGE = 'Bugünkü AI hakkın doldu. Yarın yenilenir.';

/**
 * Aynı isteği tekrar göndermemek için yerel yanıt önbelleği
 */
export function getAiCache(key) {
  if (!key) return null;
  const normKey = String(key).toLowerCase().trim().slice(0, 140);
  try {
    const raw = localStorage.getItem(STORAGE_CACHE_KEY);
    if (!raw) return null;
    const cache = JSON.parse(raw);
    const hit = cache[normKey];
    if (hit && Date.now() - hit.timestamp < 30 * 24 * 60 * 60 * 1000) {
      return hit.data;
    }
  } catch {}
  return null;
}

export function setAiCache(key, data) {
  if (!key || !data) return;
  const normKey = String(key).toLowerCase().trim().slice(0, 140);
  try {
    const raw = localStorage.getItem(STORAGE_CACHE_KEY);
    const cache = raw ? JSON.parse(raw) : {};
    
    // Evict oldest if exceeding limit
    const keys = Object.keys(cache);
    if (keys.length >= MAX_CACHE_ENTRIES) {
      delete cache[keys[0]];
    }

    cache[normKey] = {
      timestamp: Date.now(),
      data
    };
    localStorage.setItem(STORAGE_CACHE_KEY, JSON.stringify(cache));
  } catch {}
}

function notifyChange() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('fit-ai-quota-changed'));
  }
}
