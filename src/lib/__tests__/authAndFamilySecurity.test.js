import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  parseAuthDeepLink,
  handleAuthDeepLink,
  markOAuthPending,
  consumeOAuthPending,
  OAUTH_PENDING_KEY,
  OAUTH_PENDING_TTL_MS
} from '../authDeepLink.js';
import {
  activateFamilyPlan,
  confirmAndJoinFamily,
  previewFamilyInvite,
  getFamilyStatus
} from '../familyPlan.js';
import { setQuotaUserScope } from '../aiQuota.js';
import { buildLocalNutritionPlan, buildNutritionBuddySnapshot } from '../nutritionPlan.js';

const fakeClient = () => ({
  auth: {
    exchangeCodeForSession: vi.fn(async () => ({ data: {}, error: null })),
    setSession: vi.fn(async () => ({ data: {}, error: null }))
  }
});

describe('OAuth deep link güvenliği', () => {
  beforeEach(() => localStorage.clear());

  it('auth-callback yolunu ve kodu ayrıştırır', () => {
    expect(parseAuthDeepLink('com.fitatelier.app://auth-callback?code=abc')).toMatchObject({
      isAuthCallback: true,
      code: 'abc'
    });
    expect(parseAuthDeepLink('com.fitatelier.app:///auth-callback/?code=abc').isAuthCallback).toBe(true);
    expect(parseAuthDeepLink('com.fitatelier.app://evil?code=abc').isAuthCallback).toBe(false);
    expect(parseAuthDeepLink('com.fitatelier.app://?family=FIT-1').isAuthCallback).toBe(false);
    expect(parseAuthDeepLink('')).toBeNull();
  });

  it('bekleyen akış yoksa kodu değiştirmez (dışarıdan gönderilen link oturumu değiştiremez)', async () => {
    const client = fakeClient();
    const res = await handleAuthDeepLink('com.fitatelier.app://auth-callback?code=attacker', client);
    expect(res).toBe('ignored');
    expect(client.auth.exchangeCodeForSession).not.toHaveBeenCalled();
  });

  it('bu cihazda başlatılmış akış varsa PKCE kodunu bir kez değiştirir', async () => {
    const client = fakeClient();
    markOAuthPending();
    expect(await handleAuthDeepLink('com.fitatelier.app://auth-callback?code=ok', client)).toBe('exchanged');
    expect(client.auth.exchangeCodeForSession).toHaveBeenCalledWith('ok');
    // Tek kullanımlık: ikinci link işlenmez
    expect(await handleAuthDeepLink('com.fitatelier.app://auth-callback?code=again', client)).toBe('ignored');
    expect(client.auth.exchangeCodeForSession).toHaveBeenCalledTimes(1);
  });

  it("hash'teki access_token/refresh_token asla kabul edilmez", async () => {
    const client = fakeClient();
    markOAuthPending();
    const res = await handleAuthDeepLink(
      'com.fitatelier.app://auth-callback#access_token=a&refresh_token=b',
      client
    );
    expect(res).toBe('ignored');
    expect(client.auth.setSession).not.toHaveBeenCalled();
    expect(client.auth.exchangeCodeForSession).not.toHaveBeenCalled();
  });

  it('auth-callback dışındaki yollar akış bekliyor olsa da oturum açmaz', async () => {
    const client = fakeClient();
    markOAuthPending();
    expect(await handleAuthDeepLink('com.fitatelier.app://other?code=x', client)).toBe('ignored');
    expect(client.auth.exchangeCodeForSession).not.toHaveBeenCalled();
  });

  it('süresi dolmuş bekleyen akışı reddeder', () => {
    const now = Date.now();
    markOAuthPending(now - OAUTH_PENDING_TTL_MS - 1000);
    expect(consumeOAuthPending(now)).toBe(false);
    expect(localStorage.getItem(OAUTH_PENDING_KEY)).toBeNull();
  });

  it('kod değişimi hata verirse failed döner', async () => {
    const client = fakeClient();
    client.auth.exchangeCodeForSession.mockResolvedValueOnce({ error: new Error('bad verifier') });
    markOAuthPending();
    expect(await handleAuthDeepLink('com.fitatelier.app://auth-callback?code=x', client)).toBe('failed');
  });
});

describe('Aile daveti: onaysız katılım yok, e-posta yok', () => {
  beforeEach(() => localStorage.clear());

  const owner = { id: 'local_sec_owner', email: 'gizli.kaptan@fit.local', isLocal: true };
  const friend = { id: 'local_sec_friend', email: 'gizli.arkadas@fit.local', isLocal: true };

  it('katılmadan önce grup sahibini gösterir ve vazgeçilirse katılmaz', async () => {
    setQuotaUserScope(owner.id);
    const created = await activateFamilyPlan(owner, 'Eren');
    const code = created.group.inviteCode;

    setQuotaUserScope(friend.id);
    const preview = await previewFamilyInvite(friend, code);
    expect(preview).toEqual({ ownerName: 'Eren', seatsUsed: 1, maxSeats: 4 });

    const decline = vi.fn(() => false);
    const res = await confirmAndJoinFamily(friend, code, 'Ali', decline);
    expect(res).toBeNull();
    expect(decline).toHaveBeenCalledOnce();
    expect(decline.mock.calls[0][0]).toContain('Eren');
    const status = await getFamilyStatus(friend);
    expect(status.group).toBeFalsy();
  });

  it('onaylanırsa katılır ve üyelerde e-posta tutulmaz', async () => {
    setQuotaUserScope(owner.id);
    const created = await activateFamilyPlan(owner, '');
    const code = created.group.inviteCode;

    setQuotaUserScope(friend.id);
    const res = await confirmAndJoinFamily(friend, code, '', () => true);
    expect(res.group.members).toHaveLength(2);
    for (const m of res.group.members) {
      expect(m.email).toBeUndefined();
      // İsim yoksa e-posta adı değil genel ad kullanılır
      expect(m.name).not.toContain('gizli');
    }
  });

  it('yeni beslenme programı varsayılan olarak paylaşılmaz', () => {
    const plan = buildLocalNutritionPlan({ profile: { height: 180, weight: 78, goal: 'recomp' } });
    expect(plan.shareWithBuddy).toBe(false);
    const snap = buildNutritionBuddySnapshot(plan, {}, { name: 'A' });
    expect(snap.hasProgram).toBe(true);
    expect(snap.shareWithBuddy).toBe(false);
    // Kullanıcı açıkça açtıysa paylaşılır
    expect(buildNutritionBuddySnapshot({ ...plan, shareWithBuddy: true }, {}, { name: 'A' }).shareWithBuddy).toBe(true);
    const noProgram = buildNutritionBuddySnapshot(null, {}, {});
    expect(noProgram.shareWithBuddy).toBe(false);
  });
});
