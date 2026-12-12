import React, { useState, useEffect } from 'react';
import {
  Play,
  CheckCircle2,
  Moon,
  ChevronDown,
  ChevronUp,
  Share2,
  Activity,
  Flame,
  Dumbbell,
  Sparkles,
  Droplets,
  Utensils,
  Target
} from 'lucide-react';
import { sounds } from '../lib/audio.js';
import { calculateReadiness } from '../lib/readinessEngine.js';
import { buildDailyQuests } from '../lib/dailyQuests.js';
import { useI18n } from '../lib/i18n.js';

export const tierLabelKey = (tier) =>
  ({ PEAK: 'hero.tierPeak', OPTIMAL: 'hero.tierOptimal', RECOVERY: 'hero.tierRecovery' })[tier] || 'hero.tierUnknown';

export default function HeroWorkoutCard({
  day,
  plan,
  isRest,
  doneToday = [],
  entries = {},
  profile = {},
  target = {},
  totals = { calories: 0, protein: 0 },
  water = 0,
  onStartWorkout,
  onNavigate,
  onOpenStoryCard
}) {
  const { t } = useI18n();
  const [showReadinessDetails, setShowReadinessDetails] = useState(false);
  const [showMissions, setShowMissions] = useState(false);
  const [showAllMoves, setShowAllMoves] = useState(false);
  const [questTick, setQuestTick] = useState(0);

  useEffect(() => {
    const refresh = () => setQuestTick((c) => c + 1);
    window.addEventListener('fit-quests-changed', refresh);
    return () => window.removeEventListener('fit-quests-changed', refresh);
  }, []);

  const readiness = calculateReadiness(entries, profile, target);
  const workoutDone = doneToday.length > 0;
  // questTick okunarak özel görev / manuel onaylarda mini-bar anında güncellenir
  const questSummary = questTick >= 0 ? buildDailyQuests({
    day,
    entries,
    target,
    totals,
    water,
    plan,
    t
  }) : null;

  const workoutName = workoutDone
    ? doneToday.map((w) => w.payload?.name).join(', ')
    : plan?.name || t('sub.session');

  const moveCount = plan?.moves?.length || 0;

  const handleStart = () => {
    sounds.tap();
    onStartWorkout(plan);
  };

  const toggleReadiness = (e) => {
    e.stopPropagation();
    sounds.tap();
    setShowReadinessDetails((prev) => !prev);
  };

  const tierKey = readiness.tier === 'PEAK' ? 'peak' : readiness.tier === 'RECOVERY' ? 'recovery' : 'optimal';
  const tierLabel = t(tierLabelKey(readiness.tier));
  const factors = [
    [Moon, t('hero.sleep'), readiness.factors.sleep || '—'],
    [Utensils, t('hero.protein'), readiness.factors.protein || '—'],
    [Flame, t('hero.load'), `${readiness.factors.streak} ${t('dz.days')}`],
    [Droplets, t('hero.hydration'), readiness.factors.water || '—']
  ];

  return (
    <section className="dz-card dz-workout">
      <header className="dz-cardHead">
        <span className="dz-eyebrow">
          <Dumbbell size={14} aria-hidden="true" />
          {isRest ? t('hero.restTitle') : t('hero.workoutTitle')}
        </span>
        <button
          type="button"
          className={`dz-ready dz-ready--${tierKey}`}
          onClick={toggleReadiness}
          aria-expanded={showReadinessDetails}
        >
          <Activity size={14} aria-hidden="true" />
          {readiness.score !== null && <b>%{readiness.score}</b>}
          <span className={readiness.score === null ? 'is-always' : ''}>{tierLabel}</span>
          {showReadinessDetails ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
        </button>
      </header>

      {showReadinessDetails && (
        <div className="dz-readyPanel">
          <ul className="dz-readyFactors">
            {factors.map(([Icon, label, val]) => (
              <li key={label}>
                <Icon size={16} aria-hidden="true" />
                <span>
                  <small>{label}</small>
                  <b>{val}</b>
                </span>
              </li>
            ))}
          </ul>
          <p className="dz-readyAdvice">{readiness.advice}</p>
        </div>
      )}

      {!isRest && (
        <div className="dz-chips">
          <span className="dz-chip">~{profile?.sessionDuration || 40} dk</span>
          <span className="dz-chip">{moveCount} hareket</span>
        </div>
      )}

      <h2 className="dz-workoutTitle">{workoutName}</h2>
      <p className="dz-workoutSub">
        {workoutDone ? (
          <span className="dz-workoutDone">
            <CheckCircle2 size={16} aria-hidden="true" /> {t('hero.doneText')}
          </span>
        ) : isRest ? (
          plan?.tips?.[0] || t('hero.restDefaultSub')
        ) : (
          t('hero.movesMeta', { count: moveCount })
        )}
      </p>

      {!workoutDone && !isRest && moveCount > 0 && (
        <ol className={`dz-moves ${showAllMoves ? 'is-open' : ''}`}>
          {plan.moves.map((m, idx) => (
            <li key={m.name || idx} className="dz-move">
              <span className="dz-moveIndex">{idx + 1}</span>
              <span className="dz-moveText">
                <b>{m.name}</b>
                <small>
                  {m.sets || '3 × 10-12'}
                  {m.muscle ? ` · ${m.muscle}` : ''}
                  {showAllMoves && m.suggestedKg && m.suggestedKg !== '0' ? ` · ${m.suggestedKg} kg` : ''}
                </small>
                {showAllMoves && m.tip && <em>{m.tip}</em>}
              </span>
            </li>
          ))}
        </ol>
      )}

      <div className="dz-workoutActions">
        {!workoutDone && !isRest ? (
          <>
            <button type="button" className="fx-btn fx-btn--primary fx-btn--block fx-btn--lg" onClick={handleStart}>
              <Play size={18} fill="currentColor" aria-hidden="true" /> {t('hero.startBtn')}
            </button>
            <div className="dz-actionPair">
              <button
                type="button"
                className="fx-btn fx-btn--ghost"
                aria-expanded={showAllMoves}
                onClick={() => {
                  sounds.tap();
                  setShowAllMoves((prev) => !prev);
                }}
              >
                {showAllMoves ? 'Detayları gizle' : 'Set ve ipuçları'}
              </button>
              <button
                type="button"
                className="fx-btn fx-btn--ghost"
                onClick={() => {
                  sounds.tap();
                  onNavigate('training');
                }}
              >
                Başka antrenman
              </button>
            </div>
          </>
        ) : workoutDone ? (
          <div className="dz-actionPair">
            <span className="dz-doneBadge">
              <CheckCircle2 size={16} aria-hidden="true" /> {t('hero.completedBtn')}
            </span>
            {onOpenStoryCard && (
              <button
                type="button"
                className="fx-btn fx-btn--ghost"
                onClick={() => {
                  sounds.tap();
                  onOpenStoryCard();
                }}
              >
                <Share2 size={15} aria-hidden="true" /> {t('hero.shareStory')}
              </button>
            )}
          </div>
        ) : (
          <button type="button" className="fx-btn fx-btn--ghost fx-btn--block" onClick={() => onNavigate('training')}>
            <Dumbbell size={15} aria-hidden="true" /> {t('hero.restDetailsBtn')}
          </button>
        )}
      </div>
    </section>
  );
}
