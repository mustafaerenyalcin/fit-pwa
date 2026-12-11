import React, { useState, useMemo, useEffect } from 'react';
import {
  Dumbbell,
  Play,
  Check,
  Trash2,
  HelpCircle,
  TrendingUp,
  Award,
  Calculator,
  SlidersHorizontal,
  Minus,
  Plus,
  Layers
} from 'lucide-react';
import ExerciseVisual from '../components/ExerciseVisual.jsx';
import EmptyState from '../components/EmptyState.jsx';
import { homePlans, gymPlans, getCustomTrainingDays } from '../lib/workoutPlans.js';
import {
  calculatePersonalRecords,
  getProgressiveOverloadAdvice,
  getSmartExerciseDefaults
} from '../lib/exerciseStats.js';
import { calculateOneRepMax } from '../lib/calculations.js';
import { resolveExerciseMedia } from '../lib/exerciseMedia.js';
import { sounds } from '../lib/audio.js';
import { useI18n } from '../lib/i18n.js';

export default function TrainingView({
  day,
  profile,
  entries,
  onStartActiveWorkout,
  onAddWorkout,
  onRemoveWorkout
}) {
  const { t } = useI18n();
  const [guide, setGuide] = useState(null);
  const [editingKey, setEditingKey] = useState(null);
  const [checkedMoves, setCheckedMoves] = useState({});
  const [session, setSession] = useState({});
  const [savedPlanBanner, setSavedPlanBanner] = useState('');
  const [workoutNote, setWorkoutNote] = useState('');
  const [planMode, setPlanMode] = useState(() =>
    getCustomTrainingDays().length ? 'ai' : profile.training || 'home'
  );
  const [showAllDays, setShowAllDays] = useState(false);

  // 1RM Calculator State
  const [calcWeight, setCalcWeight] = useState(15);
  const [calcReps, setCalcReps] = useState(10);
  const [calculated1RM, setCalculated1RM] = useState(null);

  const customDays = getCustomTrainingDays();
  const effectiveMode = planMode === 'ai' && !customDays.length ? profile.training || 'home' : planMode;
  const currentPlans = effectiveMode === 'ai' ? customDays : effectiveMode === 'gym' ? gymPlans : homePlans;
  const personalRecords = calculatePersonalRecords(entries.workout);
  const prEntries = Object.entries(personalRecords).filter(([_, data]) => data.maxWeight > 0);

  // Bugünün haftanın gününe en uygun antrenman gününü otomatik seç
  const defaultDayIdx = useMemo(() => {
    if (!currentPlans.length) return 0;
    const weekday = (new Date(day + 'T12:00:00').getDay() + 6) % 7;
    const exact = currentPlans.findIndex((p) => Number(p.day) === weekday);
    return exact >= 0 ? exact : 0;
  }, [currentPlans, day]);

  const [selectedDayIdx, setSelectedDayIdx] = useState(defaultDayIdx);

  useEffect(() => {
    setSelectedDayIdx(defaultDayIdx);
    setEditingKey(null);
    setGuide(null);
  }, [effectiveMode, defaultDayIdx]);

  const safeDayIdx = Math.min(selectedDayIdx, Math.max(0, currentPlans.length - 1));
  const displayedPlans = showAllDays
    ? currentPlans.map((plan, idx) => ({ plan, idx }))
    : currentPlans[safeDayIdx]
      ? [{ plan: currentPlans[safeDayIdx], idx: safeDayIdx }]
      : [];

  const updateExerciseMetric = (key, field, nextVal, baseDefaults) => {
    const min = field === 'sets' ? 1 : 0;
    const max = field === 'sets' ? 10 : field === 'reps' ? 120 : 400;
    const clamped = Math.min(max, Math.max(min, Number(nextVal) || 0));
    setSession((prev) => ({
      ...prev,
      [key]: {
        kg: prev[key]?.kg ?? baseDefaults.kg,
        reps: prev[key]?.reps ?? baseDefaults.reps,
        sets: prev[key]?.sets ?? baseDefaults.sets,
        [field]: clamped
      }
    }));
  };

  const toggleMoveChecked = (key) => {
    sounds.tap();
    setCheckedMoves((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="dz-training">
      <header className="dz-pageHead">
        <h2>{t('tr.title')}</h2>
        <p>{t('tr.sub')}</p>
      </header>

      <div className="dz-seg" role="group" aria-label="Program türü">
        {customDays.length > 0 && (
          <button
            type="button"
            className="dz-segBtn"
            aria-pressed={effectiveMode === 'ai'}
            onClick={() => setPlanMode('ai')}
          >
            {t('tr.myProgram')} · {customDays.length} {t('tr.days')}
          </button>
        )}
        <button
          type="button"
          className="dz-segBtn"
          aria-pressed={effectiveMode === 'home'}
          onClick={() => setPlanMode('home')}
        >
          {t('tr.homePlan')}
        </button>
        <button
          type="button"
          className="dz-segBtn"
          aria-pressed={effectiveMode === 'gym'}
          onClick={() => setPlanMode('gym')}
        >
          {t('tr.gymPlan')}
        </button>
      </div>

      {currentPlans.length > 1 && (
        <div className="dz-dayTabs" role="tablist" aria-label="Program günleri">
          {currentPlans.map((p, idx) => {
            const shortName = (p.name || `Gün ${idx + 1}`).split('·')[0].trim();
            const isTodayMatch = idx === defaultDayIdx;
            const isSelected = !showAllDays && safeDayIdx === idx;
            const doneToday = entries.workout.some((e) => e.day === day && e.payload?.name === p.name);
            return (
              <button
                key={p.name}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={`dz-dayTab ${doneToday ? 'is-done' : ''}`}
                onClick={() => {
                  sounds.tap();
                  setShowAllDays(false);
                  setSelectedDayIdx(idx);
                }}
              >
                {doneToday && <Check size={14} aria-hidden="true" />}
                <span>{shortName}</span>
                {isTodayMatch && !doneToday && <small>Bugün</small>}
              </button>
            );
          })}
          <button
            type="button"
            className="dz-dayTab"
            aria-pressed={showAllDays}
            onClick={() => {
              sounds.tap();
              setShowAllDays((v) => !v);
            }}
          >
            <Layers size={14} aria-hidden="true" />
            <span>{showAllDays ? 'Tek gün' : `Tüm hafta (${currentPlans.length})`}</span>
          </button>
        </div>
      )}

      <div className={`dz-planGrid ${showAllDays ? 'is-week' : ''}`}>
        {displayedPlans.map(({ plan, idx: i }) => {
          const isDoneToday = entries.workout.some((e) => e.day === day && e.payload?.name === plan.name);
          const resolvedMoves = plan.moves.map((move) => {
            const n = move.name || move[0];
            const reps = move.sets || move[1];
            const muscle = move.muscle || move[2] || 'Kas';
            const tip = move.tip || move[3] || '';
            const mistakes = move.commonMistakes || '';
            const key = i + '|' + n;
            const lastWorkout = entries.workout.find((e) => e.payload?.sets?.[n]);
            const prevSet = lastWorkout?.payload?.sets?.[n];
            const media = resolveExerciseMedia(n);
            const defaults = getSmartExerciseDefaults(move, prevSet, media.equipmentTr);
            const currentVal = {
              kg: session[key]?.kg ?? defaults.kg,
              reps: session[key]?.reps ?? defaults.reps,
              sets: session[key]?.sets ?? defaults.sets
            };
            return {
              move,
              n,
              reps,
              muscle,
              tip,
              mistakes,
              key,
              prevSet,
              media,
              defaults,
              currentVal,
              isChecked: !!checkedMoves[key],
              pr: personalRecords[n],
              advice: prevSet ? getProgressiveOverloadAdvice(prevSet, reps) : null
            };
          });
          const checkedCount = resolvedMoves.filter((m) => m.isChecked).length;
          const totalMoves = resolvedMoves.length;
          const pct = totalMoves > 0 ? Math.round((checkedCount / totalMoves) * 100) : 0;

          const saveDay = () => {
            sounds.tap();
            const sets = {};
            const itemsToSave = checkedCount > 0 ? resolvedMoves.filter((m) => m.isChecked) : resolvedMoves;
            itemsToSave.forEach((m) => {
              sets[m.n] = {
                kg: Number(m.currentVal.kg) || 0,
                reps: Number(m.currentVal.reps) || 10,
                sets: Number(m.currentVal.sets) || 3
              };
            });
            onAddWorkout({ name: plan.name, note: workoutNote, sets });
            setWorkoutNote('');
            setCheckedMoves({});
            setEditingKey(null);
            setSavedPlanBanner(plan.name);
            setTimeout(() => setSavedPlanBanner(''), 3500);
          };

          return (
            <section key={plan.name} className="dz-card dz-plan">
              <header className="dz-planHeader">
                <div>
                  <h3>{plan.name}</h3>
                  <p>
                    {plan.focus} · {totalMoves} hareket
                  </p>
                </div>
                <button type="button" className="fx-btn fx-btn--primary" onClick={() => onStartActiveWorkout(plan)}>
                  <Play size={16} fill="currentColor" aria-hidden="true" /> {t('tr.start')}
                </button>
              </header>

              <div className="dz-planProgress">
                <div className="dz-chips">
                  {isDoneToday && (
                    <span className="dz-chip dz-chip--up">
                      <Check size={13} aria-hidden="true" /> Bugün tamamlandı
                    </span>
                  )}
                  <span className="dz-chip dz-chip--accent">+150 XP</span>
                  <span className="dz-chip">~{Math.max(220, totalMoves * 55)} kcal</span>
                  <span className="dz-chip">
                    {checkedCount}/{totalMoves} yapıldı
                  </span>
                </div>
                <span className="dz-bar dz-bar--thin" aria-label={`%${pct}`}>
                  <span style={{ width: `${pct}%` }} />
                </span>
              </div>

              <ol className="dz-exList">
                {resolvedMoves.map((item, j) => {
                  const { n, reps, muscle, tip, mistakes, key, prevSet, media, defaults, currentVal, isChecked, pr, advice } =
                    item;
                  const isEditing = editingKey === key;
                  const isGuide = guide === key;
                  const weightLabel = Number(currentVal.kg) === 0 ? 'vücut ağırlığı' : `${currentVal.kg} kg`;
                  const repUnit = defaults.isTimeBased ? ' sn' : '';
                  const steppers = [
                    ['kg', 'Ağırlık (kg)', 2.5, { min: 0, step: 0.5 }],
                    ['reps', defaults.isTimeBased ? 'Süre (sn)' : 'Tekrar', defaults.isTimeBased ? 5 : 1, { min: 1, max: 120 }],
                    ['sets', 'Set', 1, { min: 1, max: 10 }]
                  ];
                  return (
                    <li key={key} className={`dz-ex ${isChecked ? 'is-checked' : ''}`}>
                      <div className="dz-exRow">
                        <button
                          type="button"
                          className="dz-exThumb"
                          onClick={() => setGuide(isGuide ? null : key)}
                          aria-label={`${n} form rehberi`}
                        >
                          <img src={media.frame1} alt="" loading="lazy" />
                          <span>{j + 1}</span>
                        </button>
                        <div className="dz-exInfo">
                          <b>{n}</b>
                          <small>
                            {muscle} · {media.equipmentTr} · hedef {reps}
                          </small>
                          {pr && pr.maxWeight > 0 && (
                            <span className="dz-exPr">
                              <Award size={12} aria-hidden="true" /> Rekor {pr.maxWeight} kg
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="dz-exActions">
                        <button
                          type="button"
                          className="dz-exBtn"
                          aria-expanded={isEditing}
                          onClick={() => {
                            sounds.tap();
                            setEditingKey(isEditing ? null : key);
                          }}
                        >
                          <SlidersHorizontal size={14} aria-hidden="true" />
                          <span className="dz-num">
                            {currentVal.sets}×{currentVal.reps}
                            {repUnit} · {weightLabel}
                          </span>
                        </button>
                        <button
                          type="button"
                          className="dz-exBtn"
                          aria-expanded={isGuide}
                          onClick={() => setGuide(isGuide ? null : key)}
                        >
                          <HelpCircle size={14} aria-hidden="true" /> Form
                        </button>
                        <button
                          type="button"
                          className="dz-exBtn dz-exCheck"
                          aria-pressed={isChecked}
                          onClick={() => toggleMoveChecked(key)}
                        >
                          <Check size={15} aria-hidden="true" /> {isChecked ? 'Yapıldı' : 'Yaptım'}
                        </button>
                      </div>

                      {isEditing && (
                        <div className="dz-stepper">
                          {steppers.map(([field, label, step, attrs]) => (
                            <div key={field} className="dz-stepperField">
                              <small>{label}</small>
                              <div className="dz-stepperCtrl">
                                <button
                                  type="button"
                                  onClick={() => updateExerciseMetric(key, field, Number(currentVal[field]) - step, defaults)}
                                  aria-label={`${label} azalt`}
                                >
                                  <Minus size={14} aria-hidden="true" />
                                </button>
                                <input
                                  type="number"
                                  {...attrs}
                                  value={currentVal[field]}
                                  onChange={(e) => updateExerciseMetric(key, field, e.target.value, defaults)}
                                  aria-label={`${n} ${label}`}
                                />
                                <button
                                  type="button"
                                  onClick={() => updateExerciseMetric(key, field, Number(currentVal[field]) + step, defaults)}
                                  aria-label={`${label} artır`}
                                >
                                  <Plus size={14} aria-hidden="true" />
                                </button>
                              </div>
                            </div>
                          ))}
                          <div className="dz-pills">
                            {[0, 5, 10, 15, 20].map((w) => (
                              <button
                                key={w}
                                type="button"
                                className={`dz-pill ${Number(currentVal.kg) === w ? 'is-active' : ''}`}
                                aria-pressed={Number(currentVal.kg) === w}
                                onClick={() => updateExerciseMetric(key, 'kg', w, defaults)}
                              >
                                {w === 0 ? 'Vücut ağ.' : `${w} kg`}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {isGuide && (
                        <div className="dz-guide">
                          <ExerciseVisual name={n} />
                          <div className="dz-guideText">
                            <b>Doğru uygulama</b>
                            <p>{tip}</p>
                            {mistakes && (
                              <>
                                <b>Yaygın hatalar</b>
                                <p>{mistakes}</p>
                              </>
                            )}
                            <small>2–3 tekrar rezervde bırak; hareketi yavaş ve kontrollü uygula.</small>
                          </div>
                        </div>
                      )}

                      {advice && advice.shouldIncrease && (
                        <p className="dz-exTip">
                          <TrendingUp size={14} aria-hidden="true" /> {advice.reason}
                        </p>
                      )}
                      {prevSet && (
                        <small className="dz-exLast">
                          Son kayıt: {prevSet.kg > 0 ? `${prevSet.kg} kg` : 'vücut ağırlığı'} × {prevSet.reps} ({prevSet.sets} set)
                        </small>
                      )}
                    </li>
                  );
                })}
              </ol>

              <footer className="dz-planFooter">
                <p>
                  <b>
                    {checkedCount > 0
                      ? `${checkedCount}/${totalMoves} hareket işaretlendi`
                      : `${totalMoves} hareket, önerilen değerlerle hazır`}
                  </b>
                  <small>
                    {checkedCount > 0
                      ? 'Yalnızca işaretlediklerin kaydedilir.'
                      : 'Canlı antrenman yapmadıysan günü tek dokunuşla kaydedebilirsin.'}
                  </small>
                </p>
                {savedPlanBanner === plan.name && (
                  <p className="dz-savedMsg" role="status">
                    <Check size={15} aria-hidden="true" /> Kaydedildi
                  </p>
                )}
                <button type="button" className="fx-btn fx-btn--ghost fx-btn--block" onClick={saveDay}>
                  <Check size={16} aria-hidden="true" />
                  {checkedCount > 0 ? `Seçili ${checkedCount} hareketi kaydet` : 'Günü kaydet'}
                </button>
              </footer>
            </section>
          );
        })}
      </div>

      <section className="dz-card">
        <div className="dz-sectionHead">
          <h3>Son antrenmanlar</h3>
        </div>
        {entries.workout.length ? (
          <ul className="dz-history">
            {entries.workout.slice(0, 25).map((e) => (
              <li key={e.id}>
                <span>
                  <b>{e.payload?.name}</b>
                  <small>
                    {e.day} · {Object.keys(e.payload?.sets || {}).length} hareket
                    {e.payload?.durationSeconds ? ` · ${Math.floor(e.payload.durationSeconds / 60)} dk` : ''}
                    {e.payload?.totalVolume ? ` · ${e.payload.totalVolume.toLocaleString('tr-TR')} kg hacim` : ''}
                    {e.payload?.note ? ` · ${e.payload.note}` : ''}
                  </small>
                </span>
                <button type="button" className="dz-iconBtn" onClick={() => onRemoveWorkout(e.id)} aria-label="Kaydı sil">
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={Dumbbell}
            title="Henüz antrenman kaydı yok"
            description="Bir program seçip canlı antrenman başlat ya da günü kaydet."
          />
        )}
      </section>
    </div>
  );
}
