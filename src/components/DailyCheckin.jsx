import React, { useMemo, useState } from 'react';
import { Sparkles, Play, RotateCcw, Loader2, Clock, Utensils, Lightbulb, ChevronDown, ChevronUp } from 'lucide-react';
import { Choice, Ring, Skeleton } from './ui.jsx';
import { callAI, buildContext } from '../lib/api.js';
import { sounds } from '../lib/audio.js';
import { celebration } from '../lib/celebration.js';

const ENERGY = [
  { id: 'high', label: 'Zindeyim' },
  { id: 'normal', label: 'Normal' },
  { id: 'low', label: 'Yorgunum' },
  { id: 'stressed', label: 'Stresliyim' }
];
const SLEEP = [
  { id: 5, label: '≤5 sa' },
  { id: 6, label: '6 sa' },
  { id: 7, label: '7 sa' },
  { id: 8, label: '8 sa' },
  { id: 9, label: '9+ sa' }
];
const SORE = [
  ['none', 'Ağrı yok'],
  ['shoulders', 'Omuz'],
  ['chest', 'Göğüs'],
  ['back', 'Sırt'],
  ['lowerback', 'Bel'],
  ['arms', 'Kol'],
  ['legs', 'Bacak']
];
const TIME = [
  { id: 'full', label: '45+ dk' },
  { id: 'medium', label: '30 dk' },
  { id: 'short', label: '15 dk' },
  { id: 'rest', label: 'Dinlenmek istiyorum' }
];

const labelOf = (list, id) => list.find((x) => (x.id ?? x[0]) === id)?.label ?? id;

/**
 * Günlük check-in kartı: 4 hızlı soru -> AI günün planını kurar.
 * Sonuç 'checkin' kaydı olarak saklanır ve cihazlar arası senkronize olur.
 */
export default function DailyCheckin({ day, profile, entries, target, todayPlan, onStartWorkout, onSave, onRemove }) {
  const existing = useMemo(() => (entries.checkin || []).find((c) => c.day === day), [entries.checkin, day]);
  const plan = existing?.payload?.plan;

  const [energy, setEnergy] = useState('normal');
  const [sleep, setSleep] = useState(7);
  const [sore, setSore] = useState(['none']);
  const [time, setTime] = useState('full');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showMeals, setShowMeals] = useState(false);

  const toggleSore = (id) => {
    if (id === 'none') return setSore(['none']);
    const next = sore.filter((x) => x !== 'none');
    const updated = next.includes(id) ? next.filter((x) => x !== id) : [...next, id];
    setSore(updated.length ? updated : ['none']);
  };

  const analyze = async () => {
    setBusy(true);
    setError('');
    const soreLabels = sore.includes('none') ? 'Yok' : sore.map((s) => SORE.find(([id]) => id === s)?.[1]).join(', ');
    const planText = todayPlan && !todayPlan.rest && todayPlan.moves
      ? `${todayPlan.name} (${todayPlan.moves.map((m) => m.name).join(', ')})`
      : 'Bugün programda dinlenme günü';

    const question = `Bugünkü check-in'im:
- Enerji/mod: ${labelOf(ENERGY, energy)}
- Dün gece uyku: ${labelOf(SLEEP, sleep)}
- Ağrıyan/yorgun bölgeler: ${soreLabels}
- Ayırabileceğim süre: ${labelOf(TIME, time)}
- Programdaki bugünkü antrenman: ${planText}
${note.trim() ? `- Not: ${note.trim()}` : ''}
Günlük protein hedefim: ${target?.protein || '?'} g.`;

    try {
      const res = await callAI('checkin', {
        profile,
        context: buildContext({ entries, target }),
        question
      });
      const data = res.data || {};
      celebration.confetti({ count: 65 });
      celebration.floatingBadge({ text: '+50 XP Check-in', color: 'var(--dz-up)', icon: '🎯' });
      sounds.xpGain();

      onSave({
        energy,
        energyLabel: labelOf(ENERGY, energy),
        sleep,
        sore,
        time,
        note: note.trim(),
        plan: {
          headline: data.headline || 'Günün planı hazır',
          readiness: Math.max(0, Math.min(100, Number(data.readiness) || 70)),
          message: data.message || '',
          workout: data.workout && Array.isArray(data.workout.moves) && data.workout.moves.length ? data.workout : null,
          meals: Array.isArray(data.meals) ? data.meals.slice(0, 5) : [],
          tips: Array.isArray(data.tips) ? data.tips.slice(0, 4) : []
        }
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const startAiWorkout = () => {
    const w = plan.workout;
    onStartWorkout({
      name: w.name || 'Günün Antrenmanı',
      focus: w.focus || '',
      custom: true,
      moves: w.moves.map((m) => ({
        name: m.name,
        muscle: m.muscle || 'Kas',
        sets: m.sets || '3 × 10-12',
        defaultSets: Number(m.defaultSets) || 3,
        restSeconds: Number(m.restSeconds) || 75,
        suggestedKg: m.suggestedKg ?? '',
        tip: m.tip || '',
        alternatives: Array.isArray(m.alternatives) ? m.alternatives : []
      }))
    });
  };

  /* ---------- Sonuç ---------- */
  if (plan) {
    const readinessColor =
      plan.readiness >= 75 ? 'var(--dz-up)' : plan.readiness >= 50 ? 'var(--dz-warn)' : 'var(--dz-accent)';
    return (
      <div className="dz-checkin">
        <div className="dz-planHead">
          <Ring value={plan.readiness} size={64} stroke={6} color={readinessColor}>
            <b className="dz-num">{plan.readiness}</b>
          </Ring>
          <div>
            <span className="dz-eyebrow">Bugünün planı</span>
            <h3>{plan.headline}</h3>
            {plan.message && <p>{plan.message}</p>}
          </div>
        </div>

        {plan.workout ? (
          <div className="dz-planWorkout">
            <div className="dz-sectionHead">
              <span>
                <b>{plan.workout.name}</b>
                <small>
                  <Clock size={13} aria-hidden="true" /> ~{plan.workout.durationMin || 30} dk ·{' '}
                  {plan.workout.moves.length} hareket
                </small>
              </span>
              <button type="button" className="fx-btn fx-btn--primary" onClick={startAiWorkout}>
                <Play size={16} fill="currentColor" aria-hidden="true" /> Başla
              </button>
            </div>
            <ol className="dz-moves">
              {plan.workout.moves.map((m, i) => (
                <li key={i} className="dz-move">
                  <span className="dz-moveIndex">{i + 1}</span>
                  <span className="dz-moveText">
                    <b>{m.name}</b>
                    <small>
                      {m.sets}
                      {m.suggestedKg && m.suggestedKg !== '0' ? ` · ${m.suggestedKg} kg` : ''}
                    </small>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        ) : (
          <p className="dz-note">Bugün toparlanma günü. Hafif yürüyüş ve esneme yeterli.</p>
        )}

        {plan.meals?.length > 0 && (
          <div>
            <button
              type="button"
              className="dz-linkBtn"
              aria-expanded={showMeals}
              onClick={() => setShowMeals((v) => !v)}
            >
              <Utensils size={15} aria-hidden="true" /> Öğün önerileri
              {showMeals ? <ChevronUp size={15} aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />}
            </button>
            {showMeals && (
              <ul className="dz-ideas">
                {plan.meals.map((m, i) => (
                  <li key={i}>
                    <b>{m.title}</b>
                    <span>{m.idea}</span>
                    {m.protein ? <small>{m.protein} g protein</small> : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {plan.tips?.length > 0 && (
          <ul className="dz-tips">
            {plan.tips.map((tip, i) => (
              <li key={i}>
                <Lightbulb size={15} aria-hidden="true" /> {tip}
              </li>
            ))}
          </ul>
        )}

        <button type="button" className="dz-linkBtn" onClick={() => onRemove(existing.id)}>
          <RotateCcw size={14} aria-hidden="true" /> Check-in'i yenile
        </button>
      </div>
    );
  }

  /* ---------- Sorular ---------- */
  const questions = [
    ['Enerjin', ENERGY.map((o) => [o.id, o.label, energy === o.id, () => setEnergy(o.id)])],
    ['Dün gece uyku', SLEEP.map((o) => [o.id, o.label, sleep === o.id, () => setSleep(o.id)])],
    ['Ağrı ya da yorgunluk', SORE.map(([id, label]) => [id, label, sore.includes(id), () => toggleSore(id)])],
    ['Bugün ne kadar vaktin var?', TIME.map((o) => [o.id, o.label, time === o.id, () => setTime(o.id)])]
  ];

  return (
    <div className="dz-checkin">
      <div className="dz-checkinHead">
        <h3>Bugün nasılsın, {profile.name || 'sporcu'}?</h3>
        <p>Cevaplarına göre bugünkü antrenmanı ve öğünleri uyarlarım. 20 saniye sürer.</p>
      </div>
      {busy ? (
        <div className="dz-thinking" role="status">
          <Loader2 size={20} className="fx-spin" aria-hidden="true" />
          <span>Planın hazırlanıyor…</span>
          <Skeleton lines={4} />
        </div>
      ) : (
        <>
          {questions.map(([label, options]) => (
            <fieldset key={label} className="dz-question">
              <legend>{label}</legend>
              <div className="dz-pills">
                {options.map(([id, text, active, onClick]) => (
                  <button
                    key={id}
                    type="button"
                    className={`dz-pill ${active ? 'is-active' : ''}`}
                    aria-pressed={active}
                    onClick={onClick}
                  >
                    {text}
                  </button>
                ))}
              </div>
            </fieldset>
          ))}
          <input
            className="dz-input"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Eklemek istediğin bir şey var mı? (isteğe bağlı)"
            aria-label="Not"
            maxLength={200}
          />
          {error && <div className="fx-alert fx-alert--error">{error}</div>}
          <button type="button" className="fx-btn fx-btn--primary fx-btn--block fx-btn--lg" onClick={analyze}>
            Günümü planla
          </button>
        </>
      )}
    </div>
  );
}
