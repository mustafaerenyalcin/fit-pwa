/**
 * Fitness Calculations & Date Utility Functions
 * BMR (Mifflin-St Jeor), TDEE, macro distribution, 1RM, BMI, Waist-to-Height Ratio, and date helpers.
 */

import { ACTIVITY_LEVELS, FITNESS_GOALS, TURKISH_DAYS } from './constants.js';

/**
 * Returns today's date formatted as YYYY-MM-DD
 * @returns {string}
 */
export function today() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Formats a given Date instance or date string to YYYY-MM-DD
 * @param {Date|string|number} date
 * @returns {string}
 */
export function formatDate(date) {
  if (!date) return today();
  const d = date instanceof Date ? date : new Date(date);
  if (isNaN(d.getTime())) return today();

  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Returns an array of 7 date objects representing Monday to Sunday for the week of the given date
 * @param {string} [dateString] - Reference date in YYYY-MM-DD format (defaults to today)
 * @returns {Array<{ date: string, dayNumber: number, dayName: string, isToday: boolean }>}
 */
export function getWeekDates(dateString) {
  const ref = dateString ? new Date(dateString + 'T12:00:00') : new Date();
  const dayOfWeek = (ref.getDay() + 6) % 7; // Monday = 0, Sunday = 6

  const monday = new Date(ref);
  monday.setDate(ref.getDate() - dayOfWeek);

  const currentToday = today();
  const week = [];

  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    const iso = formatDate(d);

    week.push({
      date: iso,
      dayNumber: d.getDate(),
      dayName: TURKISH_DAYS[i],
      isToday: iso === currentToday
    });
  }

  return week;
}

/**
 * Calculates primary nutritional and habit targets for a user profile
 * @param {object} profile
 * @returns {{ protein: number, proteinMin: number, proteinMax: number, fat: number, calories?: number, carbs?: number, water: number, steps: number }}
 */
export function targets(profile = {}) {
  const weight = Number(profile.weight) || 77;
  const water = Number(profile.water) || 2500;
  const steps = Number(profile.steps) || 8000;

  // Yağ yakarken ve kas kazanırken protein ihtiyacı biraz daha yüksektir
  const protein = Math.round(weight * (profile.goal === 'cut' ? 2.0 : profile.goal === 'gain' ? 1.9 : 1.8));
  const fat = Math.round(weight * 0.8);
  // Yaş veya cinsiyet eksikse kalori hesaplanamaz; alanlar hiç eklenmez ki çağıranların varsayılanı ezilmesin
  const calories = calculateCalories(profile);

  return {
    protein,
    proteinMin: Math.round(weight * 1.6),
    proteinMax: Math.round(weight * 2.0),
    fat,
    ...(calories
      ? { calories, carbs: Math.max(50, Math.round((calories - (protein * 4 + fat * 9)) / 4)) }
      : {}),
    water,
    steps
  };
}

/**
 * Calculates Basal Metabolic Rate (BMR) using the Mifflin-St Jeor equation.
 */
export function calculateBMR(profile = {}) {
  const weight = Number(profile.weight);
  const height = Number(profile.height);
  const age = Number(profile.age);
  const sex = profile.sex;

  if (!weight || !height || !age || !sex) {
    return null;
  }

  const base = 10 * weight + 6.25 * height - 5 * age;

  if (sex === 'male') {
    return Math.round(base + 5);
  } else if (sex === 'female') {
    return Math.round(base - 161);
  }

  return null;
}

/**
 * Calculates Total Daily Energy Expenditure (TDEE).
 */
export function calculateTDEE(profile = {}) {
  const bmr = calculateBMR(profile);
  if (!bmr) return null;

  const activity = profile.activity || 'medium';
  const multiplier = ACTIVITY_LEVELS[activity]?.multiplier || 1.6;

  return Math.round(bmr * multiplier);
}

/** Günün kararıyla uygulanan kişisel düzeltmenin sınırı (kcal) */
export const MAX_CALORIE_ADJUST = 400;

/**
 * Calculates daily target calories based on user goal (recomp, gain, cut).
 */
export function calculateCalories(profile = {}) {
  const tdee = calculateTDEE(profile);
  if (!tdee) return null;

  const goal = profile.goal || 'recomp';
  const personal = Math.max(-MAX_CALORIE_ADJUST, Math.min(MAX_CALORIE_ADJUST, Number(profile.calorieAdjust) || 0));
  const total = (FITNESS_GOALS[goal]?.calAdjustment ?? 0) + personal;
  // Büyüme çağında kalori açığı hedeflenmez
  const adjustment = Number(profile.age) < 18 ? Math.max(0, total) : total;

  return Math.max(1200, Math.round(tdee + adjustment));
}

/**
 * Calculates complete macronutrient targets in grams and percentages
 */
export function calculateMacros(profile = {}, targetCalories = null) {
  const basicTargets = targets(profile);
  const calories = targetCalories || calculateCalories(profile);

  const protein = basicTargets.protein;
  const fat = basicTargets.fat;

  if (!calories) {
    return {
      calories: null,
      protein,
      fat,
      carbs: null
    };
  }

  // Protein = 4 kcal/g, Fat = 9 kcal/g, Carbs = 4 kcal/g
  const proteinKcal = protein * 4;
  const fatKcal = fat * 9;
  const remainingKcal = Math.max(0, calories - (proteinKcal + fatKcal));
  const carbs = Math.round(remainingKcal / 4);

  return {
    calories,
    protein,
    fat,
    carbs
  };
}

/**
 * Brzycki ve Epley formülleri ortalamasıyla 1RM (Tek Tekrar Maksimumu) tahmini
 * @param {number} weight - Kaldırılan kg
 * @param {number} reps - Yapılan tekrar
 * @returns {number} Tahmini 1RM (kg)
 */
export function calculateOneRepMax(weight, reps) {
  const w = Number(weight) || 0;
  const r = Number(reps) || 0;
  if (w <= 0 || r <= 0) return 0;
  if (r === 1) return w;

  // Epley: w * (1 + r / 30)
  const epley = w * (1 + r / 30);
  // Brzycki: w / (1.0278 - 0.0278 * r)
  const brzycki = r < 36 ? w / (1.0278 - 0.0278 * r) : epley;

  return Math.round(((epley + brzycki) / 2) * 10) / 10;
}

/**
 * Vücut Kitle İndeksi (BMI) hesabı
 * @param {number} weight - kg
 * @param {number} height - cm
 * @returns {{ bmi: number, label: string }}
 */
export function calculateBMI(weight, height) {
  const w = Number(weight);
  const hM = Number(height) / 100;
  if (!w || !hM) return { bmi: 0, label: 'Bilinmiyor' };

  const bmi = Math.round((w / (hM * hM)) * 10) / 10;
  let label = 'Normal';
  if (bmi < 18.5) label = 'Zayıf';
  else if (bmi < 25) label = 'Normal';
  else if (bmi < 30) label = 'Hafif kilolu';
  else label = 'Yüksek';

  return { bmi, label };
}

/**
 * Bel / Boy Oranı (Waist-to-Height Ratio - WHtR)
 * Karın kası görünürlüğü ve metabolik sağlık için altın standart (< 0.47 belirgin karın bölgesi)
 * @param {number} waist - cm
 * @param {number} height - cm
 * @returns {{ ratio: number, status: string, score: number }}
 */
export function calculateWaistToHeightRatio(waist, height) {
  const w = Number(waist);
  const h = Number(height);
  if (!w || !h) return null;

  const ratio = Math.round((w / h) * 100) / 100;
  let status = 'İyi';
  let score = 80;

  if (ratio < 0.43) {
    status = 'Oldukça ince';
    score = 95;
  } else if (ratio <= 0.48) {
    status = 'Atletik';
    score = 90;
  } else if (ratio <= 0.52) {
    status = 'Sağlıklı aralık';
    score = 75;
  } else {
    status = 'Yüksek';
    score = 60;
  }

  return { ratio, status, score };
}

/**
 * Olimpik bar (varsayılan 20 kg) için hedef kiloya göre tek tarafa takılacak plaka dağılımını hesaplar.
 * @param {number} targetKg
 * @param {number} [barKg=20]
 * @param {number[]} [availablePlates]
 * @returns {{ barKg: number, targetKg: number, loadedTotalKg: number, remainderKg: number, perSide: Array<{ weight: number, count: number }> }}
 */
export function calculatePlateLoadout(
  targetKg,
  barKg = 20,
  availablePlates = [25, 20, 15, 10, 5, 2.5, 1.25]
) {
  const total = Number(targetKg) || 0;
  const bar = Math.max(0, Number(barKg) || 0);
  if (total <= bar) {
    return { barKg: bar, targetKg: total, loadedTotalKg: total > 0 ? bar : 0, remainderKg: 0, perSide: [] };
  }

  let perSideRemaining = Math.round(((total - bar) / 2) * 100) / 100;
  const perSide = [];
  const sorted = [...availablePlates].sort((a, b) => b - a);

  for (const plate of sorted) {
    if (plate <= 0 || perSideRemaining + 1e-6 < plate) continue;
    const count = Math.floor((perSideRemaining + 1e-6) / plate);
    if (count > 0) {
      perSide.push({ weight: plate, count });
      perSideRemaining = Math.round((perSideRemaining - count * plate) * 100) / 100;
    }
  }

  const perSideLoaded = perSide.reduce((sum, p) => sum + p.weight * p.count, 0);
  const loadedTotalKg = Math.round((bar + perSideLoaded * 2) * 100) / 100;
  const remainderKg = Math.round(Math.max(0, total - loadedTotalKg) * 100) / 100;

  return { barKg: bar, targetKg: total, loadedTotalKg, remainderKg, perSide };
}

const KG_TO_LBS = 2.20462262;
const CM_TO_IN = 0.39370079;

/**
 * Kilogram değerini seçili birim sistemine dönüştürür.
 */
export function convertWeight(kg, unitSystem = 'metric') {
  const n = Number(kg) || 0;
  if (unitSystem === 'imperial') {
    return Math.round(n * KG_TO_LBS * 2) / 2;
  }
  return Math.round(n * 10) / 10;
}

/**
 * Ekrandaki ağırlık değerini saklama birimi olan kilograma çevirir.
 */
export function toMetricWeight(displayVal, unitSystem = 'metric') {
  const n = Number(displayVal) || 0;
  if (unitSystem === 'imperial') {
    return Math.round((n / KG_TO_LBS) * 10) / 10;
  }
  return Math.round(n * 10) / 10;
}

export function weightUnitLabel(unitSystem = 'metric') {
  return unitSystem === 'imperial' ? 'lbs' : 'kg';
}

export function convertLength(cm, unitSystem = 'metric') {
  const n = Number(cm) || 0;
  if (unitSystem === 'imperial') {
    return Math.round(n * CM_TO_IN * 10) / 10;
  }
  return Math.round(n * 10) / 10;
}

export function lengthUnitLabel(unitSystem = 'metric') {
  return unitSystem === 'imperial' ? 'in' : 'cm';
}

/**
 * Verilen hareket için tüm geçmiş antrenmanlardan Kişisel Rekor (PR) ve son seans özetini çıkarır.
 * @param {Array} workouts
 * @param {string} exerciseName
 */
export function getExerciseRecord(workouts = [], exerciseName = '') {
  if (!Array.isArray(workouts) || !exerciseName) return null;
  let bestKg = 0;
  let bestReps = 0;
  let best1RM = 0;
  let sessions = 0;
  let lastDay = null;
  let lastKg = 0;
  let lastReps = 0;

  const sorted = [...workouts].sort((a, b) => String(a.day).localeCompare(String(b.day)));
  for (const w of sorted) {
    const data = w?.payload?.sets?.[exerciseName];
    if (!data) continue;
    const kg = Number(data.kg) || 0;
    const reps = Number(data.reps) || 0;
    if (reps <= 0 && kg <= 0) continue;

    sessions += 1;
    lastDay = w.day || lastDay;
    lastKg = kg;
    lastReps = reps;

    const est = kg > 0 && reps > 0 ? calculateOneRepMax(kg, reps) : 0;
    if (est > best1RM || (est === best1RM && kg > bestKg) || (best1RM === 0 && reps > bestReps)) {
      best1RM = est;
      bestKg = kg;
      bestReps = reps;
    }
  }

  if (sessions === 0) return null;
  return { bestKg, bestReps, best1RM, sessions, lastDay, lastKg, lastReps };
}

/**
 * Katch-McArdle formülü (Yağsız vücut kütlesine dayalı BMR hesabı).
 * @param {number} weightKg
 * @param {number} bodyFatPct - % vücut yağ oranı (ör. 15)
 * @returns {number|null}
 */
export function calculateKatchMcArdleBMR(weightKg, bodyFatPct) {
  const w = Number(weightKg);
  const bf = Number(bodyFatPct);
  if (!w || w <= 0 || isNaN(bf) || bf < 3 || bf > 60) return null;
  const leanMass = w * (1 - bf / 100);
  return Math.round(370 + 21.6 * leanMass);
}

/**
 * Antrenman vs Dinlenme günü kalori döngüsü (Kalori & Karbonhidrat Döngüsü).
 */
export function calculateCalorieCycleSplit(targetKcal, proteinGrams, fatGrams, swingKcal = 150) {
  const base = Math.max(1200, Number(targetKcal) || 2200);
  const p = Math.max(0, Number(proteinGrams) || 140);
  const f = Math.max(0, Number(fatGrams) || 60);
  const makeDay = (kcal) => {
    const carbs = Math.max(30, Math.round((kcal - (p * 4 + f * 9)) / 4));
    return { kcal, protein: p, fat: f, carbs };
  };
  return {
    training: makeDay(base + swingKcal),
    rest: makeDay(Math.max(1200, base - swingKcal))
  };
}

/**
 * US Navy Çevre Ölçümü Yöntemi ile Vücut Yağ Oranı (%) tahmini.
 */
export function calculateUsNavyBodyFat({ sex = 'male', heightCm, waistCm, neckCm, hipCm = 0 }) {
  const h = Number(heightCm);
  const waist = Number(waistCm);
  const neck = Number(neckCm);
  const hip = Number(hipCm);
  if (!h || !waist || !neck || h < 120) return null;

  if (sex === 'female') {
    const sum = waist + (hip > 50 ? hip : waist * 1.15) - neck;
    if (sum <= 0) return null;
    const bf = 495 / (1.29579 - 0.35004 * Math.log10(sum) + 0.221 * Math.log10(h)) - 450;
    return Math.round(Math.max(6, Math.min(50, bf)) * 10) / 10;
  }

  const diff = waist - neck;
  if (diff <= 0) return null;
  const bf = 495 / (1.0324 - 0.19077 * Math.log10(diff) + 0.15456 * Math.log10(h)) - 450;
  return Math.round(Math.max(4, Math.min(48, bf)) * 10) / 10;
}

const DOTS_COEFFS = {
  male: [-307.75076, 24.0900756, -0.1918759221, 0.0007391293, -0.000001093],
  female: [-57.96288, 13.6175032, -0.1126655495, 0.0005158568, -0.0000010706]
};

const WILKS_COEFFS = {
  male: [-216.0475144, 16.2606339, -0.002388645, -0.00113732, 7.01863e-6, -1.291e-8],
  female: [594.31747775582, -27.23842536447, 0.82112226871, -0.00930733913, 4.731582e-5, -9.054e-8]
};

function evalPoly(coeffs, x) {
  return coeffs.reduce((sum, c, idx) => sum + c * Math.pow(x, idx), 0);
}

/**
 * DOTS Powerlifting Göreceli Kuvvet Puanı.
 */
export function calculateDotsScore(liftedKg, bodyWeightKg, sex = 'male') {
  const total = Number(liftedKg);
  const rawBw = Number(bodyWeightKg);
  if (!total || total <= 0 || !rawBw || rawBw <= 0) return 0;
  const bw = Math.min(210, Math.max(40, rawBw));
  const coeffs = sex === 'female' ? DOTS_COEFFS.female : DOTS_COEFFS.male;
  const denom = evalPoly(coeffs, bw);
  if (!denom || denom <= 0) return 0;
  return Math.round((total * (500 / denom)) * 100) / 100;
}

/**
 * Wilks Powerlifting Göreceli Kuvvet Puanı.
 */
export function calculateWilksScore(liftedKg, bodyWeightKg, sex = 'male') {
  const total = Number(liftedKg);
  const rawBw = Number(bodyWeightKg);
  if (!total || total <= 0 || !rawBw || rawBw <= 0) return 0;
  const bw = Math.min(200, Math.max(40, rawBw));
  const coeffs = sex === 'female' ? WILKS_COEFFS.female : WILKS_COEFFS.male;
  const denom = evalPoly(coeffs, bw);
  if (!denom || denom <= 0) return 0;
  return Math.round((total * (500 / denom)) * 100) / 100;
}

/**
 * Kayıtlardan gerçek enerji harcaması: ortalama alım − (kilo değişimi × 7700 kcal / gün sayısı).
 * En az 4 günlük kayıt ve aralarında en az 7 gün olan iki tartı gerekir; yoksa formül kullanılır.
 * Yalnızca iki tartı arasındaki günlerin öğünleri sayılır.
 */
export function estimateAdaptiveTdee({ profile = {}, meals = [], weights = [], maxDays = 28 } = {}) {
  const formulaTdee = calculateTDEE(profile) || 2350;
  const goal = calculateCalories(profile) || 2200;
  const daysBetween = (a, b) => Math.round((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 86400000);

  const points = weights
    .filter((w) => w.day && Number(w.payload?.weight) > 0)
    .sort((a, b) => (a.day < b.day ? 1 : -1));
  const latest = points[0];
  const older = latest && points.filter((w) => daysBetween(latest.day, w.day) <= maxDays).pop();
  const spanDays = latest && older ? daysBetween(latest.day, older.day) : 0;
  const hasSpan = spanDays >= 7;

  const byDay = {};
  for (const m of meals) {
    if (!m.day) continue;
    if (hasSpan && (m.day > latest.day || m.day < older.day)) continue;
    byDay[m.day] = (byDay[m.day] || 0) + Number(m.payload?.calories || 0);
  }
  // 900 kcal altı günler büyük olasılıkla eksik kayıttır
  const full = Object.entries(byDay)
    .filter(([, kcal]) => kcal >= 900)
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .slice(0, maxDays);
  const loggedDays = full.length;
  const avgIntake = loggedDays ? Math.round(full.reduce((sum, [, kcal]) => sum + kcal, 0) / loggedDays) : null;

  const calibrated = hasSpan && loggedDays >= 4;
  let tdee = formulaTdee;
  if (calibrated) {
    const diffKg = Number(latest.payload.weight) - Number(older.payload.weight);
    tdee = Math.round(Math.max(1400, Math.min(4200, avgIntake - (diffKg * 7700) / spanDays)));
  }
  return { tdee, target: goal, avgIntake, loggedDays, spanDays, calibrated };
}

/**
 * Doğal kas potansiyeli (Casey Butt regresyonu). Formüller inç ve pound ile çalışır.
 * Ölçüler yarışma formundaki doğal sporcuların üst sınırına dayanır; kişisel kesin sınır değildir.
 */
export function estimateNaturalPotential({ heightCm, wristCm, ankleCm, bodyFat = 10 } = {}) {
  const h = Number(heightCm) / 2.54;
  const w = Number(wristCm) / 2.54;
  const a = Number(ankleCm) / 2.54;
  const bf = Number(bodyFat);
  if (!(h > 0 && w > 0 && a > 0 && bf > 0 && bf < 60)) return null;

  const round = (n) => Math.round(n * 10) / 10;
  const leanLbs = Math.pow(h, 1.5) * (Math.sqrt(w) / 22.667 + Math.sqrt(a) / 17.0104) * (bf / 224 + 1);
  const leanKg = leanLbs * 0.45359237;
  return {
    leanKg: round(leanKg),
    weightKg: round(leanKg / (1 - bf / 100)),
    armCm: round((1.2033 * w + 0.1236 * h) * 2.54),
    chestCm: round((1.6817 * w + 1.3759 * a + 0.3314 * h) * 2.54),
    thighCm: round((1.3868 * a + 0.1805 * h) * 2.54),
    calfCm: round((0.9298 * a + 0.121 * h) * 2.54)
  };
}
