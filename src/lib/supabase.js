/**
 * Supabase Client and Multi-Device Synchronization
 * Handles authentication, cloud synchronization with conflict resolution (latest wins),
 * tombstone deletions, and Edge Function invocation for AI coach.
 */

import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { createClient } from '@supabase/supabase-js';
import { handleAuthDeepLink, markOAuthPending } from './authDeepLink.js';
import { PRODUCTION_ORIGIN } from './apiBase.js';
import { getCaptchaToken } from './captcha.js';
import { claimGuestData, getStore, persist, setStoreUser } from './store.js';
import { mergeStore, planUpload } from './syncMerge.js';

const DEFAULT_URL = 'https://igxwxfowdabiyvbcgjjp.supabase.co';
const DEFAULT_KEY = 'sb_publishable_QJM6xxpDpS49JTlq7OVl9A_MVLZLiJC';

function getAuthRedirectUrl(forOAuth = false) {
  let isNative = false;
  try {
    isNative = Boolean(Capacitor?.isNativePlatform?.());
  } catch {
    isNative = false;
  }
  if (isNative) {
    return forOAuth
      ? import.meta.env?.VITE_NATIVE_REDIRECT_URL || 'com.fitatelier.app://auth-callback'
      : import.meta.env?.VITE_SITE_URL || PRODUCTION_ORIGIN;
  }
  if (typeof window === 'undefined') return undefined;
  return forOAuth
    ? `${window.location.origin}${window.location.pathname}${window.location.search || ''}`
    : window.location.origin;
}

export function getCredentials() {
  const envUrl = import.meta.env.VITE_SUPABASE_URL;
  const envKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (envUrl && envKey) return { url: envUrl, key: envKey, fromEnv: true };
  if (typeof window !== 'undefined') {
    const localUrl = localStorage.getItem('fit_supabase_url');
    const localKey = localStorage.getItem('fit_supabase_key');
    if (localUrl && localKey) return { url: localUrl, key: localKey, fromEnv: false };
  }
  return { url: DEFAULT_URL, key: DEFAULT_KEY, fromEnv: false };
}

export function createSupabaseInstance() {
  const { url, key } = getCredentials();
  if (!url || !key) return null;
  try {
    return createClient(url, key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        // PKCE: dönüşteki ?code= yalnızca bu cihazdaki code_verifier ile oturuma çevrilebilir.
        // Implicit akıştaki gibi URL'de token taşınmaz; ele geçirilen/enjekte edilen kod işe yaramaz.
        flowType: 'pkce'
      }
    });
  } catch (err) {
    console.error('[Fit Supabase] Init error:', err);
    return null;
  }
}

export let supabase = createSupabaseInstance();

export function configureSupabase(newUrl, newKey) {
  if (typeof window !== 'undefined') {
    if (newUrl && newKey) {
      localStorage.setItem('fit_supabase_url', newUrl.trim());
      localStorage.setItem('fit_supabase_key', newKey.trim());
    } else {
      localStorage.removeItem('fit_supabase_url');
      localStorage.removeItem('fit_supabase_key');
    }
  }
  supabase = createSupabaseInstance();
  setupAuthListener();
  dispatchSyncChange();
}

// Synchronization state variables
let syncInProgress = false;
let syncQueued = false;
let currentUser = null;
let authReady = false;
let lastSyncAt = null;
let lastSyncError = null;
let passwordRecovery = false;

/** @returns {{ inProgress: boolean, lastSyncAt: string|null, error: string|null }} */
export function getSyncState() {
  return { inProgress: syncInProgress, lastSyncAt, error: lastSyncError };
}

/**
 * Dispatches a custom window event to notify UI components of sync / auth changes
 */
export const dispatchSyncChange = () => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('fit-sync-change'));
  }
};

const PAGE_SIZE = 1000; // Supabase tek istekte en fazla 1000 satır döndürür
const UPLOAD_CHUNK = 200;

async function fetchAllRows(uid) {
  const rows = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from('fit_data')
      .select('id, data, updated_at')
      .eq('user_id', uid)
      .order('id')
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE_SIZE) return rows;
  }
}

/**
 * Performs a two-way sync between local storage and Supabase 'fit_data' table.
 * Uses tombstone-based deletion and timestamp comparison (latest timestamp wins).
 */
export async function sync() {
  if (!supabase || !currentUser || currentUser.isLocal) {
    return;
  }

  if (syncInProgress) {
    syncQueued = true;
    return;
  }

  syncInProgress = true;
  dispatchSyncChange();

  const uid = currentUser.id;
  const userChanged = () => currentUser?.id !== uid;

  try {
    const remote = await fetchAllRows(uid);
    if (userChanged()) return;

    const { upload, remove } = planUpload(getStore(), remote);
    for (let i = 0; i < upload.length; i += UPLOAD_CHUNK) {
      const rows = upload.slice(i, i + UPLOAD_CHUNK).map(({ id, data, updated_at }) => ({ id, user_id: uid, data, updated_at }));
      const { error } = await supabase.from('fit_data').upsert(rows);
      if (error) throw error;
    }
    // Kullanıcının sildiği kayıtların içeriği bulutta da kalmasın; silme işareti diğer cihazlar için durur
    for (let i = 0; i < remove.length; i += UPLOAD_CHUNK) {
      const { error } = await supabase
        .from('fit_data')
        .delete()
        .eq('user_id', uid)
        .in('id', remove.slice(i, i + UPLOAD_CHUNK));
      if (error) throw error;
    }
    if (userChanged()) return;

    // Yükleme sürerken eklenen kayıtlar kaybolmasın diye deponun güncel haliyle birleştirilir
    persist(mergeStore(getStore(), remote));
    lastSyncAt = new Date().toISOString();
    lastSyncError = null;
  } catch (err) {
    console.error('[Fit Supabase] Sync failed:', err);
    lastSyncError = err?.message || String(err);
    throw err;
  } finally {
    syncInProgress = false;
    dispatchSyncChange();

    if (syncQueued) {
      syncQueued = false;
      sync().catch(e => console.error('[Fit Supabase] Queued sync error:', e));
    }
  }
}

/**
 * Trigger background sync without awaiting
 */
export const scheduleSync = () => {
  if (currentUser) {
    sync().catch(err => {
      console.error('[Fit Supabase] Scheduled sync error:', err);
      dispatchSyncChange();
    });
  }
};

/**
 * Returns current auth and configuration status
 * @returns {Promise<{ configured: boolean, email: string|null, user: object|null }>}
 */
export async function status() {
  return {
    configured: !!supabase,
    email: currentUser?.email || null,
    user: currentUser
  };
}

/**
 * Retrieves the currently logged in user
 * @returns {Promise<object|null>}
 */
export async function getUser() {
  if (!supabase) return null;
  if (currentUser) return currentUser;

  try {
    const { data } = await supabase.auth.getUser();
    currentUser = data?.user || null;
    return currentUser;
  } catch (err) {
    console.error('[Fit Supabase] getUser error:', err);
    return null;
  }
}

/**
 * Registers a new user with email and password
 * @param {string} email
 * @param {string} password
 * @returns {Promise<string>}
 */
export async function signup(email, password, fullName = '') {
  if (!supabase) {
    throw new Error('Önce Supabase yapılandırılmalı (.env dosyasını kontrol edin).');
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      captchaToken: await getCaptchaToken(),
      data: fullName ? { full_name: fullName } : undefined,
      emailRedirectTo: getAuthRedirectUrl(false)
    }
  });
  if (error) {
    throw error;
  }
  // Supabase kayıtlı e-postada hata vermez, kimliği boş sahte bir kullanıcı döndürür
  if (data?.user && !data.session && data.user.identities?.length === 0) {
    throw new Error('User already registered');
  }

  const saveInitialName = () => {
    if (!fullName) return;
    const store = getStore();
    const existing = store.settings?.profile?.value || {};
    store.settings.profile = {
      value: { ...existing, name: fullName },
      modified: new Date().toISOString()
    };
    persist();
  };

  if (data?.session?.user) {
    currentUser = data.session.user;
    claimGuestData(currentUser.id);
    setStoreUser(currentUser.id);
    saveInitialName();
    dispatchSyncChange();
    await sync().catch(console.error);
    return { loggedIn: true, message: 'Hesabın oluşturuldu. Hoş geldin!' };
  }

  // E-posta onayı beklenirken uygulama cihazda kullanılabilir. Bulut ve AI onaydan sonra açılır;
  // AccountNotice bunu söyler (bkz. accountKind → 'pending').
  if (data?.user?.id) {
    const tempUser = { ...data.user, isLocal: true };
    if (typeof window !== 'undefined') {
      localStorage.setItem('fit-local-session-user', JSON.stringify(tempUser));
    }
    currentUser = tempUser;
    claimGuestData(tempUser.id);
    setStoreUser(tempUser.id);
    saveInitialName();
    dispatchSyncChange();
    return { loggedIn: true, message: 'Hesabın açıldı ve giriş yapıldı!' };
  }

  return { loggedIn: false, message: 'Hesabın oluşturuldu. E-posta adresine gelen onay bağlantısına tıkla.' };
}

/**
 * Signs in user with email and password
 * @param {string} email
 * @param {string} password
 */
export async function signin(email, password) {
  if (!supabase) {
    throw new Error('Önce Supabase yapılandırılmalı (.env dosyasını kontrol edin).');
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
    options: { captchaToken: await getCaptchaToken() }
  });
  if (error) {
    throw error;
  }

  // Onay bekleyen yerel oturum artık gereksiz; kalırsa çıkışta sahte oturuma dönülür
  localStorage.removeItem(LOCAL_USER_KEY);
  currentUser = data.user;
  setStoreUser(currentUser.id);
  dispatchSyncChange();
  await sync().catch(console.error);
}

/**
 * Signs out current user
 */
export async function signout() {
  if (typeof window !== 'undefined') {
    localStorage.removeItem('fit-local-session-user');
  }
  if (supabase) {
    await supabase.auth.signOut().catch(() => {});
  }
  currentUser = null;
  setStoreUser(null);
  dispatchSyncChange();
}

const LOCAL_USER_KEY = 'fit-local-session-user';

function getSavedLocalUser() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(LOCAL_USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function continueAsLocalUser(name = '') {
  const localUser = {
    id: 'local-primary',
    email: 'yerel@fit.app',
    user_metadata: { name: name || 'Sporcu' },
    isLocal: true
  };
  if (typeof window !== 'undefined') {
    localStorage.setItem(LOCAL_USER_KEY, JSON.stringify(localUser));
  }
  currentUser = localUser;
  setStoreUser(localUser.id);
  if (name) {
    const existing = getStore().settings?.profile?.value || {};
    getStore().settings.profile = {
      value: { ...existing, name },
      modified: new Date().toISOString()
    };
    persist();
  }
  authReady = true;
  dispatchSyncChange();
  return localUser;
}

/**
 * 'member' : onaylı bulut hesabı
 * 'pending': hesap açıldı, e-posta onayı bekleniyor (oturum yok, veriler yalnızca cihazda)
 * 'guest'  : hesapsız kullanım
 */
export function accountKind(user = currentUser) {
  if (user && !user.isLocal) return 'member';
  return user && user.id !== 'local-primary' ? 'pending' : 'guest';
}

/** Onay e-postasını yeniden gönderir. */
export async function resendConfirmation(email) {
  if (!supabase) throw new Error('Supabase yapılandırılmamış.');
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email,
    options: { captchaToken: await getCaptchaToken(), emailRedirectTo: getAuthRedirectUrl(false) }
  });
  if (error) throw error;
}

const AUTH_START_KEY = 'fit-auth-start';

/** Giriş ekranını istenen sekmede açar. Cihazdaki kayıtlar silinmez, girişten sonra yine açılır. */
export async function startAuth(mode, email = '') {
  try {
    sessionStorage.setItem(AUTH_START_KEY, JSON.stringify({ mode, email }));
  } catch {
    /* yoksay */
  }
  await signout();
}

export function readAuthStart() {
  try {
    const start = JSON.parse(sessionStorage.getItem(AUTH_START_KEY) || 'null');
    return { mode: start?.mode === 'signup' ? 'signup' : 'signin', email: String(start?.email || '') };
  } catch {
    return { mode: 'signin', email: '' };
  }
}

export function clearAuthStart() {
  try {
    sessionStorage.removeItem(AUTH_START_KEY);
  } catch {
    /* yoksay */
  }
}

/** Google veya Apple ile az önce açılmış hesap: misafirken girilen kayıtlar bu hesaba taşınır */
const isNewAccount = (user) => Boolean(user?.created_at) && Date.now() - Date.parse(user.created_at) < 10 * 60 * 1000;

let nativeLinkListenerBound = false;

function setupNativeDeepLinkListener() {
  if (nativeLinkListenerBound) return;
  try {
    if (!Capacitor?.isNativePlatform?.() || !CapApp?.addListener) return;
    nativeLinkListenerBound = true;
    CapApp.addListener('appUrlOpen', async (event) => {
      const rawUrl = String(event?.url || '');
      if (!rawUrl) return;
      try {
        const normalized = rawUrl.replace(/^com\.fitatelier\.app:\/\//i, 'https://fit.local/');
        const url = new URL(normalized);
        const familyCode = url.searchParams.get('family');
        if (familyCode) {
          localStorage.setItem(
            'fit-pending-family-code',
            familyCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24)
          );
          window.dispatchEvent(new Event('fit-family-changed'));
        }
        // OAuth sistem tarayıcısında açıldıysa kapat (iOS SFSafariViewController / Android Custom Tab)
        Browser.close().catch(() => {});
        // Yalnızca auth-callback + bu cihazda başlatılmış akış + PKCE kodu kabul edilir (bkz. authDeepLink.js)
        if (supabase) await handleAuthDeepLink(rawUrl, supabase);
      } catch {
        /* geçersiz deep link */
      }
    });
  } catch {
    /* web ortamı */
  }
}

export function setupAuthListener() {
  setupNativeDeepLinkListener();
  if (!supabase) {
    const local = getSavedLocalUser();
    if (local) {
      currentUser = local;
      setStoreUser(local.id);
    }
    authReady = true;
    dispatchSyncChange();
    return;
  }

  // getSession() yerel oturumu okur: çevrimdışıyken de uygulama açılır.
  supabase.auth.getSession().then(async ({ data }) => {
    const supaUser = data?.session?.user || null;
    if (supaUser) {
      currentUser = supaUser;
      if (isNewAccount(supaUser)) claimGuestData(supaUser.id);
      setStoreUser(currentUser.id);
      authReady = true;
      dispatchSyncChange();
      await sync().catch(console.error);
    } else {
      const local = getSavedLocalUser();
      if (local) {
        currentUser = local;
        setStoreUser(local.id);
      }
      authReady = true;
      dispatchSyncChange();
    }
  }).catch((err) => {
    console.error(err);
    const local = getSavedLocalUser();
    if (local) {
      currentUser = local;
      setStoreUser(local.id);
    }
    authReady = true;
    dispatchSyncChange();
  });

  supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') passwordRecovery = true;
    const nextUser = session?.user || getSavedLocalUser() || null;
    const changed = (nextUser?.id || null) !== (currentUser?.id || null);
    currentUser = nextUser;
    if (changed) {
      if (isNewAccount(session?.user)) claimGuestData(session.user.id);
      setStoreUser(currentUser?.id || null);
    }
    authReady = true;
    dispatchSyncChange();
    if (currentUser && !currentUser.isLocal && changed) {
      setTimeout(scheduleSync, 0);
    }
  });
}

/**
 * Oturum durumu (senkron). App bileşeni 'fit-sync-change' olayında bunu okur.
 * passwordRecovery: kullanıcı şifre sıfırlama bağlantısından geldi, yeni şifre belirlemeli
 * @returns {{ ready: boolean, user: object|null, passwordRecovery: boolean }}
 */
export function getAuthState() {
  return { ready: authReady, user: currentUser, passwordRecovery };
}

/**
 * OAuth sağlayıcıları ile tek tıkla giriş (Google / Apple).
 * Varsa URL'deki ?family= davet kodunu OAuth yönlendirmesi öncesinde güvenceye alır.
 */
export async function signinWithOAuth(provider) {
  if (!supabase) throw new Error('Supabase yapılandırılmamış.');
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search || '');
    const familyCode = params.get('family');
    if (familyCode) {
      try {
        localStorage.setItem('fit-pending-family-code', familyCode.trim().toUpperCase());
      } catch {
        /* yoksay */
      }
    }
  }
  const redirectTo = getAuthRedirectUrl(true);
  let isNative = false;
  try {
    isNative = Boolean(Capacitor?.isNativePlatform?.());
  } catch {
    isNative = false;
  }

  if (isNative) {
    // Google, gömülü WebView içinde OAuth'u engeller (disallowed_useragent).
    // Bu yüzden giriş sayfası sistem tarayıcısında açılır, dönüş com.fitatelier.app:// ile yakalanır.
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo, skipBrowserRedirect: true }
    });
    if (error) throw error;
    if (!data?.url) throw new Error('Giriş bağlantısı oluşturulamadı.');
    markOAuthPending();
    await Browser.open({ url: data.url, presentationStyle: 'popover' });
    return;
  }

  const { error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo }
  });
  if (error) throw error;
}

/**
 * Google ile giriş (Supabase panelinde Google sağlayıcısı açık olmalı).
 */
export async function signinWithGoogle() {
  return signinWithOAuth('google');
}

/**
 * Apple ID ile giriş (Supabase panelinde Apple sağlayıcısı açık olmalı).
 */
export async function signinWithApple() {
  return signinWithOAuth('apple');
}

/**
 * Şifre sıfırlama e-postası gönderir.
 */
export async function resetPassword(email) {
  if (!supabase) throw new Error('Supabase yapılandırılmamış.');
  // Bağlantı, isteği başlatan uygulamaya dönmeli: PKCE kodu yalnızca orada çözülebilir
  const isNative = Boolean(Capacitor?.isNativePlatform?.());
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    captchaToken: await getCaptchaToken(),
    redirectTo: getAuthRedirectUrl(isNative)
  });
  if (error) throw error;
  if (isNative) markOAuthPending(Date.now(), 60 * 60 * 1000);
}

export async function updatePassword(password) {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
}

/** Yeni şifre ekranını kapatır. */
export function finishPasswordRecovery() {
  passwordRecovery = false;
  dispatchSyncChange();
}

/**
 * Hesabı ve bu cihaza / buluta ait tüm verileri kalıcı olarak siler (App Store 5.1.1(v) uyumlu).
 * Hem Supabase bulut hesapları hem yerel/çevrimdışı hesaplar için çalışır.
 */
export async function deleteAccount() {
  if (!currentUser) throw new Error('Önce giriş yapmalısın.');
  const uid = currentUser.id;
  const isLocal = Boolean(currentUser.isLocal);

  if (!isLocal && supabase) {
    const { error } = await supabase.rpc('delete_my_account');
    if (error) throw new Error('Hesap silinemedi: ' + error.message);
  }

  // Misafir AI için açılmış anonim oturumu (ve sunucudaki kullanım kayıtlarını) da sil
  try {
    const { deleteGuestAiIdentity } = await import('./api.js');
    await deleteGuestAiIdentity();
  } catch {
    /* yoksay */
  }

  try {
    // Cihaz tercihleri (dil, tema) dışında uygulamanın yazdığı her şey silinir.
    // Aynı cihazdaki başka hesapların deposu (fit-pwa-local-v1:<id>) yerinde kalır.
    const KEEP = ['fit-lang-v1', 'fit-theme', 'fit-theme-mode', 'fit-legacy-owner', 'fit-pwa-local-v1', 'fit-family-registry-v1', 'fit_supabase_url', 'fit_supabase_key'];
    for (const k of Object.keys(localStorage)) {
      const [base, owner] = k.split(':');
      if (!k.startsWith('fit') || KEEP.includes(k)) continue;
      if (!owner || owner === uid) localStorage.removeItem(k);
    }
    if (localStorage.getItem('fit-legacy-owner') === uid || isLocal) {
      localStorage.removeItem('fit-pwa-local-v1');
      localStorage.removeItem('fit-legacy-owner');
    }
    // Yerel Aile Planı kayıt defterinden kullanıcıyı temizle
    const rawFam = localStorage.getItem('fit-family-registry-v1');
    if (rawFam) {
      const reg = JSON.parse(rawFam);
      if (reg?.groups) {
        for (const [gid, g] of Object.entries(reg.groups)) {
          if (g.ownerId === uid) {
            delete reg.groups[gid];
          } else if (Array.isArray(g.members)) {
            g.members = g.members.filter((m) => m.userId !== uid);
          }
        }
        localStorage.setItem('fit-family-registry-v1', JSON.stringify(reg));
      }
    }
  } catch {}

  if (supabase) {
    await supabase.auth.signOut().catch(() => {});
  }
  currentUser = null;
  setStoreUser(null);
  dispatchSyncChange();
}

setupAuthListener();
