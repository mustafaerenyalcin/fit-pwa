/**
 * Native OAuth dönüş bağlantısı (com.fitatelier.app://auth-callback?code=...) işleyicisi.
 *
 * Güvenlik kuralları:
 *  - Yalnızca "auth-callback" yolundaki bağlantılar oturum açabilir.
 *  - Yalnızca bu cihazda, kullanıcının kendisinin başlattığı ve süresi dolmamış bir OAuth akışı
 *    varsa işlenir (Browser.open öncesi markOAuthPending ile işaretlenir, burada tek kullanımlık silinir).
 *  - Sadece PKCE "code" değişimi kabul edilir. Hash içindeki access_token/refresh_token (implicit akış)
 *    KABUL EDİLMEZ: aksi halde kötü niyetli bir bağlantı kullanıcıyı saldırganın hesabına sokabilirdi.
 *    PKCE'de kod, yalnızca bu cihazdaki code_verifier ile değiştirilebildiği için ele geçirilen ya da
 *    dışarıdan gönderilen bir kod işe yaramaz.
 */

export const OAUTH_PENDING_KEY = 'fit-oauth-pending';
export const OAUTH_PENDING_TTL_MS = 10 * 60 * 1000;
const NATIVE_SCHEME_RE = /^com\.fitatelier\.app:\/\//i;

function getStorage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/** OAuth akışı başlatılmadan hemen önce çağrılır. */
export function markOAuthPending(now = Date.now(), ttl = OAUTH_PENDING_TTL_MS) {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(OAUTH_PENDING_KEY, JSON.stringify({ startedAt: now, ttl }));
  } catch {}
}

/** Bekleyen akış varsa siler ve geçerli olup olmadığını döndürür (tek kullanımlık). */
export function consumeOAuthPending(now = Date.now()) {
  const storage = getStorage();
  if (!storage) return false;
  let raw = null;
  try {
    raw = storage.getItem(OAUTH_PENDING_KEY);
    storage.removeItem(OAUTH_PENDING_KEY);
  } catch {
    return false;
  }
  if (!raw) return false;
  try {
    const { startedAt, ttl = OAUTH_PENDING_TTL_MS } = JSON.parse(raw) || {};
    return Number.isFinite(startedAt) && startedAt <= now && now - startedAt <= ttl;
  } catch {
    return false;
  }
}

/**
 * Deep link'i ayrıştırır. Dönüş: { isAuthCallback, code, familyCode } veya geçersizse null.
 * Hem com.fitatelier.app://auth-callback hem com.fitatelier.app:///auth-callback biçimleri desteklenir.
 */
export function parseAuthDeepLink(rawUrl) {
  const raw = String(rawUrl || '').trim();
  if (!raw) return null;
  let url;
  try {
    url = new URL(raw.replace(NATIVE_SCHEME_RE, 'https://fit.local/'));
  } catch {
    return null;
  }
  const path = url.pathname.replace(/\/+$/, '').replace(/^\/+/, '');
  return {
    isAuthCallback: url.hostname === 'fit.local' && path === 'auth-callback',
    code: url.searchParams.get('code') || '',
    familyCode: url.searchParams.get('family') || ''
  };
}

/**
 * Oturum açma kısmını yürütür. Dönüş: işlemin sonucu ('exchanged' | 'ignored' | 'failed').
 * @param {string} rawUrl
 * @param {{ auth: { exchangeCodeForSession: (code: string) => Promise<any> } }} client
 */
export async function handleAuthDeepLink(rawUrl, client) {
  const link = parseAuthDeepLink(rawUrl);
  if (!link || !link.isAuthCallback || !link.code || !client?.auth) {
    return 'ignored';
  }
  // Bu cihazda başlatılmış bir giriş akışı yoksa mevcut oturumu asla değiştirme
  if (!consumeOAuthPending()) return 'ignored';
  try {
    const { error } = (await client.auth.exchangeCodeForSession(link.code)) || {};
    return error ? 'failed' : 'exchanged';
  } catch {
    return 'failed';
  }
}
