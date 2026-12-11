import React from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Dumbbell,
  Clock,
  Sparkles,
  ArrowRight,
  TrendingUp,
  Activity
} from 'lucide-react';
import { getWorkoutForDay } from '../lib/workoutPlans.js';
import { getWeekDates } from '../lib/calculations.js';
import { calculateWorkoutVolume } from '../lib/exerciseStats.js';

export default function CalendarView({
  day,
  setDay,
  profile,
  entries,
  onNavigateToTraining
}) {
  const weekDates = getWeekDates(day);

  // Calculate week stats
  let completedWorkouts = 0;
  let totalWeekVolume = 0;

  weekDates.forEach((w) => {
    const workouts = entries.workout.filter((e) => e.day === w.date);
    if (workouts.length > 0) {
      completedWorkouts++;
      workouts.forEach((item) => {
        totalWeekVolume += calculateWorkoutVolume(item.payload?.sets || {});
      });
    }
  });

  return (
    <div className="dz-training">
      <header className="dz-pageHead">
        <h2>Haftalık takvim</h2>
        <p>Bu haftanın antrenman ve dinlenme günleri. Bir güne dokunursan o günün antrenmanı açılır.</p>
      </header>

      <ol className="dz-calGrid">
        {weekDates.map((item, idx) => {
          const isSelected = item.date === day;
          const dayWorkouts = entries.workout.filter((e) => e.day === item.date);
          const isDone = dayWorkouts.length > 0;
          const plan = getWorkoutForDay(profile.training || 'home', idx);
          const dayFocus = plan?.focus || '';
          const isRest = idx >= 5;
          return (
            <li key={item.date}>
              <button
                type="button"
                className={`dz-calDay ${isDone ? 'is-done' : ''} ${isRest ? 'is-rest' : ''}`}
                aria-current={isSelected ? 'date' : undefined}
                onClick={() => {
                  setDay(item.date);
                  if (!isRest) onNavigateToTraining();
                }}
              >
                <span className="dz-calDayTop">
                  <small>{item.dayName}</small>
                  {isDone && <CheckCircle2 size={16} aria-hidden="true" />}
                </span>
                <strong className="dz-num">{item.dayNumber}</strong>
                <span className="dz-calFocus">{isRest ? 'Dinlenme' : dayFocus}</span>
                <b>{isDone ? `${dayWorkouts.length} antrenman yapıldı` : isRest ? 'Aktif dinlenme' : 'Planlandı'}</b>
              </button>
            </li>
          );
        })}
      </ol>

      <section className="dz-card">
        <div className="dz-sectionHead">
          <h3>Bu hafta</h3>
        </div>
        <dl className="dz-summary">
          <div>
            <dt>Tamamlanan antrenman</dt>
            <dd className="dz-num">{completedWorkouts} / 5</dd>
          </div>
          <div>
            <dt>Toplam hacim</dt>
            <dd className="dz-num">{totalWeekVolume > 0 ? `${totalWeekVolume.toLocaleString('tr-TR')} kg` : '0 kg'}</dd>
          </div>
          <div>
            <dt>Kalan seans</dt>
            <dd className="dz-num">{completedWorkouts >= 5 ? 'Hedef tamam' : 5 - completedWorkouts}</dd>
          </div>
        </dl>
        <p className="dz-footnote">
          Yorgunluk, stres ya da eklem ağrısı hissettiğinde dinlenme günlerini esnetebilirsin.
        </p>
      </section>

      <section className="dz-card">
        <div className="dz-sectionHead">
          <h3>Dinlenme</h3>
        </div>
        <ul className="dz-history">
          <li>
            <span>
              <b>Cumartesi: aktif dinlenme</b>
              <small>Hafif tempolu yürüyüş ve esneme kan akışını hızlandırır.</small>
            </span>
          </li>
          <li>
            <span>
              <b>Pazar: tam dinlenme</b>
              <small>Ağır efordan kaçın, yeni haftanın öğünlerini planla.</small>
            </span>
          </li>
        </ul>
      </section>
    </div>
  );
}
