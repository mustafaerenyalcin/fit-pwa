/**
 * Disiplin paneli için saf hesaplar: yolculuk günü, haftalık şerit,
 * hacim karşılaştırması ve ilerleme yorumu. React'ten bağımsız, test edilebilir.
 */
import { calculateWorkoutVolume } from './exerciseStats.js';

const toIso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const shiftIso = (iso, delta) => {
  const d = new Date(iso + 'T12:00:00');
  d.setDate(d.getDate() + delta);
  return toIso(d);
};

const daysBetween = (a, b) =>
  Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000);

const ACTIVITY_CATS = ['workout', 'meal', 'checkin', 'habit', 'weight'];

function volumeInRange(workouts, from, to) {
  let total = 0;
  let count = 0;
  for (const w of workouts) {
    if (!w?.day || w.day < from || w.day > to) continue;
    total += calculateWorkoutVolume(w.payload?.sets || {});
    count += 1;
  }
  return { total, count };
}

/**
 * @param {object} entries  { workout, meal, checkin, habit, weight } dizileri
 * @param {object} opts     { day: seçili gün ISO, todayIso: bugünün ISO'su, target, weeklyGoal }
 */
export function computeDiscipline(entries = {}, opts = {}) {
  const todayIso = opts.todayIso;
  const day = opts.day || todayIso;
  const proteinTarget = Number(opts.target?.protein) || 120;
  const weeklyGoal = Math.max(1, Number(opts.weeklyGoal) || 4);

  const activeDays = new Set();
  for (const cat of ACTIVITY_CATS) {
    for (const item of entries[cat] || []) if (item?.day) activeDays.add(item.day);
  }
  const workouts = entries.workout || [];
  const workoutDays = new Set(workouts.map((w) => w.day));

  // Yolculuk günü: ilk kayıttan bugüne kaçıncı gün
  const sorted = Array.from(activeDays).sort();
  const firstDay = sorted[0];
  const journeyDay = firstDay && firstDay <= todayIso ? daysBetween(firstDay, todayIso) + 1 : 1;

  // Seçili günün haftası (Pzt -> Paz)
  const base = new Date(day + 'T12:00:00');
  const monday = shiftIso(day, -((base.getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => {
    const iso = shiftIso(monday, i);
    let state;
    if (workoutDays.has(iso)) state = 'workout';
    else if (activeDays.has(iso)) state = 'logged';
    else if (iso > todayIso) state = 'future';
    else if (iso === todayIso) state = 'pending';
    else state = 'missed';
    return { iso, dayNum: Number(iso.slice(8)), state, isSelected: iso === day, isToday: iso === todayIso };
  });

  // Bu hafta (Pzt..seçili gün) ile geçen haftanın aynı aralığı
  const spanEnd = day > todayIso ? todayIso : day;
  const span = Math.max(0, daysBetween(monday, spanEnd));
  const thisWeek = volumeInRange(workouts, monday, spanEnd);
  const lastMonday = shiftIso(monday, -7);
  const lastWeek = volumeInRange(workouts, lastMonday, shiftIso(lastMonday, span));
  const volumeDelta =
    lastWeek.total > 0 ? Math.round(((thisWeek.total - lastWeek.total) / lastWeek.total) * 100) : null;

  const weeklyWorkouts = week.filter((c) => c.state === 'workout').length;

  // Protein hedefini (%90) tutturan günler (bu hafta)
  const proteinByDay = {};
  for (const m of entries.meal || []) {
    if (!m?.day || m.day < monday || m.day > shiftIso(monday, 6)) continue;
    proteinByDay[m.day] = (proteinByDay[m.day] || 0) + Number(m.payload?.protein || 0);
  }
  const proteinDays = Object.values(proteinByDay).filter((p) => p >= proteinTarget * 0.9).length;

  let verdict;
  if (thisWeek.count === 0 && lastWeek.count === 0) verdict = 'start';
  else if ((volumeDelta !== null && volumeDelta >= 5) || thisWeek.count > lastWeek.count) verdict = 'up';
  else if ((volumeDelta !== null && volumeDelta <= -10) || thisWeek.count < lastWeek.count) verdict = 'down';
  else verdict = 'steady';

  return {
    journeyDay,
    week,
    weeklyWorkouts,
    weeklyGoal,
    volumeThisWeek: thisWeek.total,
    volumeLastWeek: lastWeek.total,
    volumeDelta,
    proteinDays,
    verdict
  };
}
