import { describe, it, expect } from 'vitest';
import { computeDiscipline, shiftIso } from '../disciplineStats.js';

// 2026-12-10 bir Perşembe
const TODAY = '2026-12-10';
const wk = (day, kg = 50, reps = 10, sets = 3) => ({ day, payload: { sets: { a: { kg, reps, sets } } } });

describe('computeDiscipline', () => {
  it('boş veride 1. gün ve "start" yorumu döner', () => {
    const r = computeDiscipline({}, { todayIso: TODAY });
    expect(r.journeyDay).toBe(1);
    expect(r.verdict).toBe('start');
    expect(r.week).toHaveLength(7);
    expect(r.week[0].iso).toBe('2026-12-07'); // Pazartesi
  });

  it('yolculuk gününü ilk kayıttan sayar', () => {
    const r = computeDiscipline({ meal: [{ day: shiftIso(TODAY, -46), payload: {} }] }, { todayIso: TODAY });
    expect(r.journeyDay).toBe(47);
  });

  it('gün durumlarını workout / logged / missed / pending / future olarak işaretler', () => {
    const r = computeDiscipline(
      { workout: [wk('2026-12-07')], meal: [{ day: '2026-12-08', payload: {} }] },
      { todayIso: TODAY }
    );
    expect(r.week.map((c) => c.state)).toEqual([
      'workout', 'logged', 'missed', 'pending', 'future', 'future', 'future'
    ]);
    expect(r.weeklyWorkouts).toBe(1);
  });

  it('geçen haftanın aynı aralığıyla hacmi kıyaslar', () => {
    const r = computeDiscipline(
      { workout: [wk('2026-12-01', 40), wk('2026-12-08', 50), wk('2026-12-04', 100)] },
      { todayIso: TODAY }
    );
    // geçen hafta Pzt-Per: sadece 12-01 (1200), 12-04 Cuma aralık dışı
    expect(r.volumeLastWeek).toBe(1200);
    expect(r.volumeThisWeek).toBe(1500);
    expect(r.volumeDelta).toBe(25);
    expect(r.verdict).toBe('up');
  });

  it('hacim düşüşünde "down" der', () => {
    const r = computeDiscipline(
      { workout: [wk('2026-12-02', 100), wk('2026-12-09', 50)] },
      { todayIso: TODAY }
    );
    expect(r.volumeDelta).toBe(-50);
    expect(r.verdict).toBe('down');
  });

  it('protein hedefini tutturan günleri sayar', () => {
    const meals = [
      { day: '2026-12-07', payload: { protein: 80 } },
      { day: '2026-12-07', payload: { protein: 60 } },
      { day: '2026-12-08', payload: { protein: 50 } }
    ];
    const r = computeDiscipline({ meal: meals }, { todayIso: TODAY, target: { protein: 140 } });
    expect(r.proteinDays).toBe(1);
  });
});
