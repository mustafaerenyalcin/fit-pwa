import React, { useState } from 'react';
import { Activity, Sparkles, Flame, Shield, ShieldCheck } from 'lucide-react';
import AthleteHeaderBar from '../components/AthleteHeaderBar.jsx';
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
  const hasStreakAtRisk = !streak.loggedToday && !streak.shieldUsed && streak.current > 0;

  // Bu haftanın 7 günü (Pzt -> Paz) antrenman & beslenme aktivite şeridi
  const weekDaysStrip = React.useMemo(() => {
    const labels = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
    const base = new Date(day + 'T12:00:00');
    const currentMonOffset = (base.getDay() + 6) % 7;
    const monday = new Date(base);
    monday.setDate(base.getDate() - currentMonOffset);

    const workoutDays = new Set((entries.workout || []).map((e) => e.day));
    const mealDays = new Set((entries.meal || []).map((e) => e.day));

    return labels.map((lbl, idx) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + idx);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const hasWorkout = workoutDays.has(iso);
      const hasMeal = mealDays.has(iso);
      return {
        iso,
        label: lbl,
        dayNum: d.getDate(),
        isCurrent: iso === day,
        hasWorkout,
        hasMeal,
        active: hasWorkout || hasMeal
      };
    });
  }, [day, entries.workout, entries.meal]);

  const weeklyWorkoutsDone = weekDaysStrip.filter((d) => d.hasWorkout).length;
  const weeklyGoal = Number(profile?.trainingFrequency) || 4;

  // Günün Yerel Tarih Başlığı (Örn: "12 KASIM ÇARŞAMBA" / "THURSDAY, NOV 12")
  const dateFormatted = new Date(day + 'T12:00:00')
    .toLocaleDateString(locale || 'tr-TR', {
      day: 'numeric',
      month: 'long',
      weekday: 'long'
    })
    .toLocaleUpperCase(locale || 'tr-TR');

  return (
    <div className="fx-zenTodayContainer fx-cleanDashboard animate-fade-in">
      {/* 1. ÜST KART: SPORCU SEVİYESİ + HAFTALIK 7 GÜN SERİ TAKVİMİ (DUOLINGO / APPLE FITNESS TARZI) */}
      <div className="fx-topWelcomeCard">
        <AthleteHeaderBar
          entries={entries}
          profile={profile}
          target={target}
          greeting={greeting}
          onOpenSubscription={() => setShowSubModal(true)}
        />

        <div className="fx-weeklyDaysRow">
          {weekDaysStrip.map((wd) => (
            <div
              key={wd.iso}
              className={`fx-weeklyDayCell ${wd.isCurrent ? 'is-today' : ''} ${wd.hasWorkout ? 'has-workout' : wd.hasMeal ? 'has-meal' : ''}`}
            >
              <small>{wd.label}</small>
              <div className="fx-weeklyDayCircle">
                {wd.hasWorkout ? '💪' : wd.hasMeal ? '🥗' : wd.dayNum}
              </div>
            </div>
          ))}
        </div>
      </div>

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

      {/* 4. HIZLI ERİŞİM KARTLARI (2x2 TEMİZ BENTO) */}
      <div className="fx-sportQuickGrid">
        <button
          type="button"
          className="fx-sportQuickBtn fx-sportQuickBtn--buddy"
          onClick={() => {
            sounds.tap();
            onNavigate('tools', 'buddy');
          }}
        >
          <span className="fx-sportQuickEmoji">🤝</span>
          <div>
            <strong>Gym Buddy</strong>
            <small>Arkadaş & Beslenme</small>
          </div>
        </button>

        <button
          type="button"
          className="fx-sportQuickBtn fx-sportQuickBtn--nutrition"
          onClick={() => {
            sounds.tap();
            setShowBarcodeModal(true);
          }}
        >
          <span className="fx-sportQuickEmoji">📷</span>
          <div>
            <strong>Barkod Okut</strong>
            <small>Anında Makro Bul</small>
          </div>
        </button>

        <button
          type="button"
          className="fx-sportQuickBtn fx-sportQuickBtn--water"
          onClick={() => {
            sounds.tap();
            onNavigate('tools', 'fasting');
          }}
        >
          <span className="fx-sportQuickEmoji">⏳</span>
          <div>
            <strong>Oruç & Tabata</strong>
            <small>16:8 & HIIT Sayaç</small>
          </div>
        </button>

        <button
          type="button"
          className="fx-sportQuickBtn fx-sportQuickBtn--workout"
          onClick={() => {
            sounds.tap();
            onNavigate('coach');
          }}
        >
          <span className="fx-sportQuickEmoji">🤖</span>
          <div>
            <strong>AI Spor Koçu</strong>
            <small>Soru Sor & Tarif</small>
          </div>
        </button>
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
                    ? '▲ Günlük Enerji Check-in Kapat'
                    : '⚡ Sabah Enerji & Uyku Check-in (AI Plan Uyarla)'}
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
