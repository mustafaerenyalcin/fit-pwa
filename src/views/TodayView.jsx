import React, { useState } from 'react';
import { Sparkles, Users, ScanBarcode, Timer, Bot, ChevronDown } from 'lucide-react';
import AccountNotice from '../components/AccountNotice.jsx';
import { DecisionCard } from '../components/DecisionCard.jsx';
import DisciplineHero from '../components/DisciplineHero.jsx';
import PerformancePanel from '../components/PerformancePanel.jsx';
import HeroWorkoutCard from '../components/HeroWorkoutCard.jsx';
import DailyQuestsCard from '../components/DailyQuestsCard.jsx';
import DailyTelemetryCard from '../components/DailyTelemetryCard.jsx';
import DailyCheckin from '../components/DailyCheckin.jsx';
import BarcodeScannerModal from '../components/BarcodeScannerModal.jsx';
import AthleteStoryCardModal from '../components/AthleteStoryCardModal.jsx';
import StreakVaultModal from '../components/StreakVaultModal.jsx';
import { getWorkoutForDay } from '../lib/workoutPlans.js';
import { calculateCalories, today } from '../lib/calculations.js';
import { decide } from '../lib/decisions.js';
import { calculateGamification } from '../lib/streaks.js';
import { calculateReadiness } from '../lib/readinessEngine.js';
import { computeDiscipline } from '../lib/disciplineStats.js';
import { sounds } from '../lib/audio.js';
import { useI18n } from '../lib/i18n.js';

export default function TodayView({
  day,
  profile,
  entries,
  target,
  totals,
  onStartWorkout,
  onNavigate,
  onDecision,
  onQuickWaterAdd,
  onQuickMealAdd,
  onSaveCheckin,
  onRemoveCheckin
}) {
  const { t, locale } = useI18n();
  const [showBarcodeModal, setShowBarcodeModal] = useState(false);
  const [showStoryModal, setShowStoryModal] = useState(false);
  const [showStreakModal, setShowStreakModal] = useState(false);
  const [biometricTab, setBiometricTab] = useState('recovery'); // 'recovery' | 'checkin'

  // Hızlı eylem çekmecesinden veya dış tetikleyiciden 20sn check-in açma dinleyicisi
  React.useEffect(() => {
    const handleOpenCheckin = () => {
      setBiometricTab('checkin');
      const el = document.querySelector('.dz-checkinCard');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    window.addEventListener('fit-open-checkin', handleOpenCheckin);
    return () => window.removeEventListener('fit-open-checkin', handleOpenCheckin);
  }, []);

  const dayIndex = (new Date(day + 'T12:00:00').getDay() + 6) % 7;
  const plan = getWorkoutForDay(profile.training || 'home', dayIndex);
  const isRest = !plan || plan.rest || !plan.moves;
  const doneToday = entries.workout.filter((e) => e.day === day);
  const isToday = day === today();

  const targetCalories = calculateCalories(profile) || 2200;
  const habit = entries.habit.find((e) => e.day === day)?.payload || {};
  const water = Number(habit.water || 0);

  const hour = new Date().getHours();
  const greeting =
    hour < 6
      ? t('today.greetNight')
      : hour < 12
        ? t('today.greetMorning')
        : hour < 18
          ? t('today.greetDay')
          : t('today.greetEvening');

  const g = calculateGamification(entries, target);
  const readiness = calculateReadiness(entries, profile, target);
  const streak = g.streak || { current: 0 };

  const discipline = React.useMemo(
    () =>
      computeDiscipline(entries, {
        day,
        todayIso: today(),
        target,
        weeklyGoal: Number(profile?.trainingFrequency) || 4
      }),
    [entries, day, target, profile?.trainingFrequency]
  );

  const decision = React.useMemo(
    () => (isToday ? decide({ entries, profile, plan }) : null),
    [isToday, entries, profile, plan]
  );

  return (
    <div className="dz-today">
      {/* GÜNÜN KARARI: kayıtlardan çıkan tek iş */}
      {decision && (
        <DecisionCard
          result={decision}
          onAct={(action) => (action.type === 'workout' ? onStartWorkout(plan) : onDecision(action))}
          onSeeAll={() => onNavigate('progress', 'report')}
        />
      )}

      {/* 1. DİSİPLİN: seri, yolculuk günü, haftalık şerit */}
      <DisciplineHero
        name={profile?.name || t('today.champ')}
        greeting={greeting}
        level={g.level || 1}
        streak={streak}
        discipline={discipline}
        onOpenStreak={() => setShowStreakModal(true)}
      />

      <AccountNotice pendingOnly />

      {/* 3. BUGÜNKÜ ANTRENMAN KARTI (HEVY / NIKE TRAINING TARZI) */}
      <HeroWorkoutCard
        day={day}
        plan={plan}
        isRest={isRest}
        doneToday={doneToday}
        entries={entries}
        profile={profile}
        target={target}
        totals={totals}
        water={water}
        onStartWorkout={onStartWorkout}
        onNavigate={onNavigate}
        onOpenStoryCard={() => setShowStoryModal(true)}
      />

      {/* PERFORMANS: ilerleme ve haftalık karşılaştırma */}
      <PerformancePanel discipline={discipline} readiness={readiness} />

      {/* 2. BESLENME, KALORİ, PROTEİN & SU KARTI (YAZIO / MYFITNESSPAL TARZI) */}
      <DailyTelemetryCard
        day={day}
        entries={entries}
        profile={profile}
        target={target}
        totals={totals}
        targetCalories={targetCalories}
        targetProtein={target.protein || 140}
        water={water}
        targetWater={target.water || 2500}
        onQuickWaterAdd={onQuickWaterAdd}
        onQuickMealAdd={onQuickMealAdd}
        onOpenBarcode={() => setShowBarcodeModal(true)}
        onNavigate={onNavigate}
      />

      {/* 4. HIZLI EYLEMLER */}
      <div className="dz-actions">
        {[
          ['buddy', Users, () => onNavigate('tools', 'buddy')],
          ['barcode', ScanBarcode, () => setShowBarcodeModal(true)],
          ['timers', Timer, () => onNavigate('tools', 'fasting')],
          ['coach', Bot, () => onNavigate('coach')]
        ].map(([key, Icon, go]) => (
          <button
            key={key}
            type="button"
            className="dz-action"
            onClick={() => {
              sounds.tap();
              go();
            }}
          >
            <span className="dz-actionIcon" aria-hidden="true">
              <Icon size={18} />
            </span>
            <span>
              <strong>{t(`dz.quick.${key}`)}</strong>
              <small>{t(`dz.quick.${key}Sub`)}</small>
            </span>
          </button>
        ))}
      </div>

      {/* 5. GÜNLÜK 5 GÖREV LİSTESİ */}
      <DailyQuestsCard
        day={day}
        plan={plan}
        entries={entries}
        target={target}
        totals={totals}
        water={water}
        onStartWorkout={onStartWorkout}
        onNavigate={onNavigate}
        onQuickWaterAdd={onQuickWaterAdd}
      />

      {/* 6. İSTEĞE BAĞLI GÜNLÜK ENERJİ CHECK-IN (AÇILIR KUTU) */}
      {isToday && (
        <section className="dz-card dz-checkinCard">
          <button
            type="button"
            className="dz-disclosure"
            aria-expanded={biometricTab === 'checkin'}
            onClick={() => {
              sounds.tap();
              setBiometricTab(biometricTab === 'checkin' ? 'recovery' : 'checkin');
            }}
          >
            <span className="dz-actionIcon" aria-hidden="true">
              <Sparkles size={18} />
            </span>
            <span>
              <strong>Sabah check-in</strong>
              <small>Enerji, uyku ve ağrıya göre günü planla</small>
            </span>
            <ChevronDown size={18} aria-hidden="true" className="dz-disclosureIcon" />
          </button>
          {biometricTab === 'checkin' && (
            <DailyCheckin
              day={day}
              profile={profile}
              entries={entries}
              target={target}
              todayPlan={plan}
              onStartWorkout={onStartWorkout}
              onSave={(payload) => {
                onSaveCheckin(payload);
                setBiometricTab('recovery');
              }}
              onRemove={onRemoveCheckin}
            />
          )}
        </section>
      )}

      {/* MODALLAR */}
      {showStreakModal && (
        <StreakVaultModal
          streak={streak}
          onClose={() => setShowStreakModal(false)}
        />
      )}

      {showBarcodeModal && (
        <BarcodeScannerModal
          onAddMeal={(foodItem) => {
            if (onQuickMealAdd) {
              onQuickMealAdd({
                category: 'Öğün',
                name: foodItem.name,
                calories: foodItem.calories,
                protein: foodItem.protein,
                carbs: foodItem.carbs,
                fat: foodItem.fat
              });
            }
            setShowBarcodeModal(false);
          }}
          onClose={() => setShowBarcodeModal(false)}
        />
      )}

      {showStoryModal && doneToday[0] && (
        <AthleteStoryCardModal
          workout={doneToday[0].payload}
          userName={profile?.name}
          streak={streak.current}
          onClose={() => setShowStoryModal(false)}
        />
      )}
    </div>
  );
}
