/**
 * Günlük hazırlık skoru (0-100): uyku %35, dünkü protein %30, art arda antrenman günü %25, dünkü su %10.
 * Girilmemiş veriler hesaba katılmaz. Uyku kaydı yoksa skor üretilmez (score: null).
 */
import { today, formatDate } from './calculations.js';

const daysAgo = (n) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return formatDate(d);
};
const step = (value, steps, rest) => steps.find(([min]) => value >= min)?.[1] ?? rest;

const ADVICE = {
  PEAK: 'Dinlenmiş görünüyorsun. Ağır setler için uygun bir gün.',
  OPTIMAL: 'Planlanan antrenmanı olduğu gibi yapabilirsin.',
  RECOVERY: 'Yorgunluğun birikmiş olabilir. Bugün ağırlığı düşür ya da hafif hareket et.',
  UNKNOWN: 'Skor için dün geceki uykunu gir.'
};

export function calculateReadiness(entries = {}, profile = {}, target = {}) {
  const now = today();
  const yesterday = daysAgo(1);
  const habitOn = (day) => entries.habit?.find((e) => e.day === day)?.payload || {};

  const sleep = Number(habitOn(now).sleep || entries.checkin?.find((c) => c.day === now)?.payload?.sleep) || null;
  const meals = entries.meal?.filter((e) => e.day === yesterday) || [];
  const protein = meals.length ? meals.reduce((sum, m) => sum + Number(m.payload?.protein || 0), 0) : null;
  const water = Number(habitOn(yesterday).water) || null;
  let streak = 0;
  while (streak < 5 && entries.workout?.some((w) => w.day === daysAgo(streak + 1))) streak++;

  const parts = [
    [0.35, sleep && step(sleep, [[8, 100], [7, 88], [6, 70]], 50)],
    [0.3, protein !== null && step(protein / Number(target?.protein || 140), [[0.9, 100], [0.7, 80]], 60)],
    [0.25, [100, 90, 80][streak] ?? 65],
    [0.1, water && Math.min(100, (water / Number(target?.water || 2500)) * 100)]
  ].filter(([, score]) => score);
  const weight = parts.reduce((sum, [w]) => sum + w, 0);
  const score = sleep ? Math.round(parts.reduce((sum, [w, value]) => sum + w * value, 0) / weight) : null;
  const tier = score === null ? 'UNKNOWN' : score >= 85 ? 'PEAK' : score < 70 ? 'RECOVERY' : 'OPTIMAL';

  return {
    score,
    tier,
    advice: ADVICE[tier],
    factors: {
      sleep: sleep && `${sleep} sa`,
      protein: protein !== null && `${Math.round(protein)} g`,
      streak,
      water: water && `${(water / 1000).toFixed(1)} L`
    }
  };
}
