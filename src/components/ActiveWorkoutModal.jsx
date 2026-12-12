import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Minus, Pause, Play, Plus, TimerReset, Volume2, VolumeX } from 'lucide-react';
import ExerciseVisual from './ExerciseVisual.jsx';
import WorkoutSummaryCard from './WorkoutSummaryCard.jsx';
import { Bar, Field, Pills, useDialog } from './ui.jsx';
import { getProgressiveOverloadAdvice } from '../lib/exerciseStats.js';
import { getDetailedExerciseGuide } from '../lib/exerciseGuide.js';
import { calculatePlateLoadout, convertWeight } from '../lib/calculations.js';
import {
  SET_TYPES,
  addSet,
  addWarmup,
  clearSession,
  createSession,
  elapsedSeconds,
  loadSession,
  removeLastSet,
  saveSession,
  sessionStats,
  swapExercise,
  toWorkoutEntry,
  toggleDouble,
  togglePause,
  toggleSet,
  updateSet
} from '../lib/workoutSession.js';
import { sounds } from '../lib/audio.js';
import { useWakeLock } from '../lib/useWakeLock.js';
import { useI18n } from '../lib/i18n.js';
import { scheduleRestEndNotification, cancelRestEndNotification } from '../lib/notifications.js';

const REST_OPTIONS = [45, 60, 90, 120, 180];
const TYPE_LABELS = { normal: 'normal set', warmup: 'ısınma seti', drop: 'drop set' };
const TYPE_SHORT = { warmup: 'I', drop: 'D' };

const clock = (secs) => {
  const h = Math.floor(secs / 3600);
  const mmss = `${String(Math.floor((secs % 3600) / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
  return h ? `${h}:${mmss}` : mmss;
};

const setText = (p, time) => (p.kg > 0 ? `${p.kg} kg × ${p.reps}` : `${p.reps} ${time ? 'sn' : 'tekrar'}`);

export default function ActiveWorkoutModal({ plan, day, startMinimized = false, allWorkouts = [], profile, streak, onFinish, onClose }) {
  const { t } = useI18n();
  const [session, setSession] = useState(() => loadSession(plan.name) || createSession(plan, allWorkouts, Date.now(), day));
  const [exIndex, setExIndex] = useState(0);
  const [now, setNow] = useState(Date.now);
  const [view, setView] = useState('sets'); // 'sets' | 'summary'
  const [minimized, setMinimized] = useState(startMinimized);
  const [restLength, setRestLength] = useState(90);
  const [restEndsAt, setRestEndsAt] = useState(null);
  const [restOver, setRestOver] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [barKg, setBarKg] = useState(20);

  useWakeLock(!minimized && view === 'sets');
  useEffect(() => saveSession(session), [session]);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = setInterval(tick, 500);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);

  // Telefon kilitliyken de haber verebilmek için dinlenme bitişi yerel bildirim olarak planlanır
  useEffect(() => {
    if (!restEndsAt) return undefined;
    scheduleRestEndNotification(restEndsAt);
    return () => {
      cancelRestEndNotification();
    };
  }, [restEndsAt]);

  const restLeft = restEndsAt ? Math.max(0, Math.ceil((restEndsAt - now) / 1000)) : 0;
  const restDone = Boolean(restEndsAt) && restLeft === 0;
  useEffect(() => {
    if (!restDone) return;
    setRestEndsAt(null);
    setRestOver(true);
    sounds.haptic([200, 100, 200]);
    if (soundOn) {
      sounds.chime();
      sounds.speak(t('wm.voiceRestDone'));
    }
  }, [restDone]);

  const seconds = elapsedSeconds(session, now);
  const { done, total } = sessionStats(session);
  const ex = session.exercises[exIndex] || session.exercises[0];
  const advice = ex.previous ? getProgressiveOverloadAdvice(ex.previous, ex.targetReps) : null;
  const guide = getDetailedExerciseGuide(ex.name, ex.muscle, ex.tip);
  const plateKg = Number((ex.sets.find((s) => !s.done && Number(s.kg) > 0) || ex.sets.find((s) => Number(s.kg) > 0))?.kg) || 0;
  const plates = calculatePlateLoadout(plateKg, barKg).perSide;
  const isLast = exIndex === session.exercises.length - 1;
  const imperial = profile?.unitSystem === 'imperial';

  const startRest = (secs) => {
    const at = Date.now();
    setNow(at);
    setRestOver(false);
    setRestEndsAt(at + secs * 1000);
  };
  const markSet = (i) => {
    const willBeDone = !ex.sets[i].done;
    setSession((s) => toggleSet(s, exIndex, i));
    if (willBeDone) {
      sounds.haptic([30]);
      startRest(restLength);
    }
  };
  const discard = () => {
    if (done && !window.confirm('İşaretlediğin setler silinsin mi?')) return;
    clearSession();
    onClose();
  };
  const dialog = useDialog(() => setMinimized(true), !minimized);
  const firstView = useRef(true);
  useEffect(() => {
    if (firstView.current) firstView.current = false;
    else dialog.ref.current?.focus();
  }, [view]);

  if (minimized) {
    return (
      <button type="button" className="dz-liveMini" autoFocus={!startMinimized} lang="tr" onClick={() => setMinimized(false)}>
        <span className="dz-rowText">
          <b>{session.planName}</b>
          <small>
            {clock(seconds)} · {done}/{total} set{restLeft > 0 ? ` · dinlenme ${restLeft} sn` : ''}
          </small>
        </span>
        Devam et
      </button>
    );
  }

  return (
    <div className="dz-live dz-page" role="dialog" aria-modal="true" aria-label={session.planName} lang="tr" {...dialog}>
      <p className="sr-only" role="status">{restOver ? 'Dinlenme bitti' : ''}</p>
      <header className="dz-liveHead">
        <button type="button" className="dz-iconBtn fx-modalClose" onClick={() => setMinimized(true)} aria-label="Antrenmanı küçült">
          <ChevronDown size={22} aria-hidden="true" />
        </button>
        <div className="dz-liveTitle">
          <b>{session.planName}</b>
          <span className="dz-num">{clock(seconds)}</span>
        </div>
        <button
          type="button"
          className="dz-iconBtn"
          onClick={() => setSession((s) => togglePause(s))}
          aria-label={session.pausedAt ? 'Süreyi devam ettir' : 'Süreyi duraklat'}
        >
          {session.pausedAt ? <Play size={20} aria-hidden="true" /> : <Pause size={20} aria-hidden="true" />}
        </button>
        {view === 'sets' && (
          <button type="button" className="fx-btn fx-btn--ghost" onClick={() => setView('summary')}>
            Bitir
          </button>
        )}
      </header>

      <div className="dz-liveBody">
        {view === 'summary' ? (
          <WorkoutSummaryCard
            session={session}
            seconds={seconds}
            workouts={allWorkouts}
            userName={profile?.name}
            streak={streak}
            onNote={(note) => setSession((s) => ({ ...s, note }))}
            onBack={() => setView('sets')}
            onDiscard={discard}
            onSave={() => {
              if (onFinish(toWorkoutEntry(session), session.day)) sounds.success();
            }}
          />
        ) : (
          <div className="dz-stack">
            <nav className="dz-liveSteps" aria-label="Hareketler">
              {session.exercises.map((item, i) => {
                const complete = item.sets.every((s) => s.done);
                return (
                  <button
                    key={`${item.name}-${i}`}
                    type="button"
                    className={complete ? 'is-done' : ''}
                    aria-current={i === exIndex ? 'step' : undefined}
                    aria-label={`${i + 1}. ${item.name}${complete ? ', tamamlandı' : ''}`}
                    onClick={() => setExIndex(i)}
                  >
                    {complete ? <Check size={16} aria-hidden="true" /> : i + 1}
                  </button>
                );
              })}
            </nav>

            <div>
              <h2 className="dz-liveName">{ex.name}</h2>
              <p className="dz-sub">
                {t('wm.target')} {ex.targetReps}
                {ex.previous && `. Son: ${setText(ex.previous, ex.isTimeBased)}`}
              </p>
            </div>

            {advice && (
              <div className={`dz-msg ${advice.shouldIncrease ? 'dz-msg--up' : ''}`}>
                {advice.reason}
                {advice.shouldIncrease && (
                  <button
                    type="button"
                    className="dz-linkBtn"
                    onClick={() =>
                      setSession((s) =>
                        ex.sets.reduce(
                          (acc, set, i) => (set.done || set.type !== 'normal' ? acc : updateSet(acc, exIndex, i, 'kg', String(advice.suggestedKg))),
                          s
                        )
                      )
                    }
                  >
                    {advice.suggestedKg} kg yap
                  </button>
                )}
              </div>
            )}

            <section className="dz-card">
              <table className="dz-setTable">
                <thead>
                  <tr>
                    <th scope="col">Set</th>
                    <th scope="col">{ex.isDoubleDumbbell ? 'Kg (tek)' : 'Kg'}</th>
                    <th scope="col">{ex.isTimeBased ? 'Saniye' : 'Tekrar'}</th>
                    <th scope="col">Bitti</th>
                  </tr>
                </thead>
                <tbody>
                  {ex.sets.map((set, i) => (
                    <tr key={i} className={set.done ? 'is-done' : ''}>
                      <td>
                        <button
                          type="button"
                          className="dz-iconBtn"
                          aria-label={`${i + 1}. set, ${TYPE_LABELS[set.type]}. Türünü değiştir`}
                          onClick={() =>
                            setSession((s) =>
                              updateSet(s, exIndex, i, 'type', SET_TYPES[(SET_TYPES.indexOf(set.type) + 1) % SET_TYPES.length])
                            )
                          }
                        >
                          {TYPE_SHORT[set.type] || i + 1}
                        </button>
                      </td>
                      {['kg', 'reps'].map((field) => (
                        <td key={field}>
                          <input
                            className="dz-input"
                            type="number"
                            inputMode={field === 'kg' ? 'decimal' : 'numeric'}
                            min="0"
                            step={field === 'kg' ? '0.5' : '1'}
                            value={set[field]}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) => setSession((s) => updateSet(s, exIndex, i, field, e.target.value))}
                            aria-label={`${i + 1}. set ${field === 'kg' ? 'ağırlık, kg' : ex.isTimeBased ? 'saniye' : 'tekrar'}`}
                          />
                          {field === 'kg' && imperial && Number(set.kg) > 0 && <small>{convertWeight(set.kg, 'imperial')} lbs</small>}
                        </td>
                      ))}
                      <td>
                        <button
                          type="button"
                          className="dz-setCheck"
                          aria-pressed={set.done}
                          aria-label={`${i + 1}. seti tamamla`}
                          onClick={() => markSet(i)}
                        >
                          <Check size={22} strokeWidth={3} aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="dz-btnRow">
                <button type="button" className="dz-linkBtn" onClick={() => setSession((s) => addSet(s, exIndex))}>
                  <Plus size={16} aria-hidden="true" /> Set ekle
                </button>
                {ex.sets.length > 1 && (
                  <button type="button" className="dz-linkBtn" onClick={() => setSession((s) => removeLastSet(s, exIndex))}>
                    <Minus size={16} aria-hidden="true" /> Son seti sil
                  </button>
                )}
              </div>
            </section>

            <ExerciseVisual name={ex.name} size="stage" muscle={ex.muscle} tip={ex.tip} />

            <details className="dz-facts">
              <summary>{t('wm.guide')}</summary>
              <div className="dz-factsBody">
                <p className="dz-sub">
                  Çalışan kas: {guide.primary}. Yardımcı: {guide.secondary}.
                </p>
                <p className="dz-sub">Nefes: {guide.breathing}</p>
                <h4 className="dz-h4">Nasıl yapılır?</h4>
                <ol className="dz-bullets">
                  {guide.steps.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ol>
                <h4 className="dz-h4">Sık yapılan hatalar</h4>
                <ul className="dz-bullets">
                  {guide.mistakes.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              </div>
            </details>

            <details className="dz-facts">
              <summary>Seçenekler</summary>
              <div className="dz-factsBody dz-stack">
                <button
                  type="button"
                  role="switch"
                  aria-checked={ex.isDoubleDumbbell}
                  className="dz-row"
                  onClick={() => setSession((s) => toggleDouble(s, exIndex))}
                >
                  <span className="dz-rowText">
                    <b>İki dambılla yapıyorum</b>
                    <small>Toplam ağırlık iki katı sayılır.</small>
                  </span>
                  <span className="dz-switch" aria-hidden="true" />
                </button>
                {plateKg > 0 && (
                  <button type="button" className="fx-btn fx-btn--ghost" onClick={() => setSession((s) => addWarmup(s, exIndex))}>
                    Isınma setleri ekle
                  </button>
                )}
                {ex.alternatives.length > 0 && (
                  <Field label={t('wm.swap')} hint="Bu hareketin setleri baştan başlar.">
                    <select
                      className="dz-input"
                      value=""
                      onChange={(e) => setSession((s) => swapExercise(s, exIndex, e.target.value, allWorkouts))}
                    >
                      <option value="" disabled>
                        Alternatif seç
                      </option>
                      {ex.alternatives.map((a) => (
                        <option key={a}>{a}</option>
                      ))}
                    </select>
                  </Field>
                )}
                {plateKg > 0 && (
                  <div className="dz-stack dz-stack--tight">
                    <h4 className="dz-h4">Bara takılacak plakalar</h4>
                    <Pills label="Bar ağırlığı" value={barKg} onChange={setBarKg} options={[20, 15, 10].map((n) => [n, `${n} kg bar`])} />
                    <p className="dz-sub">
                      {plates.length ? `Her uca ${plates.map((p) => `${p.count} × ${p.weight} kg`).join(', ')}` : 'Plaka gerekmiyor.'}
                    </p>
                  </div>
                )}
              </div>
            </details>
          </div>
        )}
      </div>

      {view === 'sets' && (
        <footer className="dz-liveFoot">
          <div className="dz-liveRest">
            <TimerReset size={18} aria-hidden="true" />
            {restLeft > 0 ? (
              <>
                <span className="dz-num dz-liveRestTime" role="timer" aria-label={`Dinlenme, ${restLeft} saniye kaldı`}>
                  {clock(restLeft)}
                </span>
                <Bar value={restLeft} max={restLength} label="Kalan dinlenme" thin />
                <button type="button" className="dz-linkBtn" onClick={() => setRestEndsAt((x) => x + 15000)}>
                  +15 sn
                </button>
                <button type="button" className="dz-linkBtn" onClick={() => setRestEndsAt(null)}>
                  Geç
                </button>
              </>
            ) : (
              <>
                <label className="dz-liveRestPick">
                  Dinlenme
                  <select className="dz-input" value={restLength} onChange={(e) => setRestLength(Number(e.target.value))}>
                    {REST_OPTIONS.map((n) => (
                      <option key={n} value={n}>
                        {n} sn
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  className="dz-iconBtn"
                  aria-pressed={soundOn}
                  aria-label="Dinlenme bitince ses çal"
                  onClick={() => setSoundOn((v) => !v)}
                >
                  {soundOn ? <Volume2 size={20} aria-hidden="true" /> : <VolumeX size={20} aria-hidden="true" />}
                </button>
              </>
            )}
          </div>
          <div className="dz-btnRow">
            <button type="button" className="fx-btn fx-btn--ghost" disabled={exIndex === 0} onClick={() => setExIndex((i) => i - 1)}>
              Önceki
            </button>
            <button
              type="button"
              className="fx-btn fx-btn--primary"
              onClick={() => (isLast ? setView('summary') : setExIndex((i) => i + 1))}
            >
              {isLast ? 'Antrenmanı bitir' : 'Sonraki hareket'}
            </button>
          </div>
        </footer>
      )}
    </div>
  );
}
