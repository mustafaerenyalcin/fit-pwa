/**
 * Günün kararı: antrenman, öğün, tartı ve uyku kayıtlarını birlikte okuyup sıradaki işi söyler.
 * Tamamen cihazda çalışır; hesap, internet ve AI hakkı gerektirmez. Her karar dayandığı sayıları taşır,
 * veri yetmiyorsa tahmin yürütmez, hangi kaydın eksik olduğunu söyler.
 */
import {
  calculateBMI,
  calculateBMR,
  calculateCalories,
  calculateOneRepMax,
  MAX_CALORIE_ADJUST,
  targets,
  today
} from './calculations.js';
import { getProgressiveOverloadAdvice } from './exerciseStats.js';
import { shiftIso } from './disciplineStats.js';

const DAY = 86400000;
const toMs = (iso) => Date.parse(`${iso}T12:00:00Z`);
const daysBetween = (a, b) => Math.round((toMs(b) - toMs(a)) / DAY);
const num = (n, digits = 1) => Number(n).toLocaleString('tr-TR', { maximumFractionDigits: digits });
const signed = (n, digits = 1) => `${n > 0 ? '+' : ''}${num(n, digits)}`;
const halfKg = (n) => Math.round(n * 2) / 2;

/** Bu kadarının altındaki gün büyük olasılıkla eksik girilmiştir */
const FULL_DAY_KCAL = 900;
export const NEED = { workouts: 2, mealDays: 4, weighIns: 3, weighSpan: 14 };
/** Bugünkü protein önerisinin üst sınırı (g); açık küçük adımlarla kapanır */
const PROTEIN_STEP = 30;
/** Bundan uzun ara verilen harekette ağırlık artışı önerilmez */
const LAYOFF_DAYS = 21;

/** Tartı noktalarına en küçük kareler doğrusu: tek bir sapan ölçüm sonucu belirlemesin */
export function weightTrend(weights = [], todayIso = today(), since = null) {
  const window = shiftIso(todayIso, -28);
  const from = since && since > window ? since : window;
  const byDay = new Map();
  for (const w of weights) {
    const kg = Number(w.payload?.weight);
    if (kg > 0 && w.day >= from && w.day <= todayIso && !byDay.has(w.day)) byDay.set(w.day, kg);
  }
  const points = [...byDay].sort(([a], [b]) => (a < b ? -1 : 1));
  if (!points.length) return { count: 0, spanDays: 0, perWeek: null, from: null, latest: null };
  const start = points[0][0];
  const spanDays = daysBetween(start, points[points.length - 1][0]);
  const latest = points[points.length - 1][1];
  if (points.length < NEED.weighIns || spanDays < NEED.weighSpan) return { count: points.length, spanDays, perWeek: null, from: start, latest };
  const xs = points.map(([d]) => daysBetween(start, d));
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = points.reduce((a, [, kg]) => a + kg, 0) / points.length;
  const slope =
    points.reduce((a, [, kg], i) => a + (xs[i] - mx) * (kg - my), 0) / xs.reduce((a, x) => a + (x - mx) ** 2, 0);
  return { count: points.length, spanDays, perWeek: slope * 7, from: start, latest };
}

/** [from, to] aralığındaki tam kaydedilmiş günlerin ortalaması */
export function intakeAverage(meals = [], from, to) {
  const days = {};
  for (const m of meals) {
    if (!m.day || m.day < from || m.day > to) continue;
    const d = (days[m.day] ||= { kcal: 0, protein: 0 });
    d.kcal += Number(m.payload?.calories || 0);
    d.protein += Number(m.payload?.protein || 0);
  }
  const full = Object.values(days).filter((d) => d.kcal >= FULL_DAY_KCAL);
  const avg = (k) => (full.length ? Math.round(full.reduce((a, d) => a + d[k], 0) / full.length) : null);
  return { days: full.length, kcal: avg('kcal'), protein: avg('protein') };
}

/** Hareket başına eskiden yeniye seanslar; süreyle ölçülen ve ağırlıksız hareketler dışarıda */
function liftSessions(workouts = [], todayIso) {
  const lifts = new Map();
  for (const w of [...workouts].sort((a, b) => String(a.day).localeCompare(String(b.day)))) {
    if (w.day > todayIso) continue;
    for (const [name, set] of Object.entries(w.payload?.sets || {})) {
      const kg = Number(set?.kg) || 0;
      const reps = Number(set?.reps) || 0;
      if (!kg || !reps || set.unit) continue;
      if (!lifts.has(name)) lifts.set(name, []);
      lifts.get(name).push({ day: w.day, kg, reps, max: calculateOneRepMax(kg, reps) });
    }
  }
  return lifts;
}

const STALL_SESSIONS = 3;

/** Son üç seansta önceki en iyisini geçemeyen, hâlâ çalışılan hareketler */
function stalledLifts(lifts, todayIso, targetReps) {
  const out = [];
  for (const [name, sessions] of lifts) {
    if (sessions.length <= STALL_SESSIONS || daysBetween(sessions[sessions.length - 1].day, todayIso) > 14) continue;
    const recent = sessions.slice(-STALL_SESSIONS);
    const before = sessions.slice(0, -STALL_SESSIONS).reduce((a, b) => (b.max > a.max ? b : a));
    // Bilerek hafifletilmiş seans takılma değildir
    if (recent.some((x) => x.max > before.max || x.kg < before.kg * 0.92)) continue;
    // Tekrar aralığının tepesindeyse sıradaki adım hafiflemek değil, ağırlığı artırmaktır
    if (getProgressiveOverloadAdvice(recent[recent.length - 1], targetReps.get(name))?.shouldIncrease) continue;
    out.push({ name, before, last: recent[recent.length - 1] });
  }
  return out;
}

const LOG_MEAL = { type: 'go', label: 'Öğün ekle', to: ['nutrition', 'log'] };

/** Kilo hedefinin önüne geçen sağlık uyarıları; kalori düğmesi taşımazlar */
function safetyDecision({ profile, trend, pct, minor, bmi }) {
  const fast = pct !== null && pct < -1;
  const proof = [
    ...(trend.perWeek !== null ? [['Haftalık değişim', `${signed(trend.perWeek, 2)} kg`]] : []),
    ...(trend.latest ? [['Son tartı', `${num(trend.latest)} kg`]] : [])
  ];
  if (minor) {
    return fast
      ? { id: 'fast-loss', tone: 'warn', title: 'Kilon hızlı düşüyor', why: 'Büyüme çağında hızlı kilo kaybı sağlıklı değildir. Ailenle ve bir doktorla konuş.', proof, action: null }
      : null;
  }
  if (bmi && bmi < 18.5 && (profile.goal === 'cut' || fast || trend.perWeek < -0.1)) {
    return {
      id: 'low-weight', tone: 'warn', title: 'Kilo verme, önce uzmana danış',
      why: 'Boyuna göre kilon düşük. Yağ yakma hedefi sana uygun görünmüyor. Bir doktora veya diyetisyene danış.',
      proof: [...proof, ['Vücut kitle indeksi', num(bmi)]], action: null
    };
  }
  return null;
}

/** Hedefe göre haftalık kilo değişimi yolunda mı; değilse kalori kararı */
function paceDecision({ profile, trend, pct, intake, adult, bmi }) {
  if (pct === null) return null;
  const goal = profile.goal || 'recomp';
  const target = calculateCalories(profile);
  const adjust = Number(profile.calorieAdjust) || 0;
  const enough = adult && target && intake.days >= 7;
  const proof = [
    ['Haftalık değişim', `${signed(trend.perWeek, 2)} kg`],
    ...(intake.kcal ? [['Ortalama kalori', `${num(intake.kcal, 0)} kcal`]] : []),
    ...(target ? [['Hedefin', `${num(target, 0)} kcal`]] : [])
  ];
  const basis = `${trend.count} tartı ve ${intake.days} günlük öğün kaydına göre.`;
  const change = (delta, title, why) => {
    const next = Math.max(-MAX_CALORIE_ADJUST, Math.min(MAX_CALORIE_ADJUST, adjust + delta));
    const goalKcal = calculateCalories({ ...profile, calorieAdjust: next });
    // Zayıf kişiye ve bazal ihtiyacın altına azaltma önerilmez
    if (goalKcal === target || (delta < 0 && (bmi < 20 || goalKcal < (calculateBMR(profile) || 1500)))) return null;
    return {
      id: 'pace', tone: 'warn', title, why: `${why} ${basis}`, proof,
      action: { type: 'calories', label: `Hedefi ${num(goalKcal, 0)} kcal yap`, calorieAdjust: next }
    };
  };
  const eat = (title, why) => ({ id: 'pace', tone: 'warn', title, why: `${why} ${basis}`, proof, action: LOG_MEAL });

  // Hızlı kayıp hedeften, bekleme süresinden ve kalori sınırından bağımsız söylenir
  if (pct < -1) {
    const why = 'Haftada vücut ağırlığının %1\'inden hızlı veriyorsun. Bu hızda kas kaybı da artar.';
    if (enough && intake.kcal < target - 150) return eat(`Bugün ${num(target, 0)} kcal'ye ulaş`, `${why} Hedefinin altında yiyorsun.`);
    return (
      (enough && change(200, 'Kaloriyi biraz yükselt', why)) || {
        id: 'pace', tone: 'warn', title: 'Kilon hızlı düşüyor, daha fazla ye',
        why: `${why} Böyle sürerse veya bunu istemiyorsan bir doktora danış.`, proof, action: LOG_MEAL
      }
    );
  }
  if (!enough || goal === 'recomp' || (goal === 'cut' && bmi < 20)) return null;

  if (goal === 'cut' && pct > -0.2) {
    if (intake.kcal > target + 100) return eat(`Bugün ${num(target, 0)} kcal'de kal`, 'Kilon düşmüyor, çünkü ortalaman hedefinin üstünde. Hedefi değiştirmeye gerek yok.');
    if (intake.kcal < target - 150) return eat('Bugün yediğin her şeyi kaydet', 'Kayıtlarına göre hedefinin çok altında yiyorsun ama kilon düşmüyor. Büyük olasılıkla bazı öğünler, içecekler veya yağlar kayda girmiyor.');
    return change(-150, 'Kaloriyi biraz düşür', 'Hedefine yakın yiyorsun ama kilon düşmüyor. Küçük bir azaltma yeterli.');
  }
  if (goal === 'gain') {
    if (pct < 0.1) {
      if (intake.kcal < target - 100) return eat(`Bugün ${num(target, 0)} kcal'ye ulaş`, 'Kilon artmıyor, çünkü ortalaman hedefinin altında.');
      return change(200, 'Kaloriyi biraz yükselt', 'Hedefin kadar yiyorsun ama kilon artmıyor.');
    }
    if (pct > 0.6 && bmi >= 20) {
      if (intake.kcal > target + 100) return eat(`Bugün ${num(target, 0)} kcal'de kal`, 'Kilon gereğinden hızlı artıyor, çünkü ortalaman hedefinin üstünde.');
      return change(-150, 'Kaloriyi biraz düşür', 'Kilon gereğinden hızlı artıyor; fazlasının çoğu yağ olur.');
    }
  }
  return {
    id: 'pace', tone: 'good', title: goal === 'cut' ? 'Yağ yakımı yolunda' : 'Kilo artışın yolunda',
    why: `Kalori hedefini değiştirme. ${basis}`, proof, action: null
  };
}

/**
 * @returns {{ main: object, all: object[], missing: { id, label, have, need }[] }}
 * main bugün gösterilecek karar, all "Neden ilerlemiyorum?" listesinin tamamı.
 */
export function decide({ entries = {}, profile = {}, plan = null, todayIso = today() } = {}) {
  const target = targets(profile);
  const workouts = (entries.workout || []).filter((w) => w.day <= todayIso);
  const trainedToday = workouts.some((w) => w.day === todayIso);
  const canTrain = !trainedToday && plan?.moves?.length > 0 && !plan.rest;
  const yesterday = shiftIso(todayIso, -1);
  const week = intakeAverage(entries.meal, shiftIso(todayIso, -7), yesterday);
  // Kalori hedefi değiştiyse eski günler sayılmaz: yeni karar için iki hafta yeni kayıt gerekir
  const trend = weightTrend(entries.weight, todayIso, profile.calorieAdjustDay);
  const pct = trend.perWeek === null ? null : (trend.perWeek / trend.latest) * 100;
  const age = Number(profile.age);
  const adult = age >= 18;
  const minor = age > 0 && age < 18;
  const latestKg = trend.latest || Number(profile.weight) || 0;
  const bmi = calculateBMI(latestKg, profile.height).bmi;
  const targetReps = new Map((plan?.moves || []).map((m) => [m.name || m[0], m.sets || m[1] || '8-12']));
  const trendIntake = trend.from ? intakeAverage(entries.meal, trend.from, yesterday) : week;
  const lifts = liftSessions(workouts, todayIso);
  const all = [];

  const onToday = (list) => (list || []).find((e) => e.day === todayIso)?.payload || {};
  const sleep = Number(onToday(entries.checkin).sleep || onToday(entries.habit).sleep) || null;
  const tired = sleep !== null && sleep < 6;
  if (canTrain && tired) {
    let row = 0;
    while (row < 7 && workouts.some((w) => w.day === shiftIso(todayIso, -(row + 1)))) row++;
    all.push({
      id: 'recovery', tone: 'warn', title: 'Bugün ağırlıkları %10 düşür',
      why: 'Az uyudun. Antrenmanı atlama, setleri daha hafif ve temiz yap.',
      proof: [['Uyku', `${num(sleep)} saat`], ['Art arda antrenman', `${row} gün`]],
      action: { type: 'workout', label: 'Antrenmanı başlat' }
    });
  }

  const safety = safetyDecision({ profile, trend: { ...trend, latest: latestKg }, pct, minor, bmi });
  if (safety) all.unshift(safety);
  const pace = safety || minor ? null : paceDecision({ profile, trend, pct, intake: trendIntake, adult, bmi });
  if (pace?.tone === 'warn') all.push(pace);

  if (!minor && week.days >= NEED.mealDays && week.protein < target.protein * 0.8) {
    const gap = Math.min(PROTEIN_STEP, Math.round((target.protein - week.protein) / 5) * 5);
    all.push({
      id: 'protein', tone: 'warn', title: `Bugün ${gap} g fazla protein ye`,
      why: `Son bir haftada hedefinin altında kaldın. Kalori hedefinin içinde kalarak ekle: ${gap} g, yaklaşık ${Math.round(gap / 0.31 / 10) * 10} g pişmiş tavuk göğsünde var.`,
      proof: [['Ortalaman', `${week.protein} g`], ['Hedefin', `${target.protein} g`], ['Kayıtlı gün', `${week.days}`]],
      action: LOG_MEAL
    });
  }

  for (const lift of stalledLifts(lifts, todayIso, targetReps).slice(0, 2)) {
    all.push({
      id: `stall:${lift.name}`, tone: 'warn', title: `${lift.name}: bir adım geri, sonra ileri`,
      why: `Son ${STALL_SESSIONS} seansta en iyi setini geçemedin. Ağırlığı ${num(halfKg(lift.last.kg * 0.9))} kg'a indir, tekrarları tamamla, sonra yeniden artır.`,
      proof: [['En iyi setin', `${num(lift.before.kg)} kg × ${lift.before.reps}`], ['Son setin', `${num(lift.last.kg)} kg × ${lift.last.reps}`]],
      action: canTrain ? { type: 'workout', label: 'Antrenmanı başlat' } : null
    });
  }

  const goalPerWeek = Number(profile.trainingFrequency) || 4;
  const since = shiftIso(todayIso, -14);
  if (workouts.some((w) => w.day < since)) {
    const done = new Set(workouts.filter((w) => w.day >= since && w.day < todayIso).map((w) => w.day)).size;
    if (done < goalPerWeek * 2 * 0.6) {
      all.push({
        id: 'frequency', tone: 'warn', title: canTrain ? 'Bugünkü antrenmanı kaçırma' : 'Sıradaki antrenmanı kaçırma',
        why: 'Son iki haftada planının altında kaldın. Vaktin azsa ilk iki hareketi yapman bile düzeni korur.',
        proof: [['Son 14 gün', `${done} antrenman`], ['Planın', `${goalPerWeek * 2} antrenman`]],
        action: canTrain ? { type: 'workout', label: 'Antrenmanı başlat' } : null
      });
    }
  }

  if (canTrain && !tired) {
    for (const move of plan.moves) {
      const name = move.name || move[0];
      const last = lifts.get(name)?.slice(-1)[0];
      if (!last || daysBetween(last.day, todayIso) > LAYOFF_DAYS || all.some((d) => d.id === `stall:${name}`)) continue;
      const advice = getProgressiveOverloadAdvice(last, move.sets || move[1] || '8-12');
      if (!advice?.shouldIncrease) continue;
      all.push({
        id: 'overload', tone: 'good', title: `${name}: bugün ${num(advice.suggestedKg)} kg dene`,
        why: 'Geçen seferki tekrar hedefini tamamladın. Ağırlığı artırma zamanı.',
        proof: [['Son setin', `${num(last.kg)} kg × ${last.reps}`], ['Yeni hedef', `${num(advice.suggestedKg)} kg`]],
        action: { type: 'workout', label: 'Antrenmanı başlat' }
      });
      break;
    }
  }
  if (pace?.tone === 'good') all.push(pace);

  const missing = [
    ['workouts', 'Antrenman', workouts.length, NEED.workouts],
    ['mealDays', 'Son 7 günde tam öğün kaydı', week.days, NEED.mealDays],
    ['weighIns', 'İki haftaya yayılan tartı', trend.perWeek === null ? Math.min(trend.count, NEED.weighIns - 1) : NEED.weighIns, NEED.weighIns]
  ]
    .map(([id, label, have, need]) => ({ id, label, have: Math.min(have, need), need }))
    .filter((m) => m.have < m.need);

  const needs = (id) => missing.some((m) => m.id === id);
  const weighedToday = (entries.weight || []).some((w) => w.day === todayIso);
  const nextRecord =
    needs('workouts') && canTrain
      ? ['Bugünkü antrenmanını kaydet', { type: 'workout', label: 'Antrenmanı başlat' }]
      : needs('mealDays')
        ? ['Bugün yediklerini kaydet', LOG_MEAL]
        : needs('weighIns') && !weighedToday
          ? ['Bugün tartıl, kilonu kaydet', { type: 'go', label: 'Kilonu gir', to: ['progress', 'body'] }]
          : ['Kayıtlarına devam et', null];

  const main =
    all[0] ||
    (missing.length
      ? {
          id: 'data', tone: 'data', title: nextRecord[0],
          why: 'Kararlar yalnızca senin kayıtlarından çıkar. Şunlar tamamlanınca sana özel karar burada görünür:',
          proof: missing.map((m) => [m.label, `${m.have}/${m.need}`]),
          action: nextRecord[1]
        }
      : {
          id: 'steady', tone: 'good', title: trainedToday ? 'Bugünkü iş tamam, dinlen' : 'Planına devam et',
          why: 'Kayıtlarında değiştirmen gereken bir şey görünmüyor.',
          proof: [['Protein ortalaması', `${week.protein} g`], ['Son tartı', `${num(trend.latest)} kg`]],
          action: canTrain ? { type: 'workout', label: 'Antrenmanı başlat' } : null
        });

  return { main, all, missing };
}

/** AI koça verilen özet: koç hesabı yeniden yapmasın, bu kararları açıklasın */
export const decisionContext = (result) =>
  result.all.length
    ? `Uygulamanın kayıtlardan hesapladığı kararlar: ${result.all
        .slice(0, 4)
        .map((d) => `${d.title} (${d.proof.map(([k, v]) => `${k}: ${v}`).join(', ')})`)
        .join('; ')}`
    : '';
