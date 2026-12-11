import React, { useState } from 'react';
import { Sparkles, Users, ScanBarcode, Timer, Bot } from 'lucide-react';
import DisciplineHero from '../components/DisciplineHero.jsx';
import PerformancePanel from '../components/PerformancePanel.jsx';
import HeroWorkoutCard from '../components/HeroWorkoutCard.jsx';
import DailyQuestsCard from '../components/DailyQuestsCard.jsx';
import DailyTelemetryCard from '../components/DailyTelemetryCard.jsx';
import AthleteToolsLaunchpad from '../components/AthleteToolsLaunchpad.jsx';
import DailyCheckin from '../components/DailyCheckin.jsx';
import MuscleRecoveryMap from '../components/MuscleRecoveryMap.jsx';
import SubscriptionModal from '../components/SubscriptionModal.jsx';
import BarcodeScannerModal from '../components/BarcodeScannerModal.jsx';
import AthleteStoryCardModal from '../components/AthleteStoryCardModal.jsx';
import StreakVaultModal from '../components/StreakVaultModal.jsx';
import { getWorkoutForDay } from '../lib/workoutPlans.js';
import { calculateCalories, today } from '../lib/calculations.js';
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
  onQuickWaterAdd,
  onQuickMealAdd,
  onSaveCheckin,
  onRemoveCheckin
}) {
  const { t, locale } = useI18n();
  const [showSubModal, setShowSubModal] = useState(false);
  const [showBarcodeModal, setShowBarcodeModal] = useState(false);
  const [showStoryModal, setShowStoryModal] = useState(false);
  const [showStreakModal, setShowStreakModal] = useState(false);
  const [biometricTab, setBiometricTab] = useState('recovery'); // 'recovery' | 'checkin'

  // Hızlı eylem çekmecesinden veya dış tetikleyiciden 20sn check-in açma dinleyicisi
  React.useEffect(() => {
    const handleOpenCheckin = () => {
      setBiometricTab('checkin');
      const el = document.querySelector('.fx-zenRecoverySection');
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

  return (
    <div className="fx-zenTodayContainer fx-cleanDashboard animate-fade-in">
      {/* 1. DİSİPLİN: seri, yolculuk günü, haftalık şerit */}
      <DisciplineHero
        name={profile?.name || t('today.champ')}
        greeting={greeting}
        level={g.level || 1}
        streak={streak}
        discipline={discipline}
        onOpenStreak={() => setShowStreakModal(true)}
      />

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
        <div className="fx-zenRecoverySection">
          <div className="fx-biometricTabHeader">
            <div className="fx-biometricTabGroup">
              <button
                type="button"
                className={`fx-biometricTabBtn ${biometricTab === 'checkin' ? 'active' : ''}`}
                onClick={() => {
                  sounds.tap();
                  setBiometricTab(biometricTab === 'checkin' ? 'recovery' : 'checkin');
                }}
              >
                <Sparkles size={14} />
                <span>
                  {biometricTab === 'checkin'
                    ? 'Check-in kapat'
                    : 'Sabah check-in: enerji ve uyku'}
                </span>
              </button>
            </div>
          </div>

          {biometricTab === 'checkin' && (
            <div className="fx-biometricTabContent animate-fade-in">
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
            </div>
          )}
        </div>
      )}

      {/* MODALLAR */}
      {showStreakModal && (
        <StreakVaultModal
          streak={streak}
          onClose={() => setShowStreakModal(false)}
        />
      )}

      {showSubModal && (
        <SubscriptionModal onClose={() => setShowSubModal(false)} />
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

      {showStoryModal && (
        <AthleteStoryCardModal
          workoutResult={doneToday[0]?.payload || { name: plan?.name }}
          profile={profile}
          streak={g.streak?.current || 1}
          readinessScore={readiness.score}
          onClose={() => setShowStoryModal(false)}
        />
      )}
    </div>
  );
}
