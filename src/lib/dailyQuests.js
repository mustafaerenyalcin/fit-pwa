/**
 * Günlük Görevler (Daily Quests), Tam Gün Kombosu (+100 XP) ve Özel Görev Motoru
 * Kullanıcının gerçek antrenman, protein, hidrasyon, check-in ve günlük alışkanlık
 * verilerini birleştirir; yerel kasa + Supabase `fit_data` ayar senkronu ile cihazlar arası taşınır.
 */

import { today } from './calculations.js';
import { translate } from './i18n.js';
import { getSetting, setSetting, subscribe } from './store.js';
import { scheduleSync } from './supabase.js';

const QUESTS_STORAGE_KEY = 'fit-daily-quests-v1';
const ACTIVE_USER_KEY = 'fit-active-user-id';
const MAX_CUSTOM_PER_DAY = 6;
const CUSTOM_QUEST_XP = 30;
export const FULL_SWEEP_COMBO_XP = 100;

export const CUSTOM_QUEST_PRESETS = [
  '10.000 Adım Tamamla',
  '15 dk Kardiyo / Koşu',
  '10 dk Foam Roller & Esneme',
  'Şekersiz / Temiz Gün'
];

export function getCustomQuestPresets(t = translate) {
  return [
    t('quests.preset1'),
    t('quests.preset2'),
    t('quests.preset3'),
    t('quests.preset4')
  ];
}

let isApplyingCloudMerge = false;
let cloudSubInitialized = false;

function getStorageKey() {
  if (typeof window === 'undefined') return QUESTS_STORAGE_KEY;
  try {
    const uid = localStorage.getItem(ACTIVE_USER_KEY);
    if (uid && uid !== 'default') {
      return `${QUESTS_STORAGE_KEY}:${uid}`;
    }
  } catch {}
  return QUESTS_STORAGE_KEY;
}

export function notifyQuestsChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('fit-quests-changed'));
  }
}

function pruneOldDays(days = {}) {
  const next = { ...days };
  const dayKeys = Object.keys(next).sort();
  if (dayKeys.length > 30) {
    for (const oldKey of dayKeys.slice(0, dayKeys.length - 30)) {
      delete next[oldKey];
    }
  }
  return next;
}

/**
 * Yerel ve buluttan gelen günlük görev günlüklerini kayıpsız birleştirir.
 */
export function mergeDailyQuestDays(localDays = {}, cloudDays = {}) {
  const keys = new Set([...Object.keys(localDays || {}), ...Object.keys(cloudDays || {})]);
  const merged = {};
  for (const dayKey of keys) {
    const loc = localDays?.[dayKey];
    const cld = cloudDays?.[dayKey];
    if (!loc && !cld) continue;
    const manualSet = new Set([
      ...(Array.isArray(loc?.manualDoneIds) ? loc.manualDoneIds : []),
      ...(Array.isArray(cld?.manualDoneIds) ? cld.manualDoneIds : [])
    ]);
    const taskMap = new Map();
    for (const item of Array.isArray(cld?.customTasks) ? cld.customTasks : []) {
      if (item?.id) taskMap.set(item.id, { ...item });
    }
    for (const item of Array.isArray(loc?.customTasks) ? loc.customTasks : []) {
      if (!item?.id) continue;
      const existing = taskMap.get(item.id);
      taskMap.set(item.id, existing ? { ...existing, ...item, done: Boolean(item.done || existing.done) } : { ...item });
    }
    merged[dayKey] = {
      manualDoneIds: Array.from(manualSet),
      customTasks: Array.from(taskMap.values()).slice(0, MAX_CUSTOM_PER_DAY),
      extraXp: Math.max(Number(loc?.extraXp) || 0, Number(cld?.extraXp) || 0)
    };
  }
  return pruneOldDays(merged);
}

function syncFromCloudStore() {
  if (typeof window === 'undefined' || isApplyingCloudMerge) return;
  try {
    const cloudDays = getSetting('dailyQuests');
    if (!cloudDays || typeof cloudDays !== 'object') return;
    const localRaw = localStorage.getItem(getStorageKey());
    const localParsed = localRaw ? JSON.parse(localRaw) : { days: {} };
    const localDays = localParsed && typeof localParsed.days === 'object' ? localParsed.days : {};
    const mergedDays = mergeDailyQuestDays(localDays, cloudDays);
    if (JSON.stringify(localDays) !== JSON.stringify(mergedDays)) {
      isApplyingCloudMerge = true;
      localStorage.setItem(getStorageKey(), JSON.stringify({ days: mergedDays }));
      notifyQuestsChanged();
      isApplyingCloudMerge = false;
    }
  } catch {
    isApplyingCloudMerge = false;
  }
}

export function initCloudQuestSync() {
  if (cloudSubInitialized || typeof window === 'undefined') return;
  cloudSubInitialized = true;
  subscribe(() => syncFromCloudStore());
  window.addEventListener('fit-sync-change', syncFromCloudStore);
  syncFromCloudStore();
}

function readAllQuestStore() {
  if (typeof window === 'undefined') return { days: {} };
  initCloudQuestSync();
  try {
    const raw = localStorage.getItem(getStorageKey());
    if (!raw) return { days: {} };
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed.days === 'object' ? parsed : { days: {} };
  } catch {
    return { days: {} };
  }
}

function writeAllQuestStore(store) {
  if (typeof window === 'undefined') return;
  const cleanStore = { days: pruneOldDays(store?.days || {}) };
  try {
    localStorage.setItem(getStorageKey(), JSON.stringify(cleanStore));
    if (!isApplyingCloudMerge) {
      isApplyingCloudMerge = true;
      setSetting('dailyQuests', cleanStore.days);
      isApplyingCloudMerge = false;
      scheduleSync();
    }
  } catch {
    isApplyingCloudMerge = false;
  }
  notifyQuestsChanged();
}

export function getDayQuestState(dayIso = today()) {
  const store = readAllQuestStore();
  const entry = store.days[dayIso];
  return {
    manualDoneIds: Array.isArray(entry?.manualDoneIds) ? entry.manualDoneIds : [],
    customTasks: Array.isArray(entry?.customTasks) ? entry.customTasks : [],
    extraXp: Number(entry?.extraXp) || 0
  };
}

function updateDayQuestState(dayIso, updater) {
  const store = readAllQuestStore();
  const prev = getDayQuestState(dayIso);
  const next = updater(prev);
  store.days[dayIso] = {
    manualDoneIds: next.manualDoneIds || [],
    customTasks: next.customTasks || [],
    extraXp: Number(next.extraXp) || 0
  };
  writeAllQuestStore(store);
  return store.days[dayIso];
}

/**
 * Antrenman/protein/check-in dışındaki manuel görev, tam gün kombosu (+100)
 * ve özel görevlerden kazanılan ek XP toplamını döner (streaks.js ile çift sayım olmaz).
 */
export function getStoredQuestExtraXp() {
  const store = readAllQuestStore();
  return Object.values(store.days || {}).reduce((sum, d) => {
    const customEarned = Array.isArray(d?.customTasks)
      ? d.customTasks.filter((t) => t.done).length * CUSTOM_QUEST_XP
      : 0;
    return sum + (Number(d?.extraXp) || 0) + customEarned;
  }, 0);
}

/**
 * Verilen günün mevcut metriklerine göre tüm çekirdek + özel görev durumunu hesaplar.
 */
export function buildDailyQuests({
  day = today(),
  entries = {},
  target = {},
  totals = { calories: 0, protein: 0 },
  water = 0,
  dayState = null,
  plan = null,
  t = translate
} = {}) {
  const state = dayState || getDayQuestState(day);
  const workouts = Array.isArray(entries.workout) ? entries.workout : [];
  const checkins = Array.isArray(entries.checkin) ? entries.checkin : [];
  const supplements = Array.isArray(entries.supplement) ? entries.supplement : [];
  const habits = Array.isArray(entries.habit) ? entries.habit : [];

  const targetProtein = Math.max(60, Number(target.protein) || 140);
  const targetWater = Math.max(1500, Number(target.water) || 2500);
  const currentProtein = Math.round(Number(totals.protein) || 0);
  const currentWater = Math.round(Number(water) || 0);

  const workoutDone = workouts.some((w) => w.day === day);
  const proteinDone = currentProtein >= targetProtein * 0.9;
  const waterDone = currentWater >= targetWater;
  const checkinDone =
    checkins.some((c) => c.day === day) ||
    habits.some((h) => h.day === day && Number(h.payload?.sleep) >= 7);
  const hasSuppToday = supplements.some((s) => s.day === day);
  const recoveryDone = hasSuppToday || state.manualDoneIds.includes('recovery');

  const isRestDay = Boolean(plan?.rest);

  const coreQuests = [
    {
      id: 'workout',
      kind: 'auto',
      actionType: 'workout',
      title: isRestDay ? t('quests.workoutRestTitle') : t('quests.workoutTitle'),
      hint: workoutDone ? t('quests.workoutDoneHint') : plan?.name || t('quests.workoutPendingHint'),
      xp: 120,
      done: workoutDone,
      progressPct: workoutDone ? 100 : 0,
      ctaLabel: workoutDone ? t('quests.ctaDone') : t('quests.ctaStart')
    },
    {
      id: 'protein',
      kind: 'auto',
      actionType: 'nutrition',
      title: t('quests.proteinTitle', { grams: Math.round(targetProtein * 0.9) }),
      hint: t('quests.proteinHint', { current: currentProtein, target: targetProtein }),
      xp: 80,
      done: proteinDone,
      progressPct: Math.min(100, Math.round((currentProtein / (targetProtein * 0.9)) * 100)),
      ctaLabel: proteinDone ? t('quests.ctaDone') : t('quests.ctaAddMeal')
    },
    {
      id: 'water',
      kind: 'auto',
      actionType: 'water',
      title: t('quests.waterTitle', { liters: (targetWater / 1000).toFixed(1) }),
      hint: t('quests.waterHint', { current: currentWater, target: targetWater }),
      xp: 60,
      done: waterDone,
      progressPct: Math.min(100, Math.round((currentWater / targetWater) * 100)),
      ctaLabel: waterDone ? t('quests.ctaDone') : t('quests.ctaWater')
    },
    {
      id: 'checkin',
      kind: 'auto',
      actionType: 'checkin',
      title: t('quests.checkinTitle'),
      hint: checkinDone ? t('quests.checkinDoneHint') : t('quests.checkinPendingHint'),
      xp: 40,
      done: checkinDone,
      progressPct: checkinDone ? 100 : 0,
      ctaLabel: checkinDone ? t('quests.ctaDone') : t('quests.ctaCheckin')
    },
    {
      id: 'recovery',
      kind: 'toggle',
      actionType: 'toggle',
      title: t('quests.recoveryTitle'),
      hint: hasSuppToday ? t('quests.recoverySuppHint') : t('quests.recoveryTapHint'),
      xp: 45,
      done: recoveryDone,
      progressPct: recoveryDone ? 100 : 0,
      ctaLabel: recoveryDone ? t('quests.ctaDone') : t('quests.ctaConfirm')
    }
  ];

  const customQuests = state.customTasks.map((item) => ({
    id: item.id,
    kind: 'custom',
    actionType: 'toggle',
    title: item.title,
    hint: t('quests.customHint'),
    xp: CUSTOM_QUEST_XP,
    done: Boolean(item.done),
    progressPct: item.done ? 100 : 0
  }));

  const quests = [...coreQuests, ...customQuests];
  const coreCompleted = coreQuests.filter((q) => q.done).length;
  const comboUnlocked = coreCompleted === coreQuests.length;
  const totalCompleted = quests.filter((q) => q.done).length;
  const totalQuests = quests.length;

  const questEarnedXp = quests.reduce((sum, q) => sum + (q.done ? q.xp : 0), 0);
  const earnedXp = questEarnedXp + (comboUnlocked ? FULL_SWEEP_COMBO_XP : 0);
  const possibleXp = quests.reduce((sum, q) => sum + q.xp, 0) + FULL_SWEEP_COMBO_XP;

  return {
    quests,
    coreCompleted,
    coreTotal: coreQuests.length,
    totalCompleted,
    totalQuests,
    completionPct: totalQuests > 0 ? Math.round((totalCompleted / totalQuests) * 100) : 0,
    comboUnlocked,
    comboBonusXp: FULL_SWEEP_COMBO_XP,
    earnedXp,
    possibleXp,
    expectedExtraXp:
      (waterDone ? 35 : 0) +
      (recoveryDone ? 45 : 0) +
      (comboUnlocked ? FULL_SWEEP_COMBO_XP : 0)
  };
}

/**
 * Gün için ek XP anlık görüntüsünü senkronize eder (ör. su/combo tetiklenince streaks XP artar).
 */
export function syncDayQuestExtraXp(dayIso, summary) {
  if (!summary) return;
  const prev = getDayQuestState(dayIso);
  const targetExtra = Number(summary.expectedExtraXp) || 0;
  if (prev.extraXp !== targetExtra) {
    updateDayQuestState(dayIso, (s) => ({ ...s, extraXp: targetExtra }));
  }
}

export function toggleQuestCompletion(dayIso, questId) {
  return updateDayQuestState(dayIso, (prev) => {
    if (String(questId).startsWith('cq_')) {
      const customTasks = prev.customTasks.map((t) =>
        t.id === questId ? { ...t, done: !t.done } : t
      );
      return { ...prev, customTasks };
    }
    const exists = prev.manualDoneIds.includes(questId);
    const manualDoneIds = exists
      ? prev.manualDoneIds.filter((id) => id !== questId)
      : [...prev.manualDoneIds, questId];
    return { ...prev, manualDoneIds };
  });
}

export function addCustomDailyQuest(dayIso, rawTitle, t = translate) {
  const title = String(rawTitle || '').trim().slice(0, 80);
  if (!title) throw new Error(t('quests.errEmpty'));
  const current = getDayQuestState(dayIso);
  if (current.customTasks.length >= MAX_CUSTOM_PER_DAY) {
    throw new Error(t('quests.errMax', { max: MAX_CUSTOM_PER_DAY }));
  }
  const newTask = {
    id: `cq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title,
    xp: CUSTOM_QUEST_XP,
    done: false
  };
  return updateDayQuestState(dayIso, (prev) => ({
    ...prev,
    customTasks: [...prev.customTasks, newTask]
  }));
}

export function removeCustomDailyQuest(dayIso, questId) {
  return updateDayQuestState(dayIso, (prev) => ({
    ...prev,
    customTasks: prev.customTasks.filter((t) => t.id !== questId)
  }));
}
