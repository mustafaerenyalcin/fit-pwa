import React, { useState, useEffect, useMemo, useCallback, useRef, lazy, Suspense } from 'react';
import { createPortal } from 'react-dom';
import Layout from './components/Layout.jsx';
import AuthScreen, { NewPasswordScreen } from './components/AuthScreen.jsx';
import Onboarding from './components/Onboarding.jsx';
import { Segmented, Skeleton } from './components/ui.jsx';
import TodayView from './views/TodayView.jsx';
import QuickActionDock from './components/QuickActionDock.jsx';
import CommandSpotlight from './components/CommandSpotlight.jsx';

const ActiveWorkoutModal = lazy(() => import('./components/ActiveWorkoutModal.jsx'));
const AiMealLogger = lazy(() => import('./components/AiMealLogger.jsx'));
const SmartMealRecommender = lazy(() => import('./components/SmartMealRecommender.jsx'));
const AdaptiveMacroCoach = lazy(() => import('./components/AdaptiveMacroCoach.jsx'));
const RecoveryStudio = lazy(() => import('./components/RecoveryStudio.jsx'));
const WeeklyReport = lazy(() => import('./components/WeeklyReport.jsx'));
const ProgramGenerator = lazy(() => import('./components/ProgramGenerator.jsx'));
const CustomWorkoutBuilder = lazy(() => import('./components/CustomWorkoutBuilder.jsx'));
const StrengthOverloadCard = lazy(() => import('./components/StrengthOverloadCard.jsx'));
const FastingTimer = lazy(() => import('./components/FastingTimer.jsx'));
const SmartReminders = lazy(() => import('./components/SmartReminders.jsx'));
const LeapWorkoutCatalog = lazy(() => import('./components/LeapWorkoutCatalog.jsx'));
const ToolsView = lazy(() => import('./views/ToolsView.jsx'));

const CalendarView = lazy(() => import('./views/CalendarView.jsx'));
const TrainingView = lazy(() => import('./views/TrainingView.jsx'));
const NutritionView = lazy(() => import('./views/NutritionView.jsx'));
const ProgressView = lazy(() => import('./views/ProgressView.jsx'));
const HabitsView = lazy(() => import('./views/HabitsView.jsx'));
const CoachView = lazy(() => import('./views/CoachView.jsx'));
const SettingsView = lazy(() => import('./views/SettingsView.jsx'));

import { DEFAULT_PLAN_NAME, clearSession, loadDraft } from './lib/workoutSession.js';
import { targets, today, calculateCalories } from './lib/calculations.js';
import { calculateStreak } from './lib/streaks.js';
import { DEFAULT_PROFILE } from './lib/constants.js';
import { getSetting, setSetting, list, add, remove, subscribe } from './lib/store.js';
import { scheduleSync, getAuthState, getSyncState, finishPasswordRecovery } from './lib/supabase.js';
import { getCustomProgram, getWorkoutForDay } from './lib/workoutPlans.js';
import { initTheme } from './lib/notifications.js';
import { setQuotaUserScope } from './lib/aiQuota.js';
import {
  capturePendingFamilyInviteFromUrl,
  getPendingFamilyInvite,
  getFamilyStatus
} from './lib/familyPlan.js';
import {
  capturePendingBuddyNutritionFromUrl,
  getPendingBuddyNutrition
} from './lib/nutritionPlan.js';
import { useNutritionShare } from './lib/useNutritionShare.js';
import { useI18n } from './lib/i18n.js';
import { sounds } from './lib/audio.js';

const CATEGORIES = ['workout', 'meal', 'habit', 'weight', 'supplement', 'checkin', 'report'];
const VALID_TABS = ['today', 'training', 'nutrition', 'coach', 'tools', 'settings'];

const readTabFromHash = () => {
  const h = (typeof window !== 'undefined' ? window.location.hash : '').replace('#', '');
  if (h === 'dashboard') return 'today';
  if (h === 'progress') return 'coach';
  return VALID_TABS.includes(h) ? h : 'today';
};

/* ================================================================== */
/* Kök: oturum durumuna göre ekran seçer                               */
/* ================================================================== */

export default function App() {
  const [auth, setAuth] = useState(getAuthState());

  useEffect(() => {
    initTheme();
    capturePendingFamilyInviteFromUrl();
    capturePendingBuddyNutritionFromUrl();
    const h = () => {
      const next = getAuthState();
      setAuth(next);
      setQuotaUserScope(next?.user?.id || null, { guest: Boolean(next?.user?.isLocal || next?.user?.is_anonymous) });
    };
    window.addEventListener('fit-sync-change', h);
    h();
    return () => window.removeEventListener('fit-sync-change', h);
  }, []);

  if (!auth.ready) return <Splash />;
  if (!auth.user) return <AuthScreen />;
  if (auth.passwordRecovery) return <NewPasswordScreen onDone={finishPasswordRecovery} />;
  return <MainApp key={auth.user.id} />;
}

function Splash({ text }) {
  return (
    <div className="fx-splash">
      <div className="fx-logo fx-logo--xl">
        fit<span>.</span>
      </div>
      {text && <p className="fx-muted">{text}</p>}
    </div>
  );
}

/* ================================================================== */
/* Giriş yapılmış uygulama                                             */
/* ================================================================== */

function readProfile() {
  const raw = getSetting('profile');
  if (!raw) return null;
  try {
    return typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    return null;
  }
}

function readEntries() {
  return Object.fromEntries(CATEGORIES.map((c) => [c, list(c)]));
}

function MainApp() {
  const { t } = useI18n();
  const [tab, setTabState] = useState(readTabFromHash);
  const [day, setDay] = useState(today());
  const [storedProfile, setStoredProfile] = useState(readProfile);
  const [entries, setEntries] = useState(readEntries);
  const [program, setProgram] = useState(getCustomProgram);
  const [syncState, setSyncState] = useState(getSyncState());
  const [waitedForSync, setWaitedForSync] = useState(false);

  const [trainingSection, setTrainingSection] = useState('session');
  const [builderMode, setBuilderMode] = useState('ai');
  const [nutritionSection, setNutritionSection] = useState('log');
  const [coachSection, setCoachSection] = useState(() => {
    const h = window.location.hash.replace('#', '');
    return h === 'progress' ? 'report' : 'ai';
  });

  const [toast, setToast] = useState('');
  const toastTimer = useRef(null);
  const [online, setOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const installed =
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true);

  // Yarım kalan antrenman varsa uygulama açılınca küçük çubuk olarak geri gelir
  const [activeWorkoutPlan, setActiveWorkoutPlan] = useState(() => {
    const draft = loadDraft();
    return draft ? { name: draft.planName } : null;
  });
  const [workoutRun, setWorkoutRun] = useState(0); // 0: açılışta geri gelen taslak
  const [profileRun, setProfileRun] = useState(0);
  const [showOnboardingModal, setShowOnboardingModal] = useState(false);
  const [activeToolId, setActiveToolId] = useState(null);

  const profile = useMemo(() => ({ ...DEFAULT_PROFILE, ...(storedProfile || {}) }), [storedProfile]);

  const showToast = useCallback((msg, ms = 2800) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    if (msg) toastTimer.current = setTimeout(() => setToast(''), ms);
  }, []);

  const startWorkout = (plan) => {
    const draft = loadDraft();
    const other = draft && draft.planName !== (plan?.name || DEFAULT_PLAN_NAME);
    if (other && !window.confirm(`"${draft.planName}" antrenmanın yarım duruyor. Silip yenisine başlansın mı?`)) {
      plan = { name: draft.planName };
    } else if (other) {
      clearSession();
    }
    setActiveWorkoutPlan(plan || {});
    setWorkoutRun((n) => n + 1);
  };

  // Uygulama gece açık kaldıysa seçili gün yeni güne geçer; geçmişe bakan kullanıcıya dokunulmaz
  const lastToday = useRef(today());
  useEffect(() => {
    const roll = () => {
      const previous = lastToday.current;
      const current = today();
      if (current === previous) return;
      lastToday.current = current;
      setDay((d) => (d === previous ? current : d));
    };
    const id = setInterval(roll, 30000);
    document.addEventListener('visibilitychange', roll);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', roll);
    };
  }, []);

  const setTab = useCallback((t, subFeature = null) => {
    const resolvedTab = t === 'progress' ? 'coach' : t;
    setTabState(resolvedTab);
    if (resolvedTab === 'tools' && subFeature) {
      setActiveToolId(subFeature);
    } else if (resolvedTab === 'nutrition' && subFeature) {
      setNutritionSection(subFeature);
    } else if (resolvedTab === 'training' && subFeature) {
      setTrainingSection(subFeature);
    } else if (t === 'progress') {
      setCoachSection(subFeature || 'report');
    } else if (resolvedTab === 'coach' && subFeature) {
      setCoachSection(subFeature);
    }
    if (window.location.hash !== `#${resolvedTab}`) {
      window.history.replaceState(
        null,
        '',
        resolvedTab === 'today' ? window.location.pathname : `#${resolvedTab}`
      );
    }
    window.scrollTo({ top: 0 });
  }, []);

  // Store ve senkronizasyon dinleyicileri
  useEffect(() => {
    const reload = () => {
      setStoredProfile(readProfile());
      setEntries(readEntries());
      setProgram(getCustomProgram());
    };
    const unsubscribe = subscribe(reload);
    const onSync = () => setSyncState(getSyncState());
    const onOnline = () => {
      setOnline(true);
      scheduleSync();
    };
    const onOffline = () => setOnline(false);
    const onHash = () => {
      const h = (typeof window !== 'undefined' ? window.location.hash : '').replace('#', '');
      if (h === 'progress') setCoachSection('report');
      setTabState(readTabFromHash());
    };
    const onVisible = () => document.visibilityState === 'visible' && scheduleSync();

    window.addEventListener('fit-sync-change', onSync);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('hashchange', onHash);
    document.addEventListener('visibilitychange', onVisible);

    // Android donanım geri tuşu: önce açık pencereyi kapat, sonra Ana Sayfa'ya dön, en son uygulamayı arka plana al
    let nativeBackHandle = null;
    import('@capacitor/app')
      .then(({ App: CapApp }) =>
        CapApp.addListener('backButton', () => {
          // En üstteki pencere DOM'da en sonda durur
          const topClose = [...document.querySelectorAll('[aria-modal="true"] .fx-modalClose')].pop();
          if (topClose) {
            topClose.click();
            return;
          }
          const current = readTabFromHash();
          if (current !== 'today') {
            window.location.hash = 'today';
            return;
          }
          CapApp.minimizeApp().catch(() => {});
        })
      )
      .then((h) => {
        nativeBackHandle = h;
      })
      .catch(() => {});

    // Yeni cihazda ilk senkronizasyon gecikirse onboarding'e takılmamak için üst sınır
    const timer = setTimeout(() => setWaitedForSync(true), 8000);

    return () => {
      unsubscribe();
      window.removeEventListener('fit-sync-change', onSync);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('hashchange', onHash);
      document.removeEventListener('visibilitychange', onVisible);
      if (nativeBackHandle) nativeBackHandle.remove();
      clearTimeout(timer);
    };
  }, []);

  // Bekleyen ?family= daveti varsa kullanıcıya hatırlat (otomatik katılım YOK) & aile durumunu eşitle
  useEffect(() => {
    let cancelled = false;
    const currentUser = getAuthState()?.user;
    if (!currentUser?.id) return () => {};

    const processFamily = async () => {
      const pendingCode = capturePendingFamilyInviteFromUrl() || getPendingFamilyInvite();
      if (pendingCode) {
        // Güvenlik: davet bağlantısı ASLA otomatik katılım yapmaz. Kod bekletilir; kullanıcı
        // Ayarlar'daki Aile grubu kartında kuran kişiyi görüp onaylayarak katılır (confirmAndJoinFamily).
        if (!cancelled) {
          showToast(`Aile grubu davetin var (${pendingCode}). Katılmak için Ayarlar'daki Aile grubu bölümünü aç.`, 4800);
        }
        if (typeof window !== 'undefined' && window.location.search.includes('family=')) {
          const url = new URL(window.location.href);
          url.searchParams.delete('family');
          window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
        }
        await getFamilyStatus(currentUser).catch(() => {});
      } else {
        await getFamilyStatus(currentUser).catch(() => {});
      }
    };
    processFamily();
    const pendingBuddyNut = capturePendingBuddyNutritionFromUrl() || getPendingBuddyNutrition();
    if (pendingBuddyNut && !cancelled) {
      setTab('tools', 'buddy');
      if (typeof window !== 'undefined' && window.location.search.includes('squad_nut=')) {
        const url = new URL(window.location.href);
        url.searchParams.delete('squad_nut');
        window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
      }
    }
    return () => {
      cancelled = true;
    };
  }, [showToast, storedProfile?.name, setTab]);

  const [barcodeRequested, setBarcodeRequested] = useState(false);
  const openBarcode = useCallback(() => {
    setBarcodeRequested(true);
    setTab('nutrition', 'log');
  }, [setTab]);
  const clearBarcodeRequest = useCallback(() => setBarcodeRequested(false), []);

  const target = useMemo(() => targets(profile), [profile]);
  const streak = useMemo(() => calculateStreak(entries), [entries]);
  useNutritionShare({ user: getAuthState()?.user, entries, profile, target });
  const todayMeals = useMemo(() => entries.meal.filter((x) => x.day === day), [entries.meal, day]);
  const totals = useMemo(
    () =>
      todayMeals.reduce(
        (a, x) => ({
          calories: a.calories + Number(x.payload?.calories || 0),
          protein: a.protein + Number(x.payload?.protein || 0),
          carbs: a.carbs + Number(x.payload?.carbs || 0),
          fat: a.fat + Number(x.payload?.fat || 0)
        }),
        { calories: 0, protein: 0, carbs: 0, fat: 0 }
      ),
    [todayMeals]
  );

  /* ---------------- Handlers ---------------- */

  const handleSaveProfile = async (next) => {
    try {
      const merged = { ...(storedProfile || {}), ...next };
      // Kişisel kalori düzeltmesi eski hedefe göre hesaplanmıştı
      const changed = ['goal', 'activity'].some((k) => next[k] !== undefined && storedProfile?.[k] !== undefined && next[k] !== storedProfile[k]);
      if (changed) {
        delete merged.calorieAdjust;
        delete merged.calorieAdjustDay;
      }
      setSetting('profile', merged);
      scheduleSync();
      showToast('Profil kaydedildi.');
      return true;
    } catch (e) {
      showToast('Profil kaydedilemedi: ' + e.message);
      return false;
    }
  };

  const handleDecision = (action) => {
    if (action.type === 'go') setTab(...action.to);
    else if (action.type === 'calories') {
      handleSaveProfile({ calorieAdjust: action.calorieAdjust, calorieAdjustDay: today() }).then((saved) => {
        if (saved) showToast(getSetting('nutritionProgram') ? 'Kalori hedefin değişti. Beslenme programını da yenile.' : 'Kalori hedefin değişti.', 5000);
      });
    }
  };

  const handleAddEntry = (category, payload, customDay = null, silent = false) => {
    try {
      const id = add(category, customDay || day, payload);
      scheduleSync();
      if (!silent) showToast('Kaydedildi.');
      return id;
    } catch (e) {
      showToast('Kayıt eklenemedi: ' + e.message);
      return null;
    }
  };

  const handleRemoveEntry = (id, silent = false) => {
    try {
      remove(id);
      scheduleSync();
      if (!silent) showToast('Silindi.');
    } catch (e) {
      showToast('Silinemedi: ' + e.message);
    }
  };

  const handleQuickWaterAdd = (amount) => {
    const todayHabit = entries.habit.find((e) => e.day === day);
    const newWater = Number(todayHabit?.payload?.water || 0) + amount;
    if (todayHabit) remove(todayHabit.id);
    add('habit', day, { ...(todayHabit?.payload || { sleep: 0, steps: 0 }), water: newWater });
    scheduleSync();
    sounds.haptic(10);
    showToast(`+${amount} ml su · toplam ${newWater} ml`);
  };

  // Günde tek alışkanlık kaydı tutulur; yeni kayıt o günün eski kayıtlarının yerine geçer
  const handleSaveHabit = (payload) => {
    entries.habit.filter((e) => e.day === day).forEach((e) => remove(e.id));
    handleAddEntry('habit', payload);
  };

  const handleSaveCheckin = (payload) => {
    const existing = entries.checkin.find((c) => c.day === day);
    if (existing) remove(existing.id);
    handleAddEntry('checkin', payload, day, true);
  };

  const handleSaveReport = (payload) => {
    handleAddEntry('report', payload, today(), true);
    showToast('Haftalık raporun hazır.');
  };

  // Kayıt başarısızsa false döner; antrenman ekranı ve taslak açık kalır
  const handleFinishActiveWorkout = (workoutResult, workoutDay) => {
    if (!handleAddEntry('workout', workoutResult, workoutDay, true)) return false;
    clearSession();
    setActiveWorkoutPlan(null);
    sounds.haptic([20, 40, 20]);
    showToast(`${workoutResult.name} tamamlandı.`, 4000);
    import('./lib/appReview.js')
      .then(({ maybeRequestReview }) => maybeRequestReview((entries.workout?.length || 0) + 1))
      .catch(() => {});
    return true;
  };

  /* ---------------- Onboarding kapısı ---------------- */

  const isLocalUser = Boolean(getAuthState()?.user?.isLocal);
  const firstSyncSettled = isLocalUser || !!syncState.lastSyncAt || !!syncState.error || !online || waitedForSync;
  // Eski sürümden gelen profil (boy+kilo dolu) onboarding'i atlar.
  const legacyComplete = !!(storedProfile && storedProfile.height && storedProfile.weight);
  const needsOnboarding = !storedProfile?.onboarded && !legacyComplete;

  if (needsOnboarding && !firstSyncSettled) {
    return <Splash text="Verilerin yükleniyor…" />;
  }
  if (needsOnboarding) {
    return <Onboarding initialProfile={storedProfile || {}} onComplete={handleSaveProfile} />;
  }

  /* ---------------- Ana ekranlar ---------------- */

  return (
    <Layout tab={tab} setTab={setTab} day={day} setDay={setDay} profile={profile} online={online}>
      <Suspense fallback={<div className="dz-card"><Skeleton lines={5} /></div>}>
      {tab === 'today' && (
        <TodayView
          day={day}
          profile={profile}
          entries={entries}
          target={target}
          totals={totals}
          onStartWorkout={startWorkout}
          onNavigate={setTab}
          onDecision={handleDecision}
          onQuickWaterAdd={handleQuickWaterAdd}
          onQuickMealAdd={(payload) => {
            handleAddEntry('meal', payload);
            showToast(`${payload.name} eklendi (+${payload.protein}g protein)`);
          }}
          onSaveCheckin={handleSaveCheckin}
          onRemoveCheckin={(id) => handleRemoveEntry(id, true)}
        />
      )}

      {tab === 'training' && (
        <div className="fx-stack">
          <Segmented
            value={trainingSection}
            onChange={setTrainingSection}
            options={[
              ['session', t('sub.session')],
              ['programs', t('sub.programs')],
              ['builder', t('sub.builder')],
              ['week', t('sub.week')]
            ]}
          />
          {trainingSection === 'session' && (
            <TrainingView
              key={program?.createdAt || 'default'}
              day={day}
              profile={profile}
              entries={entries}
              onStartActiveWorkout={startWorkout}
              onAddWorkout={(payload) => handleAddEntry('workout', payload)}
              onRemoveWorkout={(id) => handleRemoveEntry(id)}
            />
          )}
          {trainingSection === 'programs' && (
            <LeapWorkoutCatalog
              entries={entries}
              streak={streak}
              onStartWorkout={startWorkout}
            />
          )}
          {trainingSection === 'builder' && (
            <div className="fx-stack">
              <Segmented
                value={builderMode}
                onChange={setBuilderMode}
                options={[
                  ['ai', t('sub.aiBuilder')],
                  ['custom', t('sub.customBuilder')]
                ]}
              />
              {builderMode === 'ai' ? (
                <ProgramGenerator profile={profile} program={program} onDone={() => showToast('Programın hazır.')} />
              ) : (
                <CustomWorkoutBuilder onStartWorkout={startWorkout} />
              )}
            </div>
          )}
          {trainingSection === 'week' && (
            <CalendarView
              day={day}
              setDay={setDay}
              profile={profile}
              entries={entries}
              onNavigateToTraining={() => setTrainingSection('session')}
            />
          )}
        </div>
      )}

      {tab === 'nutrition' && (
        <div className="fx-stack">
          <Segmented
            value={nutritionSection}
            onChange={setNutritionSection}
            options={[
              ['log', t('sub.nutritionLog')],
              ['ai', t('sub.nutritionAi')],
              ['coach', t('sub.nutritionCoach')]
            ]}
          />
          {nutritionSection === 'log' && (
            <NutritionView
              day={day}
              profile={profile}
              entries={entries}
              target={target}
              totals={totals}
              onAddMeal={(payload) => handleAddEntry('meal', payload)}
              onRemoveMeal={(id) => handleRemoveEntry(id)}
              onAddSupplement={(payload) => handleAddEntry('supplement', payload)}
              onRemoveSupplement={(id) => handleRemoveEntry(id)}
              openBarcode={barcodeRequested}
              onBarcodeOpened={clearBarcodeRequest}
            />
          )}
          {nutritionSection === 'ai' && (
            <div className="fx-stack">
              <AiMealLogger profile={profile} onAddMeal={(payload) => handleAddEntry('meal', payload)} />
              <SmartMealRecommender
                totals={totals}
                target={target}
                targetCalories={calculateCalories(profile) || 2200}
                onAddMeal={(payload) => handleAddEntry('meal', payload)}
              />
            </div>
          )}
          {nutritionSection === 'coach' && (
            <AdaptiveMacroCoach profile={profile} entries={entries} target={target} onDecision={handleDecision} />
          )}
        </div>
      )}

      {tab === 'tools' && (
        <ToolsView
          profile={profile}
          entries={entries}
          target={target}
          initialToolId={activeToolId}
          onClearInitialTool={() => setActiveToolId(null)}
          day={day}
          onNavigate={setTab}
          onQuickWaterAdd={handleQuickWaterAdd}
          onSaveProfile={handleSaveProfile}
        />
      )}

      {tab === 'coach' && (
        <div className="fx-stack">
          <Segmented
            value={coachSection}
            onChange={setCoachSection}
            options={[
              ['ai', t('sub.coachChat')],
              ['report', t('sub.report')],
              ['body', t('sub.body')],
              ['habits', t('sub.habits')]
            ]}
          />
          {coachSection === 'ai' && (
            <CoachView profile={profile} entries={entries} target={target} totals={totals} />
          )}
          {coachSection === 'report' && (
            <WeeklyReport profile={profile} entries={entries} target={target} onSaveReport={handleSaveReport} onDecision={handleDecision} onStartWorkout={startWorkout} />
          )}
          {coachSection === 'body' && (
            <div className="fx-stack">
              <ProgressView
                day={day}
                profile={profile}
                entries={entries}
                onAddWeight={(payload) => handleAddEntry('weight', payload)}
                onRemoveWeight={(id) => handleRemoveEntry(id)}
              />
              <button
                type="button"
                className="dz-rowLink"
                onClick={() => setTab('tools', 'body')}
              >
                {t('tools.bodyStudioCta')}
              </button>
            </div>
          )}
          {coachSection === 'habits' && (
            <>
              <SmartReminders totals={totals} target={target} setMessage={showToast} />
              <HabitsView
                day={day}
                profile={profile}
                entries={entries}
                target={target}
                onAddHabit={handleSaveHabit}
                onRemoveHabit={(id) => handleRemoveEntry(id)}
                onQuickWaterAdd={handleQuickWaterAdd}
              />
            </>
          )}
        </div>
      )}

      {tab === 'settings' && (
        <div className="fx-stack">
          <SettingsView
            profileKey={profileRun}
            profile={profile}
            onSaveProfile={handleSaveProfile}
            installed={installed}
            setMessage={showToast}
            onRetakeOnboarding={() => setShowOnboardingModal(true)}
          />
        </div>
      )}
      </Suspense>

      {showOnboardingModal && createPortal(
        <Onboarding
          initialProfile={profile}
          onComplete={async (updatedProfile) => {
            if (!(await handleSaveProfile(updatedProfile))) return;
            setProfileRun((n) => n + 1);
            setShowOnboardingModal(false);
            showToast('Profilin güncellendi.');
          }}
          onCancel={() => setShowOnboardingModal(false)}
        />,
        document.body
      )}

      {activeWorkoutPlan && createPortal(
        <Suspense fallback={null}>
          <ActiveWorkoutModal
            key={workoutRun}
            plan={activeWorkoutPlan}
            day={day}
            startMinimized={workoutRun === 0}
            allWorkouts={entries.workout}
            profile={profile}
            streak={streak.current}
            onFinish={handleFinishActiveWorkout}
            onClose={() => setActiveWorkoutPlan(null)}
          />
        </Suspense>,
        document.body
      )}

      <div role="status">
        {toast && (
          <div className="fx-toast" onClick={() => setToast('')}>
            {toast}
          </div>
        )}
      </div>

      {/* YÜZEN ERGONOMİK HIZLI EYLEM DOCK'I (SPEED DIAL) */}
      {tab === 'today' && !activeWorkoutPlan && !showOnboardingModal && (
        <QuickActionDock
          onQuickWaterAdd={handleQuickWaterAdd}
          onStartWorkout={(plan) => {
            const dayIdx = (new Date(day + 'T12:00:00').getDay() + 6) % 7;
            const targetPlan = plan || getWorkoutForDay(profile.training || 'home', dayIdx);
            startWorkout(targetPlan);
          }}
          onOpenCheckin={() => {
            setTab('today');
            setTimeout(() => {
              window.dispatchEvent(new CustomEvent('fit-open-checkin'));
            }, 60);
          }}
          onOpenBarcode={openBarcode}
          todayPlan={getWorkoutForDay(profile.training || 'home', (new Date(day + 'T12:00:00').getDay() + 6) % 7)}
        />
      )}

      {/* HIZLI KOMUT & ARAÇ SPOTLIGHT PALETİ (Ctrl+K / ⌘K) */}
      <CommandSpotlight
        onNavigate={setTab}
        onQuickWater={handleQuickWaterAdd}
        onStartWorkout={() => {
          const dayIdx = (new Date(day + 'T12:00:00').getDay() + 6) % 7;
          startWorkout(getWorkoutForDay(profile.training || 'home', dayIdx));
        }}
        onOpenBarcode={openBarcode}
      />
    </Layout>
  );
}
