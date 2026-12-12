/**
 * Devam eden antrenmanın saf mantığı. Arayüz yalnızca bu fonksiyonların döndürdüğü
 * yeni nesneyi saklar; süre her zaman duvar saatinden hesaplanır.
 */
import { getSmartExerciseDefaults } from './exerciseStats.js';
import { resolveExerciseMedia } from './exerciseMedia.js';
import { getExerciseRecord, today } from './calculations.js';
import { scopedKey } from './store.js';

const KEY = 'fit-active-session-v2';
const MAX_AGE_MS = 12 * 60 * 60 * 1000;
export const SET_TYPES = ['normal', 'warmup', 'drop'];

const FALLBACK_MOVES = [
  ['Doorway Chest Stretch (Göğüs Açma)', '2x30 sn', 'Chest', 'Omuzları geriye aç.'],
  ['Glute Bridge (Kalça Köprüsü)', '2x15', 'Glutes', 'Tepe noktada kalçayı 1 sn sık.'],
  ['Forearm Plank', '2x30 sn', 'Core', 'Kalçayı düşürmeden karnı sıkı tut.']
];

/** Hareketin geçmişteki son setini bulur; hangi programda yapıldığı önemli değildir. */
function lastPerformance(workouts, name) {
  const record = getExerciseRecord(workouts, name);
  return record ? { kg: record.lastKg, reps: record.lastReps } : null;
}

export function createExercise(move, workouts = []) {
  const name = move.name || move[0];
  const prev = lastPerformance(workouts, name);
  const defaults = getSmartExerciseDefaults(move, prev, resolveExerciseMedia(name).equipmentTr);
  return {
    name,
    targetReps: move.sets || move[1] || '',
    muscle: move.muscle || move[2] || '',
    tip: move.tip || move[3] || '',
    alternatives: move.alternatives || [],
    isTimeBased: defaults.isTimeBased,
    isDoubleDumbbell: false,
    previous: prev,
    sets: Array.from({ length: defaults.sets }, () => ({
      type: 'normal',
      kg: String(defaults.kg),
      reps: String(defaults.reps),
      done: false
    }))
  };
}

export const DEFAULT_PLAN_NAME = 'Esneme ve toparlanma';

/** day: kaydın yazılacağı gün; kullanıcı antrenman sırasında başka güne baksa da değişmez */
export function createSession(plan, workouts = [], now = Date.now(), day = today()) {
  const moves = plan?.moves?.length ? plan.moves : FALLBACK_MOVES;
  return {
    planName: plan?.name || DEFAULT_PLAN_NAME,
    day,
    startedAt: now,
    pausedAt: null,
    pausedMs: 0,
    exercises: moves.map((m) => createExercise(m, workouts)),
    note: ''
  };
}

export const elapsedSeconds = (s, now = Date.now()) =>
  Math.max(0, Math.floor(((s.pausedAt ?? now) - s.startedAt - s.pausedMs) / 1000));

export const togglePause = (s, now = Date.now()) =>
  s.pausedAt ? { ...s, pausedMs: s.pausedMs + now - s.pausedAt, pausedAt: null } : { ...s, pausedAt: now };

const mapExercise = (s, i, fn) => ({ ...s, exercises: s.exercises.map((ex, j) => (j === i ? fn(ex) : ex)) });

/** İlk set değişince, kullanıcının elle ayırmadığı ve henüz yapılmamış setler de aynı değeri alır. */
export const updateSet = (s, exIdx, setIdx, field, value) =>
  mapExercise(s, exIdx, (ex) => {
    const first = ex.sets[0][field];
    return {
      ...ex,
      sets: ex.sets.map((set, i) => {
        const follows = setIdx === 0 && field !== 'type' && !set.done && set.type === 'normal' && set[field] === first;
        return i === setIdx || follows ? { ...set, [field]: value } : set;
      })
    };
  });

export const toggleSet = (s, exIdx, setIdx) =>
  mapExercise(s, exIdx, (ex) => ({ ...ex, sets: ex.sets.map((set, i) => (i === setIdx ? { ...set, done: !set.done } : set)) }));

export const addSet = (s, exIdx) =>
  mapExercise(s, exIdx, (ex) => ({ ...ex, sets: [...ex.sets, { ...ex.sets[ex.sets.length - 1], type: 'normal', done: false }] }));

export const removeLastSet = (s, exIdx) =>
  mapExercise(s, exIdx, (ex) => (ex.sets.length > 1 ? { ...ex, sets: ex.sets.slice(0, -1) } : ex));

export const toggleDouble = (s, exIdx) => mapExercise(s, exIdx, (ex) => ({ ...ex, isDoubleDumbbell: !ex.isDoubleDumbbell }));

/** Çalışma kilosunun yarısı ve dörtte üçüyle iki ısınma seti ekler. */
export const addWarmup = (s, exIdx) =>
  mapExercise(s, exIdx, (ex) => {
    const kg = Number(ex.sets.find((x) => x.type === 'normal')?.kg) || 0;
    const warm = (ratio, reps) => ({ type: 'warmup', kg: String(Math.round((kg * ratio) / 2.5) * 2.5), reps: String(reps), done: false });
    return { ...ex, sets: [warm(0.5, 10), warm(0.75, 5), ...ex.sets.filter((x) => x.type !== 'warmup')] };
  });

/** Hareketi alternatifiyle değiştirir; eskisi alternatif olarak kalır. */
export const swapExercise = (s, exIdx, name, workouts = []) =>
  mapExercise(s, exIdx, (ex) =>
    createExercise(
      {
        name,
        sets: ex.targetReps,
        muscle: ex.muscle,
        alternatives: [ex.name, ...ex.alternatives.filter((a) => a !== name)]
      },
      workouts
    )
  );

const doneSets = (ex) => ex.sets.filter((x) => x.done && x.type !== 'warmup');

export function sessionStats(s) {
  let volume = 0;
  let done = 0;
  let total = 0;
  for (const ex of s.exercises) {
    total += ex.sets.length;
    done += ex.sets.filter((x) => x.done).length;
    for (const set of doneSets(ex)) volume += (Number(set.kg) || 0) * (ex.isDoubleDumbbell ? 2 : 1) * (Number(set.reps) || 0);
  }
  return { volume: Math.round(volume), done, total };
}

/** Yalnızca tamamlandı işaretlenen setlerden, hareket başına en iyi seti döndürür. */
export function sessionResults(s) {
  const out = [];
  for (const ex of s.exercises) {
    const sets = doneSets(ex);
    if (!sets.length) continue;
    const best = sets.reduce((a, b) =>
      Number(b.kg) > Number(a.kg) || (Number(b.kg) === Number(a.kg) && Number(b.reps) > Number(a.reps)) ? b : a
    );
    out.push({ name: ex.name, kg: Number(best.kg) || 0, reps: Number(best.reps) || 0, sets: sets.length, ...(ex.isTimeBased ? { unit: 'sn' } : {}) });
  }
  return out;
}

/** Daha önce yapılmış hareketlerde kırılan ağırlık rekorları */
export function sessionRecords(s, workouts = []) {
  return sessionResults(s).filter((r) => {
    const record = getExerciseRecord(workouts, r.name);
    return record?.bestKg > 0 && r.kg > record.bestKg;
  });
}

/** Geçmişe yazılacak kayıt */
export function toWorkoutEntry(s, now = Date.now()) {
  return {
    name: s.planName,
    durationSeconds: elapsedSeconds(s, now),
    sets: Object.fromEntries(sessionResults(s).map(({ name, ...rest }) => [name, rest])),
    totalVolume: sessionStats(s).volume,
    note: s.note.trim()
  };
}

/** Plan adı ne olursa olsun yarım kalan antrenman */
export function loadDraft(now = Date.now()) {
  try {
    const saved = JSON.parse(localStorage.getItem(scopedKey(KEY)) || 'null');
    if (now - saved.savedAt < MAX_AGE_MS && saved.exercises?.length) return saved;
  } catch {}
  return null;
}

export function loadSession(planName = DEFAULT_PLAN_NAME, now = Date.now()) {
  const draft = loadDraft(now);
  return draft?.planName === planName ? draft : null;
}

export function saveSession(s, now = Date.now()) {
  try {
    localStorage.setItem(scopedKey(KEY), JSON.stringify({ ...s, savedAt: now }));
  } catch {}
}

export function clearSession() {
  try {
    localStorage.removeItem(scopedKey(KEY));
    localStorage.removeItem('fit-active-session-v1');
  } catch {}
}
