import { beforeEach, describe, expect, it, vi } from 'vitest';
import { accountKind, clearAuthStart, continueAsLocalUser, getAuthState, readAuthStart, signin, signup, startAuth, supabase } from '../supabase.js';
import { getSetting } from '../store.js';
import { callAI } from '../api.js';
import { authCopy, authErrorKey } from '../authCopy.js';

describe('hesap durumu', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it('misafir, onay bekleyen ve onaylı hesabı ayırır', () => {
    expect(accountKind({ id: 'local-primary', isLocal: true })).toBe('guest');
    expect(accountKind({ id: 'abc', isLocal: true })).toBe('pending');
    expect(accountKind({ id: 'abc' })).toBe('member');
    expect(accountKind(null)).toBe('guest');
  });

  it('misafirin AI isteği sunucuya gitmez ve hesap gerektiğini söyler', async () => {
    const send = vi.spyOn(globalThis, 'fetch');
    continueAsLocalUser();
    await expect(callAI('chat', { question: 'x' })).rejects.toMatchObject({ code: 'ACCOUNT', message: expect.stringContaining('hesap') });
    expect(send).not.toHaveBeenCalled();
  });

  it('onay bekleyen hesap e-postasını onaylaması gerektiğini öğrenir', async () => {
    vi.spyOn(supabase.auth, 'signUp').mockResolvedValue({ data: { user: { id: 'yeni', email: 'deneme@example.com', identities: [{}] }, session: null }, error: null });
    await signup('deneme@example.com', 'uydurma-sifre', 'Deneme');
    expect(accountKind(getAuthState().user)).toBe('pending');
    await expect(callAI('chat', { question: 'x' })).rejects.toMatchObject({ code: 'ACCOUNT', message: expect.stringContaining('deneme@example.com') });
  });

  it('misafir kayıtları hesaba taşınır ve geç onaylanan e-postayla girişte de durur', async () => {
    continueAsLocalUser('Deneme');
    const user = { id: 'tasinan', email: 'deneme@example.com', identities: [{}], created_at: '2026-01-01T00:00:00Z' };
    vi.spyOn(supabase.auth, 'signUp').mockResolvedValue({ data: { user, session: null }, error: null });
    vi.spyOn(supabase.auth, 'signOut').mockResolvedValue({ error: null });
    vi.spyOn(supabase.auth, 'signInWithPassword').mockResolvedValue({ data: { user }, error: null });
    // Eşitleme bu testin konusu değil: ağa çıkmadan hemen hata versin
    vi.spyOn(supabase, 'from').mockImplementation(() => {
      throw new Error('çevrimdışı');
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await signup(user.email, 'uydurma-sifre');
    await startAuth('signin', user.email);
    await signin(user.email, 'uydurma-sifre');
    expect(accountKind(getAuthState().user)).toBe('member');
    expect(getSetting('profile')?.name).toBe('Deneme');
    expect(localStorage.getItem('fit-local-session-user')).toBeNull();
  });

  it('giriş ekranını istenen sekme ve e-postayla açar', async () => {
    vi.spyOn(supabase.auth, 'signOut').mockResolvedValue({ error: null });
    await startAuth('signup', 'deneme@example.com');
    expect(getAuthState().user).toBeNull();
    expect(readAuthStart()).toEqual({ mode: 'signup', email: 'deneme@example.com' });
    clearAuthStart();
    expect(readAuthStart()).toEqual({ mode: 'signin', email: '' });
  });

  it('gönderilemeyen onay e-postasını açıkça anlatır', () => {
    for (const message of ['email rate limit exceeded', 'Email address "a@b.co" not authorized', 'Error sending confirmation email']) {
      expect(authErrorKey(message)).toBe('errMail');
    }
    expect(authErrorKey('Email address "a@b" is invalid')).toBe('errEmail');
    expect(authErrorKey('For security purposes, you can only request this after 30 seconds')).toBe('errRate');
    for (const lang of ['tr', 'en', 'de', 'es']) for (const key of ['errMail', 'pendingBody', 'resend', 'resent', 'aiAccountTitle']) expect(authCopy(lang)[key]).toBeTruthy();
  });
});

describe('beslenme hedefi', () => {
  it('beslenme programı ile günlük hedef her profilde aynıdır', async () => {
    const { resolveNutritionBiometrics } = await import('../nutritionPlan.js');
    const { targets } = await import('../calculations.js');
    for (const goal of ['cut', 'gain', 'recomp', 'strength']) {
      for (const sex of ['male', 'female', '']) {
        const profile = { weight: 80, height: 178, age: 28, activity: 'medium', goal, sex };
        const bio = resolveNutritionBiometrics(profile);
        const day = targets(profile);
        expect([goal, sex, bio.calories, bio.protein]).toEqual([goal, sex, day.calories || 2200, day.protein]);
      }
    }
  });
});
