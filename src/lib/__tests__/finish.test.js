import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mergeStore, planUpload, storeToRows } from '../syncMerge.js';
import * as ws from '../workoutSession.js';
import { calculateStreak } from '../streaks.js';
import { claimGuestData, guestSummary, scopedKey, setGuestClaim, setStoreUser, getStore, add, remove, importBackup } from '../store.js';
import { savePhotos, loadPhotos } from '../photos.js';
import { authCopy, authErrorKey } from '../authCopy.js';
import { buildGroupSnapshot } from '../useNutritionShare.js';
import { estimateAdaptiveTdee, estimateNaturalPotential } from '../calculations.js';
import tr from '../i18n/tr.js';
import en from '../i18n/en.js';
import de from '../i18n/de.js';
import es from '../i18n/es.js';

const T1 = '2026-12-01T10:00:00.000Z';
const T2 = '2026-12-02T10:00:00.000Z';
const rec = (id, modified, kg = 1) => ({ id, category: 'weight', day: '2026-12-01', payload: { kg }, created: T1, modified });
const row = (r) => ({ id: r.id, data: { kind: 'record', value: r }, updated_at: r.modified });
const store = (over = {}) => ({ settings: {}, records: [], deleted: [], ...over });

describe('eşitleme birleştirmesi', () => {
  it('son değişen kaydı tutar ve yalnızca yeni olanı yükler', () => {
    const local = store({ records: [rec('a', T2, 5), rec('b', T1, 1)] });
    const remote = [row(rec('a', T1, 1)), row(rec('b', T2, 9))];
    expect(planUpload(local, remote).upload.map((r) => r.id)).toEqual(['a']);
    const merged = mergeStore(local, remote);
    expect(Object.fromEntries(merged.records.map((r) => [r.id, r.payload.kg]))).toEqual({ a: 5, b: 9 });
  });

  it('silinen kayıt geri gelmez ve buluttaki içeriği de silinir', () => {
    const local = store({ deleted: [{ id: 'a', modified: T2 }] });
    const remote = [row(rec('a', T1))];
    expect(planUpload(local, remote)).toEqual({
      upload: [{ id: 'del:a', data: { kind: 'deletion', value: { id: 'a', modified: T2 } }, updated_at: T2 }],
      remove: ['a']
    });
    expect(mergeStore(local, remote).records).toEqual([]);
  });

  it('başka cihazda silinen kaydı yeniden yüklemez', () => {
    const local = store({ records: [rec('a', T1)] });
    const remote = [{ id: 'del:a', data: { kind: 'deletion', value: { id: 'a', modified: T2 } }, updated_at: T2 }];
    expect(planUpload(local, remote)).toEqual({ upload: [], remove: [] });
  });

  it('eşitken ve biçim farkında yükleme yapmaz', () => {
    const local = store({ records: [rec('a', T1)], settings: { profile: { value: { name: 'x' }, modified: T1 } } });
    const remote = [
      { ...row(rec('a', T1)), updated_at: '2026-12-01T10:00:00+00:00' },
      { id: 'setting:profile', data: { kind: 'setting', key: 'profile', value: { name: 'x' } }, updated_at: '2026-12-01T10:00:00+00:00' }
    ];
    expect(planUpload(local, remote).upload).toEqual([]);
  });
});

describe('canlı antrenman', () => {
  const plan = { name: 'Test', moves: [{ name: 'Barbell Bench Press', sets: '3 × 8', muscle: 'Göğüs' }] };
  const fresh = () => ws.createSession(plan, [], 0);

  it('işaretlenmeyen setler kaydedilmez', () => {
    expect(ws.toWorkoutEntry(fresh(), 60000).sets).toEqual({});
  });

  it('en iyi seti kaydeder, ısınmayı hacme katmaz', () => {
    let s = ws.addWarmup(fresh(), 0);
    expect(s.exercises[0].sets.map((x) => x.type)).toEqual(['warmup', 'warmup', 'normal', 'normal', 'normal']);
    s = ws.updateSet(s, 0, 2, 'kg', '60');
    s = ws.updateSet(s, 0, 3, 'kg', '50');
    for (const i of [0, 1, 2, 3]) s = ws.toggleSet(s, 0, i);
    const entry = ws.toWorkoutEntry(s, 90000);
    expect(entry.sets['Barbell Bench Press']).toEqual({ kg: 60, reps: 8, sets: 2 });
    expect(entry.totalVolume).toBe(880);
    expect(entry.durationSeconds).toBe(90);
  });

  it('ilk setteki değişiklik yalnızca bekleyen setlere geçer', () => {
    let s = ws.toggleSet(fresh(), 0, 1);
    const before = s.exercises[0].sets[1].kg;
    s = ws.updateSet(s, 0, 0, 'kg', '70');
    expect(s.exercises[0].sets.map((x) => x.kg)).toEqual(['70', before, '70']);
  });

  it('duraklatılan süre sayılmaz', () => {
    let s = ws.togglePause(fresh(), 10000);
    expect(ws.elapsedSeconds(s, 50000)).toBe(10);
    s = ws.togglePause(s, 50000);
    expect(ws.elapsedSeconds(s, 60000)).toBe(20);
  });

  it('12 saatten eski oturum geri yüklenmez', () => {
    ws.saveSession(fresh(), 0);
    expect(ws.loadSession('Test', 3600000)?.planName).toBe('Test');
    expect(ws.loadSession('Test', 13 * 3600000)).toBeNull();
    expect(ws.loadSession('Başka', 3600000)).toBeNull();
  });

  it('rekoru geçmişle karşılaştırır', () => {
    let s = ws.updateSet(fresh(), 0, 0, 'kg', '80');
    s = ws.toggleSet(s, 0, 0);
    const past = (kg) => [{ day: '2026-12-01', payload: { sets: { 'Barbell Bench Press': { kg, reps: 8 } } } }];
    expect(ws.sessionRecords(s, past(70))).toHaveLength(1);
    expect(ws.sessionRecords(s, past(80))).toHaveLength(0);
    expect(ws.sessionRecords(s, [])).toHaveLength(0);
  });
});

describe('seri', () => {
  const iso = (back) => {
    const d = new Date();
    d.setDate(d.getDate() - back);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const run = (...backs) => calculateStreak({ meal: backs.map((b) => ({ day: iso(b) })) });

  it('haftada bir boş günü tolere eder', () => {
    expect(run(0, 1, 3, 4)).toMatchObject({ current: 4, shieldsRemaining: 0 });
    expect(run(0, 1, 2)).toMatchObject({ current: 3, shieldsRemaining: 1 });
  });
  it('üst üste iki boş günde veya aynı hafta ikinci boşlukta durur', () => {
    expect(run(0, 3, 4).current).toBe(1);
    expect(run(0, 2, 4).current).toBe(2);
  });
});

describe('misafirden hesaba geçiş', () => {
  beforeEach(() => localStorage.clear());

  it('kayıtları ve fotoğrafları taşır, dolu hesaba dokunmaz', () => {
    setStoreUser('local-primary');
    add('weight', '2026-12-01', { kg: 70 });
    savePhotos([{ id: 'p', day: '2026-12-01', dataUrl: 'data:,x' }]);
    expect(claimGuestData('u1')).toBe(true);
    setStoreUser('u1');
    expect(getStore().records).toHaveLength(1);
    expect(loadPhotos()).toHaveLength(1);
    expect(claimGuestData('u1')).toBe(false);
    setStoreUser(null);
  });
});

describe('giriş metinleri ve diller', () => {
  it('bilinen Supabase hatalarını açıklar', () => {
    expect(authErrorKey('User already registered')).toBe('errExists');
    expect(authErrorKey('Invalid login credentials')).toBe('errLogin');
    expect(authErrorKey('Failed to fetch')).toBe('errNet');
    expect(authErrorKey('???')).toBe('errUnknown');
    for (const l of ['tr', 'en', 'de', 'es']) expect(Object.values(authCopy(l)).every(Boolean)).toBe(true);
  });
  it('dört dilde aynı anahtarlar vardır', () => {
    for (const dict of [en, de, es]) expect(Object.keys(dict).sort()).toEqual(Object.keys(tr).sort());
  });
});

describe('paylaşım ve hesaplar', () => {
  it('paylaşım kapalıyken beslenme bilgisi çıkmaz', () => {
    const snap = buildGroupSnapshot({ profile: { name: 'A', shareNutrition: false }, entries: { meal: [] }, target: {} });
    expect(snap.hasProgram).toBe(false);
    expect(Object.keys(snap).sort()).toEqual(['hasProgram', 'shareWithBuddy', 'updatedAt', 'userName']);
  });
  it('gerçek harcamayı yalnızca yeterli kayıtla hesaplar', () => {
    const day = (n) => `2026-12-${String(n).padStart(2, '0')}`;
    const weights = [
      { day: day(1), payload: { weight: 80 } },
      { day: day(11), payload: { weight: 79 } }
    ];
    const meals = Array.from({ length: 10 }, (_, i) => ({ day: day(i + 1), payload: { calories: 2000 } }));
    expect(estimateAdaptiveTdee({ meals, weights })).toMatchObject({ calibrated: true, tdee: 2770 });
    expect(estimateAdaptiveTdee({ meals: meals.slice(0, 3), weights }).calibrated).toBe(false);
    expect(estimateAdaptiveTdee({ meals, weights: weights.slice(0, 1) }).calibrated).toBe(false);
  });
  it('eksik ölçüyle kas potansiyeli hesaplamaz', () => {
    expect(estimateNaturalPotential({ heightCm: 180 })).toBeNull();
    const r = estimateNaturalPotential({ heightCm: 180, wristCm: 17.5, ankleCm: 22.5, bodyFat: 10 });
    expect(r.leanKg).toBeGreaterThan(65);
    expect(r.leanKg).toBeLessThan(95);
  });
});

describe('Aynı cihazda iki hesap', () => {
  it('kullanıcı istemezse misafir kaydı yeni hesaba taşınmaz', () => {
    localStorage.clear();
    setStoreUser('local-primary');
    add('weight', '2026-12-01', { weight: 70 });
    expect(guestSummary().count).toBe(1);
    setGuestClaim(false);
    expect(claimGuestData('u9')).toBe(false);
    setGuestClaim(true);
    expect(claimGuestData('u9')).toBe(true);
  });

  it('cihaz anahtarları hesaba göre ayrılır, eski ortak kayıt kaybolmaz', () => {
    localStorage.clear();
    localStorage.setItem('fit-x', 'eski');
    setStoreUser('a');
    expect(localStorage.getItem(scopedKey('fit-x'))).toBe('eski');
    setStoreUser('b');
    expect(localStorage.getItem(scopedKey('fit-x'))).toBe(null);
  });
});

describe('Veri kaybı korumaları', () => {
  it('yedek geri yüklenince bulut eşitlemesi geri alamaz', () => {
    localStorage.clear();
    setStoreUser('r1');
    add('weight', '2026-12-01', { weight: 70 });
    const backup = JSON.stringify({ format: 'fit-backup', version: 1, data: getStore() });
    const cloud = storeToRows(getStore());
    remove(getStore().records[0].id);
    cloud.push(...storeToRows(getStore()));
    add('weight', '2026-12-05', { weight: 71 });
    cloud.push(...storeToRows(getStore()).filter((r) => r.data.kind === 'record'));
    importBackup(backup);
    const merged = mergeStore(getStore(), cloud);
    expect(merged.records.map((r) => r.day)).toEqual(['2026-12-01']);
  });

  it('diske yazılamayan kayıt hata verir ve bellekte kalmaz', () => {
    localStorage.clear();
    setStoreUser('r2');
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('dolu');
    });
    expect(() => add('meal', '2026-12-01', {})).toThrow();
    spy.mockRestore();
    expect(getStore().records).toHaveLength(0);
  });

  it('antrenman taslağı başladığı günü korur ve adı bilinmeden bulunur', () => {
    localStorage.clear();
    ws.saveSession(ws.createSession({ name: 'Push', moves: [] }, [], Date.now(), '2026-12-01'));
    expect(ws.loadDraft()).toMatchObject({ planName: 'Push', day: '2026-12-01' });
    expect(ws.loadSession('Pull')).toBe(null);
  });
});
