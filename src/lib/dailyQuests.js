/**
 * Günlük Görevler (Daily Quests), Tam Gün Kombosu (+100 XP) ve Özel Görev Motoru
 * Kullanıcının gerçek antrenman, protein, hidrasyon, check-in ve günlük alışkanlık
 * verilerini birleştirir; tüm veriler kullanıcıya özel yerel kasada saklanır.
 */

import { today } from './calculations.js';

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

function readAllQuestStore() {
  if (typeof window === 'undefined') return { days: {} };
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
  try {
    // Son 30 günden eski kayıtları buda
    const dayKeys = Object.keys(store.days || {}).sort();
    if (dayKeys.length > 30) {
      for (const oldKey of dayKeys.slice(0, dayKeys.length - 30)) {
        delete store.days[oldKey];
      }
    }
    localStorage.setItem(getStorageKey(), JSON.stringify(store));
  } catch {}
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
  plan = null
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
      title: isRestDay ? 'Aktif Dinlenme & Mobilite Tamamla' : 'Günün Antrenmanını Tamamla',
      hint: workoutDone ? 'Bugünkü seans kaydedildi' : plan?.name || 'Planlanan seansı başlat',
      xp: 120,
      done: workoutDone,
      progressPct: workoutDone ? 100 : 0,
      ctaLabel: workoutDone ? 'Tamamlandı' : 'Başlat'
    },
    {
      id: 'protein',
      kind: 'auto',
      actionType: 'nutrition',
      title: `Protein Hedefini Vur (${Math.round(targetProtein * 0.9)}g+)`,
      hint: `${currentProtein} / ${targetProtein} g protein`,
      xp: 80,
      done: proteinDone,
      progressPct: Math.min(100, Math.round((currentProtein / (targetProtein * 0.9)) * 100)),
      ctaLabel: proteinDone ? 'Tamamlandı' : 'Öğün Ekle'
    },
    {
      id: 'water',
      kind: 'auto',
      actionType: 'water',
      title: `Hidrasyon Hedefi (${(targetWater / 1000).toFixed(1)} L Su)`,
      hint: `${currentWater} / ${targetWater} ml`,
      xp: 60,
      done: waterDone,
      progressPct: Math.min(100, Math.round((currentWater / targetWater) * 100)),
      ctaLabel: waterDone ? 'Tamamlandı' : '+500 ml'
    },
    {
      id: 'checkin',
      kind: 'auto',
      actionType: 'checkin',
      title: 'Sabah Biyometri / Uyku Check-in',
      hint: checkinDone ? 'Toparlanma & uyku kaydedildi' : '20 sn check-in veya uyku gir',
      xp: 40,
      done: checkinDone,
      progressPct: checkinDone ? 100 : 0,
      ctaLabel: checkinDone ? 'Tamamlandı' : 'Check-in'
    },
    {
      id: 'recovery',
      kind: 'toggle',
      actionType: 'toggle',
      title: 'Kreatin 5g & 5 dk Mobilite Esneme',
      hint: hasSuppToday ? 'Takviye kaydı ile tamamlandı' : 'Tek dokunuşla onayla',
      xp: 45,
      done: recoveryDone,
      progressPct: recoveryDone ? 100 : 0,
      ctaLabel: recoveryDone ? 'Tamamlandı' : 'Onayla'
    }
  ];

  const customQuests = state.customTasks.map((item) => ({
    id: item.id,
    kind: 'custom',
    actionType: 'toggle',
    title: item.title,
    hint: 'Özel Günlük Görev',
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

export function addCustomDailyQuest(dayIso, rawTitle) {
  const title = String(rawTitle || '').trim().slice(0, 80);
  if (!title) throw new Error('Lütfen görev adını yazın.');
  const current = getDayQuestState(dayIso);
  if (current.customTasks.length >= MAX_CUSTOM_PER_DAY) {
    throw new Error(`Günde en fazla ${MAX_CUSTOM_PER_DAY} özel görev ekleyebilirsin.`);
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
