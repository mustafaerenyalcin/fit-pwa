import { describe, expect, it } from 'vitest';
import { decide, decisionContext, intakeAverage, weightTrend } from '../decisions.js';
import { calculateBMR, calculateCalories, targets } from '../calculations.js';
import { shiftIso } from '../disciplineStats.js';

const T = '2026-12-26';
const ago = (n) => shiftIso(T, -n);
const profile = { weight: 80, height: 180, age: 30, sex: 'male', activity: 'medium', goal: 'cut', trainingFrequency: 3 };
const target = calculateCalories(profile);
const protein = targets(profile).protein;
const plan = { name: 'Push', moves: [{ name: 'Goblet Squat', sets: '3 × 8–12' }] };
const weigh = (list) => list.map(([n, weight]) => ({ day: ago(n), payload: { weight } }));
const eat = (days, calories, p = protein) => Array.from({ length: days }, (_, i) => ({ day: ago(i + 1), payload: { calories, protein: p } }));
const lift = (list, name = 'Goblet Squat') => list.map(([n, kg, reps, extra]) => ({ day: ago(n), payload: { sets: { [name]: { kg, reps, sets: 3, ...extra } } } }));
const run = (entries, p = {}, pl = null) => decide({ entries, profile: { ...profile, ...p }, plan: pl, todayIso: T });
const ids = (r) => r.all.map((d) => d.id);
const FLAT = weigh([[21, 80], [14, 80.1], [7, 79.9], [0, 80]]);

describe('günün kararı', () => {
  it('kayıt yokken karar uydurmaz, eksik kaydı söyler', () => {
    const r = run({}, {}, plan);
    expect(r.main.id).toBe('data');
    expect(r.all).toEqual([]);
    expect(r.missing.map((m) => m.id)).toEqual(['workouts', 'mealDays', 'weighIns']);
    expect(decisionContext(r)).toBe('');
  });

  it('kilo düşmüyor ve hedef tutuyorsa kaloriyi 150 azaltır; hedef gerçekten değişir', () => {
    const d = run({ weight: FLAT, meal: eat(14, target) }).all[0];
    expect(d).toMatchObject({ id: 'pace', action: { type: 'calories', calorieAdjust: -150 } });
    expect(calculateCalories({ ...profile, calorieAdjust: -150 })).toBe(target - 150);
    expect(d.action.label).toContain((target - 150).toLocaleString('tr-TR'));
  });

  it('hedefin üstünde yeniyorsa hedefi değiştirmez', () => {
    const d = run({ weight: FLAT, meal: eat(14, target + 300) }).all[0];
    expect(d.id).toBe('pace');
    expect(d.action.type).toBe('go');
  });

  it('çok hızlı kilo kaybında kaloriyi yükseltir', () => {
    const w = weigh([[21, 84], [14, 82.7], [7, 81.3], [0, 80]]);
    expect(run({ weight: w, meal: eat(14, target) }).all[0].action.calorieAdjust).toBe(200);
  });

  it('kas kazanma hedefinde kilo artmıyorsa kaloriyi yükseltir', () => {
    const t = calculateCalories({ ...profile, goal: 'gain' });
    expect(run({ weight: FLAT, meal: eat(14, t) }, { goal: 'gain' }).all[0].action.calorieAdjust).toBe(200);
  });

  it('18 yaş altına, bilinmeyen yaşa, zayıf kişiye ve yeni değişen hedefe kalori kararı vermez', () => {
    const e = { weight: FLAT, meal: eat(14, target) };
    expect(ids(run(e, { age: 16 }))).not.toContain('pace');
    expect(ids(run(e, { age: '' }))).not.toContain('pace');
    expect(ids(run(e, { height: 205 }))).not.toContain('pace');
    expect(ids(run(e, { calorieAdjust: -150, calorieAdjustDay: ago(5) }))).not.toContain('pace');
  });

  it('zayıf kişiye kalori azaltma veya "yolunda" demez, uzmana yönlendirir', () => {
    const up = { weight: weigh([[21, 51.5], [14, 52], [7, 52.5], [0, 53]]), meal: eat(14, 3000) };
    expect(run(up, { goal: 'gain', weight: 53 }).all.some((d) => d.action?.calorieAdjust < 0)).toBe(false);
    const down = { weight: weigh([[21, 55.8], [14, 55.5], [7, 55.3], [0, 55]]), meal: eat(14, 1900) };
    expect(run(down, { weight: 55 }).main).toMatchObject({ id: 'low-weight', action: null });
  });

  it('hızlı kilo kaybını hiçbir durumda "planına devam et" diye geçmez', () => {
    const e = { weight: weigh([[21, 84], [14, 82.7], [7, 81.3], [0, 80]]), meal: eat(14, target), workout: lift([[5, 20, 9], [3, 20, 10], [1, 20, 9]]) };
    for (const p of [{ goal: 'recomp' }, { age: 16 }, { age: '' }, { calorieAdjust: 400 }, { goal: 'gain' }]) {
      const { main } = run(e, p);
      expect(main.tone).toBe('warn');
      expect(main.action?.calorieAdjust ?? 0).toBeGreaterThanOrEqual(0);
    }
    expect(run(e, { age: 16 }).main).toMatchObject({ id: 'fast-loss', action: null });
  });

  it('hedefin çok altında yenmiş görünüyorsa hedefi indirmez, eksik kaydı söyler', () => {
    const d = run({ weight: FLAT, meal: eat(14, 1100) }).main;
    expect(d.title).toBe('Bugün yediğin her şeyi kaydet');
    expect(d.action.type).toBe('go');
  });

  it('hedef değişince eski günleri saymaz', () => {
    const w = weigh([[27, 84], [21, 82.6], [14, 81], [7, 80.4], [0, 79.8]]);
    const r = run({ weight: w, meal: eat(27, target) }, { calorieAdjust: 200, calorieAdjustDay: ago(14) });
    expect(r.all.some((d) => d.action?.type === 'calories')).toBe(false);
  });

  it('protein adımını sınırlar ve 18 yaş altına gram vermez', () => {
    const meal = eat(6, 2400, 90);
    expect(run({ meal }, { weight: 150 }).all.find((d) => d.id === 'protein').title).toBe('Bugün 30 g fazla protein ye');
    expect(ids(run({ meal }, { weight: 100, age: 15 }))).not.toContain('protein');
  });

  it('tekrar aralığının tepesindeki hareketi takılmış saymaz; uzun aradan sonra artış önermez', () => {
    const top = run({ workout: lift([[12, 20, 12], [9, 20, 12], [6, 20, 12], [3, 20, 12]]) }, {}, plan);
    expect(ids(top)).toContain('overload');
    expect(ids(top).some((x) => x.startsWith('stall'))).toBe(false);
    expect(ids(run({ workout: lift([[200, 60, 12]]) }, {}, plan))).not.toContain('overload');
  });

  it('eksik olan yalnızca tartıysa tartı ister', () => {
    const r = run({ meal: eat(6, target), workout: lift([[5, 20, 9], [3, 20, 10], [1, 20, 9]]) }, { trainingFrequency: 1 });
    expect(r.missing.map((m) => m.id)).toEqual(['weighIns']);
    expect(r.main.action.to).toEqual(['progress', 'body']);
  });

  it('hedefi bazal ihtiyacın altına indirmez ve sınırı aşmaz', () => {
    const small = { sex: 'female', weight: 80, height: 160, age: 60, activity: 'low' };
    const p = { ...profile, ...small, calorieAdjust: -300 };
    const t = calculateCalories(p);
    const r = run({ weight: FLAT, meal: eat(14, t) }, p);
    const pace = r.all.find((d) => d.id === 'pace');
    if (pace?.action?.type === 'calories') expect(calculateCalories({ ...p, calorieAdjust: pace.action.calorieAdjust })).toBeGreaterThanOrEqual(calculateBMR(p));
    expect(calculateCalories({ ...profile, calorieAdjust: -5000 })).toBe(target - 400);
  });

  it('protein açığını, bugünü ve eksik günleri saymadan hesaplar', () => {
    const meal = [...eat(5, 2000, 90), { day: T, payload: { calories: 300, protein: 5 } }, { day: ago(6), payload: { calories: 200, protein: 2 } }];
    const d = run({ meal }).all.find((x) => x.id === 'protein');
    expect(d.proof[0]).toEqual(['Ortalaman', '90 g']);
    expect(ids(run({ meal: eat(3, 2000, 90) }))).not.toContain('protein');
  });

  it('takılan hareketi bulur; ilerleyen, hafifletilen ve süreli hareketi saymaz', () => {
    const stall = (list) => ids(run({ workout: lift(list) })).some((x) => x.startsWith('stall'));
    expect(stall([[12, 20, 10], [9, 20, 9], [6, 20, 9], [3, 20, 10]])).toBe(true);
    expect(stall([[12, 20, 8], [9, 20, 9], [6, 20, 10], [3, 20, 11]])).toBe(false);
    expect(stall([[12, 20, 10], [9, 20, 10], [6, 16, 10], [3, 18, 10]])).toBe(false);
    expect(stall([[12, 20, 45, { unit: 'sn' }], [9, 20, 45, { unit: 'sn' }], [6, 20, 45, { unit: 'sn' }], [3, 20, 45, { unit: 'sn' }]])).toBe(false);
    expect(stall([[40, 20, 10], [37, 20, 9], [34, 20, 9], [31, 20, 10]])).toBe(false);
  });

  it('tekrar hedefi dolunca bugünkü ağırlığı söyler; az uykuda bunun yerine hafifletir', () => {
    const workout = lift([[3, 14, 12]]);
    expect(run({ workout }, {}, plan).main).toMatchObject({ id: 'overload', title: 'Goblet Squat: bugün 16 kg dene' });
    const checkin = [{ day: T, payload: { sleep: 5 } }];
    const tired = run({ workout, checkin }, {}, plan);
    expect(tired.main.id).toBe('recovery');
    expect(ids(tired)).not.toContain('overload');
  });

  it('bugün antrenman yapıldıysa yeniden antrenman önermez', () => {
    const r = run({ workout: lift([[3, 14, 12], [0, 16, 9]]), checkin: [{ day: T, payload: { sleep: 5 } }] }, {}, plan);
    expect(r.all.every((d) => d.action?.type !== 'workout')).toBe(true);
    expect(r.main.action?.type).not.toBe('workout');
  });

  it('eğim tek sapan tartıya takılmaz ve az veride sonuç vermez', () => {
    expect(weightTrend(weigh([[21, 80], [0, 78]]), T).perWeek).toBeNull();
    expect(weightTrend(weigh([[6, 80], [3, 79], [0, 78]]), T).perWeek).toBeNull();
    expect(weightTrend(weigh([[28, 82], [21, 81.5], [14, 81], [7, 80.5], [0, 80]]), T).perWeek).toBeCloseTo(-0.5);
    expect(intakeAverage([], ago(7), T)).toEqual({ days: 0, kcal: null, protein: null });
  });
});
