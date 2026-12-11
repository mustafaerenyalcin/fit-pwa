import { describe, it, expect, beforeEach } from 'vitest';
import {
  FREE_DAILY_CREDITS,
  getAiQuota,
  consumeAiCredit,
  upgradeToPro,
  cancelPro,
  getMaxGymBuddies,
  setAiCache,
  getAiCache,
  setQuotaUserScope,
  getAiMembership
} from '../aiQuota.js';
import {
  FAMILY_MAX_SEATS,
  activateFamilyPlan,
  joinFamilyByCode,
  leaveOrRemoveFamilyMember,
  getFamilyStatus,
  buildFamilyInviteUrl,
  normalizeInviteCode,
  publishFamilyNutritionSnapshot
} from '../familyPlan.js';
import { deleteAccount, continueAsLocalUser, getAuthState } from '../supabase.js';
import { calculateReadiness } from '../readinessEngine.js';
import { calculateStreak, calculateGamification } from '../streaks.js';
import { setLang, getLang, translate } from '../i18n.js';
import {
  today,
  formatDate,
  calculatePlateLoadout,
  convertWeight,
  toMetricWeight,
  weightUnitLabel,
  convertLength,
  lengthUnitLabel,
  getExerciseRecord,
  calculateDotsScore,
  calculateWilksScore,
  calculateKatchMcArdleBMR,
  calculateCalorieCycleSplit,
  calculateUsNavyBodyFat
} from '../calculations.js';
import { resolveExerciseMedia, EXERCISE_MEDIA_DB } from '../exerciseMedia.js';
import { parseSetRepTarget, getSmartExerciseDefaults } from '../exerciseStats.js';
import { PROGRAMS } from '../../components/LeapWorkoutCatalog.jsx';
import { EXERCISE_LIBRARY } from '../../components/CustomWorkoutBuilder.jsx';
import { homePlans, gymPlans } from '../workoutPlans.js';
import fs from 'node:fs';
import path from 'node:path';

describe('aiQuota & Membership Engine', () => {
  beforeEach(() => {
    localStorage.clear();
    cancelPro();
  });

  it('starts free users with FREE_DAILY_CREDITS and blocks after depletion', () => {
    const initial = getAiQuota();
    expect(initial.isPro).toBe(false);
    expect(initial.remaining).toBe(FREE_DAILY_CREDITS);

    for (let i = 0; i < FREE_DAILY_CREDITS; i++) {
      expect(consumeAiCredit()).toBe(true);
    }
    expect(getAiQuota().remaining).toBe(0);
    expect(consumeAiCredit()).toBe(false);
  });

  it('unlocks local squad slots for all users in Open Beta and scales AI credits on upgrade', () => {
    expect(getMaxGymBuddies()).toBe(4);

    upgradeToPro('yearly');
    expect(getAiQuota().isPro).toBe(true);
    expect(getAiQuota().remaining).toBe(Infinity);
    expect(consumeAiCredit()).toBe(true);
    expect(getMaxGymBuddies()).toBe(4);

    upgradeToPro('family');
    expect(getMaxGymBuddies()).toBe(4);

    cancelPro();
    expect(getAiQuota().isPro).toBe(false);
    expect(getMaxGymBuddies()).toBe(4);
  });

  it('stores and retrieves semantic AI cache entries', () => {
    expect(getAiCache('unknown-key')).toBeNull();
    setAiCache('Chicken Rice Meal', { calories: 480, protein: 45 });
    expect(getAiCache('  chicken rice meal ')).toEqual({ calories: 480, protein: 45 });
  });
});

describe('readinessEngine', () => {
  it('returns PEAK tier when sleep, protein, hydration and rest are optimal', () => {
    const curr = today();
    const y = new Date();
    y.setDate(y.getDate() - 1);
    const yesterday = formatDate(y);

    const res = calculateReadiness(
      {
        habit: [{ day: curr, payload: { sleep: 8.5, water: 3000 } }],
        meal: [{ day: yesterday, payload: { protein: 160 } }],
        workout: []
      },
      {},
      { protein: 140, water: 2500 }
    );

    expect(res.score).toBeGreaterThanOrEqual(85);
    expect(res.tier).toBe('PEAK');
  });

  it('returns RECOVERY tier when sleep is low and consecutive training days are high', () => {
    const curr = today();
    const workouts = [1, 2, 3, 4].map((offset) => {
      const d = new Date();
      d.setDate(d.getDate() - offset);
      return { day: formatDate(d) };
    });

    const y = new Date();
    y.setDate(y.getDate() - 1);
    const yesterday = formatDate(y);

    const res = calculateReadiness(
      {
        habit: [{ day: curr, payload: { sleep: 5, water: 500 } }],
        meal: [{ day: yesterday, payload: { protein: 30 } }],
        workout: workouts
      },
      {},
      { protein: 150, water: 2500 }
    );

    expect(res.score).toBeLessThan(70);
    expect(res.tier).toBe('RECOVERY');
  });
});

describe('streaks & gamification', () => {
  it('computes active streak and XP/level progression accurately', () => {
    const curr = today();
    const d1 = new Date();
    d1.setDate(d1.getDate() - 1);
    const yesterday = formatDate(d1);

    const streak = calculateStreak({
      workout: [{ day: curr }, { day: yesterday }]
    });
    expect(streak.current).toBe(2);
    expect(streak.loggedToday).toBe(true);

    const gamif = calculateGamification({
      workout: [{ day: curr, payload: { sets: {} } }],
      checkin: [{ day: curr }]
    });
    expect(gamif.xp).toBeGreaterThan(0);
    expect(gamif.level).toBeGreaterThanOrEqual(1);
    expect(gamif.badges.find((b) => b.id === 'first_workout')?.unlocked).toBe(true);
  });
});

describe('i18n translation engine', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('switches across tr, en, de, es and interpolates variables', () => {
    setLang('en');
    expect(getLang()).toBe('en');
    expect(translate('nav.today')).toBe('Home');

    setLang('de');
    expect(translate('nav.today')).toBe('Heute');

    setLang('es');
    expect(translate('nav.today')).toBe('Hoy');

    setLang('tr');
    expect(translate('nav.today')).toBe('Ana Sayfa');
    expect(translate('hero.readyPct', { score: 83 })).toBe('%83 Hazır');
    expect(translate('hero.movesMeta', { count: 5 })).not.toContain('{count}');
  });
});

describe('exerciseMedia resolver, CC BY-SA 4.0 vector availability & strict uniqueness', () => {
  it('stores 133+ unique 3-frame SVG sets with legal attribution and zero scraped JPGs on disk', () => {
    const publicDir = path.resolve(process.cwd(), 'public');
    const exercisesDir = path.join(publicDir, 'exercises');
    expect(fs.existsSync(path.join(exercisesDir, 'LICENSE-ASSETS'))).toBe(true);
    expect(fs.existsSync(path.join(exercisesDir, 'ATTRIBUTION.md'))).toBe(true);

    const entries = Object.values(EXERCISE_MEDIA_DB);
    expect(entries.length).toBeGreaterThanOrEqual(133);

    const uniqueSlugs = new Set(entries.map((e) => e.slug));
    expect(uniqueSlugs.size).toBe(entries.length);

    for (const entry of entries) {
      const frame1 = `/exercises/${entry.slug}/1.svg`;
      const frame2 = `/exercises/${entry.slug}/2.svg`;
      const frame3 = `/exercises/${entry.slug}/3.svg`;
      expect(fs.existsSync(path.join(publicDir, frame1))).toBe(true);
      expect(fs.existsSync(path.join(publicDir, frame2))).toBe(true);
      expect(fs.existsSync(path.join(publicDir, frame3))).toBe(true);
      expect(fs.existsSync(path.join(exercisesDir, entry.slug, '0.jpg'))).toBe(false);
      expect(entry.label.length).toBeGreaterThan(2);
      expect(entry.primaryMuscleTr.length).toBeGreaterThan(2);
      expect(entry.step1.length).toBeGreaterThan(8);
      expect(entry.step2.length).toBeGreaterThan(8);
      expect(entry.step3.length).toBeGreaterThan(8);
    }
  });

  it('guarantees zero repeated exercises or shared SVG folders across catalog, homePlans, gymPlans & builder', () => {
    const normalize = (s) => String(s || '').trim().toLowerCase();

    const catalogMoves = PROGRAMS.flatMap((p) => p.moves.map((m) => m.name));
    const homeMoves = homePlans.flatMap((d) => (d.moves || []).map((e) => e.name));
    const gymMoves = gymPlans.flatMap((d) => (d.moves || []).map((e) => e.name));
    const builderMoves = Object.values(EXERCISE_LIBRARY).flat().map((e) => e.name);

    expect(new Set(catalogMoves.map(normalize)).size).toBe(catalogMoves.length);
    expect(new Set(catalogMoves.map((n) => resolveExerciseMedia(n).folder)).size).toBe(catalogMoves.length);

    expect(new Set(homeMoves.map(normalize)).size).toBe(homeMoves.length);
    expect(new Set(homeMoves.map((n) => resolveExerciseMedia(n).folder)).size).toBe(homeMoves.length);

    expect(new Set(gymMoves.map(normalize)).size).toBe(gymMoves.length);
    expect(new Set(gymMoves.map((n) => resolveExerciseMedia(n).folder)).size).toBe(gymMoves.length);

    const allPrebuilt = [...catalogMoves, ...homeMoves, ...gymMoves];
    expect(allPrebuilt.length).toBe(99);
    expect(new Set(allPrebuilt.map(normalize)).size).toBe(allPrebuilt.length);
    expect(new Set(allPrebuilt.map((n) => resolveExerciseMedia(n).folder)).size).toBe(allPrebuilt.length);

    expect(new Set(builderMoves.map(normalize)).size).toBe(builderMoves.length);
    expect(new Set(builderMoves.map((n) => resolveExerciseMedia(n).folder)).size).toBe(builderMoves.length);

    for (const n of [...allPrebuilt, ...builderMoves]) {
      const resolved = resolveExerciseMedia(n);
      expect(resolved.frame1).toMatch(/^\/exercises\/.+\/1\.svg$/);
      expect(resolved.frame2).toMatch(/^\/exercises\/.+\/2\.svg$/);
      expect(resolved.frame3).toMatch(/^\/exercises\/.+\/3\.svg$/);
    }
  });
});

describe('workout smart average defaults', () => {
  it('parses target set/rep schemes into clean middle averages', () => {
    expect(parseSetRepTarget('3 × 8–12')).toEqual({ sets: 3, reps: 10, isTimeBased: false });
    expect(parseSetRepTarget('4 × 12-15')).toEqual({ sets: 4, reps: 14, isTimeBased: false });
    expect(parseSetRepTarget('3 × 45–60 sn')).toEqual({ sets: 3, reps: 55, isTimeBased: true });
    expect(parseSetRepTarget('3 × Maks')).toEqual({ sets: 3, reps: 12, isTimeBased: false });
  });

  it('produces equipment-aware average kg/reps/sets and honors previous logs', () => {
    const pushup = getSmartExerciseDefaults({ name: 'Push-Ups', sets: '3 × 8–12' }, null, 'Ekipmansız');
    expect(pushup).toEqual({ kg: 0, reps: 10, sets: 3, isBodyweight: true, isTimeBased: false });

    const latRaise = getSmartExerciseDefaults({ name: 'Lateral Raise', sets: '3 × 12–15' }, null, 'Dambıl');
    expect(latRaise).toEqual({ kg: 6, reps: 14, sets: 3, isBodyweight: false, isTimeBased: false });

    const dbPress = getSmartExerciseDefaults({ name: 'Incline Dumbbell Press', sets: '3 × 8–12' }, null, 'Dambıl');
    expect(dbPress).toEqual({ kg: 10, reps: 10, sets: 3, isBodyweight: false, isTimeBased: false });

    const barbellSq = getSmartExerciseDefaults({ name: 'Barbell Squat', sets: '4 × 8–10' }, null, 'Halter (Barbell)');
    expect(barbellSq).toEqual({ kg: 30, reps: 9, sets: 4, isBodyweight: false, isTimeBased: false });

    const fromHistory = getSmartExerciseDefaults(
      { name: 'Incline Dumbbell Press', sets: '3 × 8–12' },
      { kg: 17.5, reps: 11, sets: 4 },
      'Dambıl'
    );
    expect(fromHistory).toEqual({ kg: 17.5, reps: 11, sets: 4, isBodyweight: false, isTimeBased: false });
  });
});

describe('Power Athlete Calculations (Plates, Units, PRs)', () => {
  it('computes greedy Olympic plate breakdown per side accurately', () => {
    const clean100 = calculatePlateLoadout(100, 20);
    expect(clean100).toEqual({
      barKg: 20,
      targetKg: 100,
      loadedTotalKg: 100,
      remainderKg: 0,
      perSide: [
        { weight: 25, count: 1 },
        { weight: 15, count: 1 }
      ]
    });

    const withRemainder = calculatePlateLoadout(61, 20);
    expect(withRemainder.loadedTotalKg).toBe(60);
    expect(withRemainder.remainderKg).toBe(1);
    expect(withRemainder.perSide).toEqual([{ weight: 20, count: 1 }]);

    const belowBar = calculatePlateLoadout(15, 20);
    expect(belowBar.loadedTotalKg).toBe(20);
    expect(belowBar.perSide).toEqual([]);
  });

  it('converts weights and lengths cleanly between metric and imperial systems', () => {
    expect(convertWeight(100, 'metric')).toBe(100);
    expect(convertWeight(100, 'imperial')).toBe(220.5);
    expect(toMetricWeight(220.5, 'imperial')).toBe(100);
    expect(weightUnitLabel('metric')).toBe('kg');
    expect(weightUnitLabel('imperial')).toBe('lbs');

    expect(convertLength(180, 'metric')).toBe(180);
    expect(convertLength(180, 'imperial')).toBe(70.9);
    expect(lengthUnitLabel('imperial')).toBe('in');
  });

  it('extracts all-time 1RM PR and latest session summary from workout history', () => {
    expect(getExerciseRecord([], 'Bench Press')).toBeNull();

    const workouts = [
      { day: '2026-10-01', payload: { sets: { 'Bench Press': { kg: 80, reps: 8, sets: 4 } } } },
      { day: '2026-10-15', payload: { sets: { 'Bench Press': { kg: 100, reps: 5, sets: 4 } } } },
      { day: '2026-11-01', payload: { sets: { 'Bench Press': { kg: 90, reps: 5, sets: 3 } } } }
    ];

    const record = getExerciseRecord(workouts, 'Bench Press');
    expect(record).not.toBeNull();
    expect(record.bestKg).toBe(100);
    expect(record.bestReps).toBe(5);
    expect(record.best1RM).toBeGreaterThan(110);
    expect(record.sessions).toBe(3);
    expect(record.lastDay).toBe('2026-11-01');
    expect(record.lastKg).toBe(90);
    expect(record.lastReps).toBe(5);
  });
});

describe('Cover Image Uniqueness & Asset Integrity', () => {
  it('guarantees every Leap program card and Tools card has a unique existing cover asset', () => {
    const publicDir = path.resolve(process.cwd(), 'public');
    const progImages = PROGRAMS.map((p) => p.image);
    expect(new Set(progImages).size).toBe(PROGRAMS.length);

    for (const imgPath of progImages) {
      expect(imgPath).toMatch(/^\/images\/programs\/.+\.jpg$/);
      const diskPath = path.join(publicDir, imgPath.replace(/^\//, ''));
      expect(fs.existsSync(diskPath)).toBe(true);
    }

    const toolsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/views/ToolsView.jsx'), 'utf8');
    const toolImageMatches = [...toolsSrc.matchAll(/image:\s*'([^']+)'/g)].map((m) => m[1]);
    expect(toolImageMatches.length).toBeGreaterThanOrEqual(11);
    expect(new Set(toolImageMatches).size).toBe(toolImageMatches.length);

    for (const imgPath of toolImageMatches) {
      expect(progImages).not.toContain(imgPath);
      const diskPath = path.join(publicDir, imgPath.replace(/^\//, ''));
      expect(diskPath && fs.existsSync(diskPath)).toBe(true);
    }
  });
});

describe('Pro Biometrics, DOTS/Wilks, Katch-McArdle & i18n telemetry label', () => {
  it('computes accurate DOTS, Wilks, Katch-McArdle, US Navy and Calorie Cycling outputs', () => {
    const dots = calculateDotsScore(500, 80, 'male');
    const wilks = calculateWilksScore(500, 80, 'male');
    expect(dots).toBeGreaterThan(330);
    expect(dots).toBeLessThan(360);
    expect(wilks).toBeGreaterThan(330);
    expect(wilks).toBeLessThan(360);
    expect(calculateDotsScore(0, 80, 'male')).toBe(0);

    // 80 kg, %15 yağ -> LBM = 68 kg -> BMR = 370 + 21.6 * 68 = 1839 kcal
    expect(calculateKatchMcArdleBMR(80, 15)).toBe(1839);

    const cycle = calculateCalorieCycleSplit(2400, 160, 65, 150);
    expect(cycle.training.kcal).toBe(2550);
    expect(cycle.rest.kcal).toBe(2250);
    expect(cycle.training.carbs).toBeGreaterThan(cycle.rest.carbs);

    const navyBf = calculateUsNavyBodyFat({ sex: 'male', heightCm: 180, waistCm: 84, neckCm: 38 });
    expect(navyBf).toBeGreaterThan(10);
    expect(navyBf).toBeLessThan(25);
  });

  it('has no trailing colon on telemetry.remaining across all 4 locales', () => {
    for (const locale of ['tr', 'en', 'de', 'es']) {
      setLang(locale);
      expect(translate('telemetry.remaining').endsWith(':')).toBe(false);
    }
    setLang('tr');
  });
});

describe('Multi-Account Family Plan Engine (4 seats, independent accounts)', () => {
  beforeEach(() => {
    localStorage.clear();
    setQuotaUserScope(null);
  });

  it('allows owner to create a 4-seat family plan and separate friend accounts to join via invite code', async () => {
    const owner = { id: 'local_owner_1', email: 'owner@fit.local', isLocal: true };
    const friend1 = { id: 'local_friend_1', email: 'ali@fit.local', isLocal: true };
    const friend2 = { id: 'local_friend_2', email: 'veli@fit.local', isLocal: true };
    const friend3 = { id: 'local_friend_3', email: 'can@fit.local', isLocal: true };
    const friend4 = { id: 'local_friend_4', email: 'extra@fit.local', isLocal: true };

    setQuotaUserScope(owner.id);
    const created = await activateFamilyPlan(owner, 'Eren');
    const code = normalizeInviteCode(created.group.inviteCode);
    expect(code).toMatch(/^FIT-FAM-[A-Z0-9]+$/);
    expect(buildFamilyInviteUrl(code, 'https://fit.app')).toBe(`https://fit.app/?family=${code}`);
    expect(getAiMembership().plan).toBe('family');
    expect(getAiMembership().isPro).toBe(true);

    // Unrelated account starts Free (accounts are strictly isolated)
    setQuotaUserScope(friend1.id);
    expect(getAiMembership().isPro).toBe(false);

    // Friend 1 joins using THEIR OWN account & code -> gets Family Pro on their own account
    await joinFamilyByCode(friend1, code, 'Ali');
    expect(getAiMembership().isPro).toBe(true);
    expect(getAiMembership().plan).toBe('family');
    expect(getAiMembership().familyRole).toBe('member');

    // Fill seats 3 and 4
    setQuotaUserScope(friend2.id);
    await joinFamilyByCode(friend2, code, 'Veli');
    setQuotaUserScope(friend3.id);
    const fullStatus = await joinFamilyByCode(friend3, code, 'Can');
    expect(fullStatus.group.members).toHaveLength(FAMILY_MAX_SEATS);

    // Seat #5 must be rejected (max 4 accounts)
    setQuotaUserScope(friend4.id);
    await expect(joinFamilyByCode(friend4, code, 'Extra')).rejects.toThrow(/4 kişilik/);
    expect(getAiMembership().isPro).toBe(false);

    // Owner removes friend1 -> friend1's own account drops back to Free & seat opens
    setQuotaUserScope(owner.id);
    await leaveOrRemoveFamilyMember(owner, friend1.id);
    setQuotaUserScope(friend1.id);
    const f1Status = await getFamilyStatus(friend1);
    expect(f1Status.group).toBeNull();
    expect(getAiMembership().isPro).toBe(false);
  });
});

describe('App Store & Google Play Store Release Readiness', () => {
  const readPngDimensions = (filePath) => {
    const buf = fs.readFileSync(filePath);
    // PNG signature check (bytes 0..7) + IHDR width (bytes 16..19) & height (bytes 20..23)
    expect(buf.slice(1, 4).toString('ascii')).toBe('PNG');
    return {
      width: buf.readUInt32BE(16),
      height: buf.readUInt32BE(20)
    };
  };

  it('provides exact-resolution PNG icons required by Play Store, iOS & PWA manifest', () => {
    const publicDir = path.resolve(process.cwd(), 'public');
    expect(readPngDimensions(path.join(publicDir, 'icons/icon-192.png'))).toEqual({ width: 192, height: 192 });
    expect(readPngDimensions(path.join(publicDir, 'icons/icon-512.png'))).toEqual({ width: 512, height: 512 });
    expect(readPngDimensions(path.join(publicDir, 'icons/icon-maskable-512.png'))).toEqual({ width: 512, height: 512 });
    expect(readPngDimensions(path.join(publicDir, 'icons/app-icon.png'))).toEqual({ width: 512, height: 512 });
    expect(readPngDimensions(path.join(publicDir, 'icons/app-icon-1024.png'))).toEqual({ width: 1024, height: 1024 });

    const manifest = JSON.parse(fs.readFileSync(path.join(publicDir, 'manifest.webmanifest'), 'utf8'));
    const purposes = manifest.icons.map((i) => i.purpose);
    expect(purposes).toContain('any');
    expect(purposes).toContain('maskable');
    expect(purposes).not.toContain('any maskable');
  });

  it('includes valid legal pages, native Capacitor config & .well-known deep-link templates', () => {
    const rootDir = process.cwd();
    const publicDir = path.join(rootDir, 'public');

    const cap = JSON.parse(fs.readFileSync(path.join(rootDir, 'capacitor.config.json'), 'utf8'));
    expect(cap.appId).toBe('com.fitatelier.app');
    expect(cap.ios?.handleApplicationURL).toBe(true);

    const assetLinks = JSON.parse(fs.readFileSync(path.join(publicDir, '.well-known/assetlinks.json'), 'utf8'));
    expect(assetLinks[0]?.target?.package_name).toBe('com.fitatelier.app');

    const aasa = JSON.parse(fs.readFileSync(path.join(publicDir, '.well-known/apple-app-site-association'), 'utf8'));
    expect(aasa.applinks?.details?.[0]?.appID).toContain('com.fitatelier.app');

    expect(fs.existsSync(path.join(publicDir, 'gizlilik.html'))).toBe(true);
    expect(fs.existsSync(path.join(publicDir, 'kosullar.html'))).toBe(true);
  });

  it('allows permanent in-app account deletion for local/guest users per App Store 5.1.1(v)', async () => {
    localStorage.clear();
    const localUser = continueAsLocalUser();
    expect(getAuthState().user?.id).toBe(localUser.id);

    await activateFamilyPlan(localUser, 'Test');
    expect(localStorage.getItem('fit-family-registry-v1')).toBeTruthy();

    await deleteAccount();
    expect(getAuthState().user).toBeNull();
    expect(localStorage.getItem('fit-local-user-v1')).toBeNull();
    expect(localStorage.getItem('fit-ai-membership-v1')).toBeNull();
  });
});

describe('Daily Quests & Full-Sweep Combo Engine', () => {
  it('builds 5 core quests, unlocks +100 XP combo only when all 5 finish, and raises gamification XP without double-counting', async () => {
    localStorage.clear();
    const {
      buildDailyQuests,
      toggleQuestCompletion,
      syncDayQuestExtraXp,
      getStoredQuestExtraXp,
      FULL_SWEEP_COMBO_XP
    } = await import('../dailyQuests.js');
    const { calculateGamification } = await import('../streaks.js');

    const dayIso = '2026-11-14';
    const baseSummary = buildDailyQuests({
      day: dayIso,
      entries: { workout: [], checkin: [], meal: [] },
      target: { protein: 140, water: 2500 },
      totals: { protein: 0, calories: 0 },
      water: 0
    });

    expect(baseSummary.coreTotal).toBe(5);
    expect(baseSummary.coreCompleted).toBe(0);
    expect(baseSummary.comboUnlocked).toBe(false);
    expect(baseSummary.earnedXp).toBe(0);
    expect(baseSummary.possibleXp).toBe(120 + 80 + 60 + 40 + 45 + FULL_SWEEP_COMBO_XP);

    // 4/5 core done -> combo must stay locked
    toggleQuestCompletion(dayIso, 'recovery');
    const partialSummary = buildDailyQuests({
      day: dayIso,
      entries: {
        workout: [{ id: 'w1', day: dayIso }],
        checkin: [{ id: 'c1', day: dayIso }],
        meal: [{ id: 'm1', day: dayIso }]
      },
      target: { protein: 140, water: 2500 },
      totals: { protein: 130, calories: 1900 },
      water: 1500
    });
    expect(partialSummary.coreCompleted).toBe(4);
    expect(partialSummary.comboUnlocked).toBe(false);

    // 5/5 core done -> combo unlocks (+100 XP)
    const fullSummary = buildDailyQuests({
      day: dayIso,
      entries: {
        workout: [{ id: 'w1', day: dayIso }],
        checkin: [{ id: 'c1', day: dayIso }],
        meal: [{ id: 'm1', day: dayIso }]
      },
      target: { protein: 140, water: 2500 },
      totals: { protein: 130, calories: 1900 },
      water: 2500
    });
    expect(fullSummary.coreCompleted).toBe(5);
    expect(fullSummary.comboUnlocked).toBe(true);
    expect(fullSummary.earnedXp).toBe(120 + 80 + 60 + 40 + 45 + 100);
    expect(fullSummary.expectedExtraXp).toBe(35 + 45 + 100);

    syncDayQuestExtraXp(dayIso, fullSummary);
    expect(getStoredQuestExtraXp()).toBe(180);

    const gami = calculateGamification(
      {
        workout: [{ id: 'w1', day: dayIso }],
        checkin: [{ id: 'c1', day: dayIso }],
        meal: [{ id: 'm1', day: dayIso, payload: { protein: 130 } }]
      },
      { protein: 140 }
    );
    // Workout(120) + Checkin(40) + Protein(60) + ActiveDay(25) + QuestExtra(180) = 425 XP
    expect(gami.xp).toBe(120 + 40 + 60 + 25 + 180);
  });

  it('supports adding, toggling, removing custom daily quests and enforces max-6 limit', async () => {
    localStorage.clear();
    const {
      addCustomDailyQuest,
      toggleQuestCompletion,
      removeCustomDailyQuest,
      getDayQuestState,
      getStoredQuestExtraXp
    } = await import('../dailyQuests.js');

    const dayIso = '2026-11-14';
    expect(() => addCustomDailyQuest(dayIso, '   ')).toThrow();

    for (let i = 1; i <= 6; i += 1) {
      addCustomDailyQuest(dayIso, `Özel Görev ${i}`);
    }
    expect(() => addCustomDailyQuest(dayIso, 'Yedinci Görev')).toThrow();

    const stateAfterAdd = getDayQuestState(dayIso);
    expect(stateAfterAdd.customTasks).toHaveLength(6);

    const firstId = stateAfterAdd.customTasks[0].id;
    toggleQuestCompletion(dayIso, firstId);
    expect(getStoredQuestExtraXp()).toBe(30);

    removeCustomDailyQuest(dayIso, firstId);
    expect(getDayQuestState(dayIso).customTasks).toHaveLength(5);
    expect(getStoredQuestExtraXp()).toBe(0);
  });

  it('localizes Daily Quests & header.aiEnergy cleanly without duplicate colons across all 4 languages', async () => {
    const { translate } = await import('../i18n.js');
    const { buildDailyQuests, getCustomQuestPresets } = await import('../dailyQuests.js');

    for (const lang of ['tr', 'en', 'de', 'es']) {
      const energyLabel = translate('header.aiEnergy', {}, lang);
      expect(energyLabel.trim().endsWith(':')).toBe(false);
      expect(translate('quests.eyebrow', {}, lang)).not.toBe('quests.eyebrow');
      const presets = getCustomQuestPresets((k, v) => translate(k, v, lang));
      expect(presets).toHaveLength(4);
      expect(presets.every((p) => !p.startsWith('quests.'))).toBe(true);
    }

    const enSummary = buildDailyQuests({
      day: '2026-11-14',
      target: { protein: 150, water: 3000 },
      totals: { protein: 0 },
      water: 0,
      t: (k, v) => translate(k, v, 'en')
    });
    expect(enSummary.quests[0].title).toBe('Complete Today’s Workout');
    expect(enSummary.quests[1].title).toContain('Hit Protein Goal');
    expect(enSummary.quests[2].title).toContain('Hydration Target');
  });

  it('merges multi-device Daily Quests cloud snapshots losslessly (two-way sync safety)', async () => {
    const { mergeDailyQuestDays } = await import('../dailyQuests.js');

    const localDays = {
      '2026-11-14': {
        manualDoneIds: ['recovery'],
        customTasks: [{ id: 'cq_a', title: '10.000 Adım', xp: 30, done: true }],
        extraXp: 45
      }
    };
    const cloudDays = {
      '2026-11-14': {
        manualDoneIds: [],
        customTasks: [
          { id: 'cq_a', title: '10.000 Adım', xp: 30, done: false },
          { id: 'cq_b', title: '15 dk Kardiyo', xp: 30, done: true }
        ],
        extraXp: 35
      },
      '2026-11-13': {
        manualDoneIds: ['recovery'],
        customTasks: [],
        extraXp: 180
      }
    };

    const merged = mergeDailyQuestDays(localDays, cloudDays);
    expect(merged['2026-11-14'].manualDoneIds).toContain('recovery');
    expect(merged['2026-11-14'].customTasks).toHaveLength(2);
    expect(merged['2026-11-14'].customTasks.find((t) => t.id === 'cq_a').done).toBe(true);
    expect(merged['2026-11-14'].extraXp).toBe(45);
    expect(merged['2026-11-13'].extraXp).toBe(180);
  });
});

describe('Personal Nutrition Plan, Daily/Weekly Tracking & Gym Buddy Sharing', () => {
  beforeEach(() => {
    localStorage.clear();
    setQuotaUserScope(null);
  });

  it('computes biometric nutrition targets from onboarding profile height, weight & goal', async () => {
    const { resolveNutritionBiometrics } = await import('../nutritionPlan.js');

    const cutBio = resolveNutritionBiometrics({
      height: 180,
      weight: 85,
      age: 28,
      sex: 'male',
      activity: 'medium',
      goal: 'cut'
    });
    const bulkBio = resolveNutritionBiometrics({
      height: 180,
      weight: 85,
      age: 28,
      sex: 'male',
      activity: 'medium',
      goal: 'gain'
    });

    expect(cutBio.height).toBe(180);
    expect(cutBio.weight).toBe(85);
    expect(cutBio.calories).toBeLessThan(bulkBio.calories);
    expect(cutBio.protein).toBeGreaterThanOrEqual(160);
    expect(cutBio.carbs).toBeGreaterThanOrEqual(50);
  });

  it('builds a custom nutrition program honoring user requests, exclusions & meal counts', async () => {
    const { buildLocalNutritionPlan } = await import('../nutritionPlan.js');

    const plan = buildLocalNutritionPlan({
      profile: { height: 182, weight: 80, age: 25, sex: 'male', goal: 'recomp' },
      preferenceText: 'Sabah yumurta yemem, tavuksuz ve pratik olsun',
      style: 'quick',
      mealCount: 4,
      exclusions: ['Yumurta yok', 'Tavuk yok']
    });

    expect(plan.meals).toHaveLength(4);
    expect(plan.shareWithBuddy).toBe(false); // gizlilik: varsayılan kapalı
    expect(plan.targets.calories).toBeGreaterThan(1500);
    expect(plan.targets.protein).toBeGreaterThan(100);

    const joinedTitles = plan.meals.map((m) => `${m.title} ${m.items.join(' ')}`.toLowerCase()).join(' ');
    expect(joinedTitles).not.toContain('tavuk');
    expect(joinedTitles).not.toContain('yumurta');

    const fastingPlan = buildLocalNutritionPlan({
      profile: { height: 175, weight: 72, goal: 'cut' },
      preferenceText: '16:8 oruç yapıyorum',
      style: 'turkish',
      mealCount: 2,
      exclusions: []
    });
    expect(fastingPlan.meals).toHaveLength(2);
  });

  it('tracks daily meal plan adherence, swaps alternatives and summarizes last 7 days', async () => {
    const {
      buildLocalNutritionPlan,
      computeDayNutritionTracking,
      computeWeeklyNutritionTracking,
      swapProgramMealSlot
    } = await import('../nutritionPlan.js');

    const plan = buildLocalNutritionPlan({
      profile: { height: 180, weight: 78, goal: 'recomp' },
      style: 'turkish',
      mealCount: 3
    });

    const firstSlot = plan.meals[0];
    const originalTitle = firstSlot.title;
    if (firstSlot.alternatives?.length) {
      const swapped = swapProgramMealSlot(plan, firstSlot.slotId, 0);
      expect(swapped.meals[0].title).not.toBe(originalTitle);
    }

    const dayIso = today();
    const mealsLogged = plan.meals.map((m) => ({
      id: `m_${m.slotId}`,
      day: dayIso,
      payload: {
        category: m.category,
        name: m.title,
        calories: m.calories,
        protein: m.protein,
        carbs: m.carbs,
        fat: m.fat,
        planSlotId: m.slotId
      }
    }));

    const dayTrack = computeDayNutritionTracking(plan, mealsLogged, dayIso);
    expect(dayTrack.doneSlots).toBe(3);
    expect(dayTrack.adherencePct).toBeGreaterThanOrEqual(90);

    const weekTrack = computeWeeklyNutritionTracking(plan, mealsLogged, dayIso);
    expect(weekTrack.days).toHaveLength(7);
    expect(weekTrack.trackedDaysCount).toBe(1);
    expect(weekTrack.hitDaysCount).toBe(1);
  });

  it('publishes nutrition program & tracking snapshot so Gym Buddy accounts can view it', async () => {
    const { buildLocalNutritionPlan, buildNutritionBuddySnapshot } = await import('../nutritionPlan.js');

    const captain = { id: 'local_cap_nut', email: 'cap@fit.local', isLocal: true };
    const buddy = { id: 'local_bud_nut', email: 'bud@fit.local', isLocal: true };

    setQuotaUserScope(captain.id);
    const created = await activateFamilyPlan(captain, 'Eren');
    const code = created.group.inviteCode;

    const plan = buildLocalNutritionPlan({
      profile: { name: 'Eren', height: 180, weight: 78, goal: 'recomp' },
      preferenceText: 'Tavuk ve bulgur ağırlıklı',
      mealCount: 4
    });

    const dayIso = today();
    const entries = {
      meal: [
        {
          id: 'meal_1',
          day: dayIso,
          payload: {
            category: plan.meals[0].category,
            name: plan.meals[0].title,
            calories: plan.meals[0].calories,
            protein: plan.meals[0].protein,
            planSlotId: plan.meals[0].slotId
          }
        }
      ],
      habit: [{ day: dayIso, payload: { water: 1500 } }]
    };

    const snapshot = buildNutritionBuddySnapshot(plan, entries, { name: 'Eren', height: 180, weight: 78 }, {}, dayIso);
    expect(snapshot.hasProgram).toBe(true);
    expect(snapshot.meals).toHaveLength(4);
    expect(snapshot.today.doneSlots).toBe(1);

    await publishFamilyNutritionSnapshot(captain, snapshot);

    setQuotaUserScope(buddy.id);
    const joined = await joinFamilyByCode(buddy, code, 'Burak');
    const captainRow = joined.group.members.find((m) => m.userId === captain.id);

    expect(captainRow).toBeTruthy();
    expect(captainRow.nutritionSnapshot).toBeTruthy();
    expect(captainRow.nutritionSnapshot.programName).toBe(plan.name);
    expect(captainRow.nutritionSnapshot.today.calories).toBe(plan.meals[0].calories);
    expect(captainRow.nutritionSnapshot.meals[0].status).toBe('done');
  });

  it('encodes/decodes FIT-NUT codes & URLs for zero-SQL Gym Buddy sharing and respects bread/supplement exclusions', async () => {
    const {
      buildLocalNutritionPlan,
      buildNutritionBuddySnapshot,
      encodeNutritionShareCode,
      decodeNutritionShareCode,
      buildNutritionShareUrl
    } = await import('../nutritionPlan.js');

    const plan = buildLocalNutritionPlan({
      profile: { name: 'Çağrı', height: 179, weight: 82, age: 27, sex: 'male', goal: 'cut' },
      preferenceText: 'Ekmek yok, protein tozu yok, menemen severim',
      exclusions: ['Ekmek yok', 'Protein tozu yok'],
      mealCount: 4
    });

    const combinedText = plan.meals
      .map((m) => `${m.title} ${(m.items || []).join(' ')}`)
      .join(' ')
      .toLocaleLowerCase('tr-TR');
    expect(combinedText).not.toContain('ekmek');
    expect(combinedText).not.toContain('protein tozu');
    expect(combinedText).not.toContain('whey');

    const dayIso = today();
    const entries = {
      meal: [
        {
          id: 'meal_share_1',
          day: dayIso,
          payload: {
            category: plan.meals[0].category,
            name: plan.meals[0].title,
            calories: plan.meals[0].calories,
            protein: plan.meals[0].protein,
            planSlotId: plan.meals[0].slotId
          }
        }
      ],
      habit: []
    };

    const snapshot = buildNutritionBuddySnapshot(plan, entries, { name: 'Çağrı' }, {}, dayIso);
    const code = encodeNutritionShareCode(snapshot);
    expect(code.startsWith('FIT-NUT:')).toBe(true);

    const decodedFromCode = decodeNutritionShareCode(code);
    expect(decodedFromCode).toBeTruthy();
    expect(decodedFromCode.userName).toBe('Çağrı');
    expect(decodedFromCode.programName).toBe(plan.name);
    expect(decodedFromCode.meals).toHaveLength(4);
    expect(decodedFromCode.meals[0].status).toBe('done');

    const shareUrl = buildNutritionShareUrl(snapshot, 'https://fit.example');
    expect(shareUrl).toContain('?squad_nut=');
    const decodedFromUrl = decodeNutritionShareCode(shareUrl);
    expect(decodedFromUrl?.userName).toBe('Çağrı');
    expect(decodedFromUrl?.today.calories).toBe(plan.meals[0].calories);
  });

  it('clears local session completely on deleteAccount() (App Store 5.1.1v)', async () => {
    const { continueAsLocalUser, deleteAccount, getAuthState } = await import('../supabase.js');
    const u = continueAsLocalUser('Silinecek Sporcu');
    expect(u?.isLocal).toBe(true);
    expect(localStorage.getItem('fit-local-session-user')).toBeTruthy();

    await deleteAccount();
    expect(getAuthState().user).toBeNull();
    expect(localStorage.getItem('fit-local-session-user')).toBeNull();
  });

  it('uses remote PRODUCTION_ORIGIN for AI API URL when running inside native Capacitor', async () => {
    const { Capacitor } = await import('@capacitor/core');
    const { getApiUrl, PRODUCTION_ORIGIN } = await import('../api.js');
    const origIsNative = Capacitor.isNativePlatform;
    try {
      Capacitor.isNativePlatform = () => true;
      expect(getApiUrl()).toBe(`${PRODUCTION_ORIGIN}/.netlify/functions/fit-coach`);
    } finally {
      Capacitor.isNativePlatform = origIsNative;
    }
  });

  it('renders core UI views & studio components without runtime errors', async () => {
    const React = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { default: AuthScreen } = await import('../../components/AuthScreen.jsx');
    const { default: HeroWorkoutCard } = await import('../../components/HeroWorkoutCard.jsx');
    const { default: DailyTelemetryCard } = await import('../../components/DailyTelemetryCard.jsx');
    const { default: NutritionPlanStudio } = await import('../../components/NutritionPlanStudio.jsx');
    const { default: GymBuddyStudio } = await import('../../components/GymBuddyStudio.jsx');
    const { default: SubscriptionModal } = await import('../../components/SubscriptionModal.jsx');
    const { default: LegalModal } = await import('../../components/LegalModal.jsx');
    const { default: SettingsView } = await import('../../views/SettingsView.jsx');
    const { buildLocalNutritionPlan, saveNutritionProgram } = await import('../nutritionPlan.js');

    const profile = { name: 'Eren', height: 180, weight: 78, age: 26, sex: 'male', goal: 'recomp', training: 'home' };
    const plan = buildLocalNutritionPlan({ profile, preferenceText: 'Tavuk ve yoğurt', mealCount: 4 });
    saveNutritionProgram(plan);

    const dayIso = today();
    const entries = { workout: [], meal: [], habit: [], weight: [], checkin: [] };
    const target = { calories: 2350, protein: 155, carbs: 240, fat: 70, water: 2730 };
    const totals = { calories: 520, protein: 40, carbs: 45, fat: 16 };

    expect(renderToStaticMarkup(React.createElement(AuthScreen))).toContain('FIT');
    expect(
      renderToStaticMarkup(
        React.createElement(HeroWorkoutCard, {
          day: dayIso,
          entries,
          profile,
          target,
          totals,
          water: 1000,
          plan: null,
          isRest: false,
          workoutDone: false,
          doneToday: [],
          onStartWorkout: () => {},
          onNavigate: () => {}
        })
      )
    ).not.toContain('sub.todaySession');

    const telemetryHtml = renderToStaticMarkup(
      React.createElement(DailyTelemetryCard, {
        day: dayIso,
        entries,
        profile,
        target,
        totals,
        targetCalories: 2350,
        targetProtein: 155,
        water: 1000,
        targetWater: 2730,
        onNavigate: () => {}
      })
    );
    expect(telemetryHtml).toContain('Yedim');

    const nutHtml = renderToStaticMarkup(
      React.createElement(NutritionPlanStudio, {
        day: dayIso,
        profile,
        entries,
        target,
        totals,
        onAddMeal: () => {}
      })
    );
    expect(nutHtml).toContain(plan.name);

    const buddyHtml = renderToStaticMarkup(
      React.createElement(GymBuddyStudio, {
        profile,
        entries,
        target,
        onNavigate: () => {}
      })
    );
    expect(buddyHtml).toContain('FIT-NUT');

    expect(renderToStaticMarkup(React.createElement(SubscriptionModal, { onClose: () => {} }))).toContain('Aile');
    expect(renderToStaticMarkup(React.createElement(LegalModal, { type: 'privacy', onClose: () => {} }))).toContain('KVKK');
    expect(
      renderToStaticMarkup(
        React.createElement(SettingsView, {
          profile,
          onSaveProfile: () => {},
          installed: false,
          setMessage: () => {}
        })
      )
    ).toContain('Tüm Profil Bilgilerini Kaydet');
  });

  it('has pre-configured native Android and iOS Capacitor projects, permissions, deep-links & icons', async () => {
    const fs = await import('fs');
    const path = await import('path');
    const root = process.cwd();

    const androidManifest = fs.readFileSync(
      path.join(root, 'android/app/src/main/AndroidManifest.xml'),
      'utf8'
    );
    expect(androidManifest).toContain('android.permission.CAMERA');
    expect(androidManifest).toContain('android.permission.POST_NOTIFICATIONS');
    expect(androidManifest).toContain('android:scheme="com.fitatelier.app"');

    const iosPlist = fs.readFileSync(path.join(root, 'ios/App/App/Info.plist'), 'utf8');
    expect(iosPlist).toContain('NSCameraUsageDescription');
    expect(iosPlist).toContain('NSPhotoLibraryUsageDescription');
    expect(iosPlist).toContain('ITSAppUsesNonExemptEncryption');
    expect(iosPlist).toContain('com.fitatelier.app');

    const iosIcon = fs.readFileSync(
      path.join(root, 'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png')
    );
    expect(iosIcon.readUInt32BE(16)).toBe(1024);
    expect(iosIcon.readUInt32BE(20)).toBe(1024);
    expect(iosIcon[25]).toBe(2); // RGB without alpha channel
  });
});
