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

  return (
    <section className="fx-zenHeroCard">
      {/* KART BAŞLIĞI: KATEGORİ & HAZIRLIK PİLL */}
      <div className="fx-zenHeroTopRow">
        <div className="fx-zenHeroBadge">
          <Dumbbell size={13} color="#ff4d1c" />
          <span>{isRest ? t('hero.restTitle') : t('hero.workoutTitle')}</span>
        </div>

        {/* HAZIRLIK SKORU PİLLİ */}
        <button
          type="button"
          className="fx-zenReadinessPill"
          onClick={toggleReadiness}
          title={t('hero.readyPct', { score: readiness.score })}
          style={{ borderColor: readiness.color }}
        >
          <Activity size={12} color={readiness.color} />
          <b style={{ color: readiness.color }}>{t('hero.readyPct', { score: readiness.score })}</b>
          <span className="fx-zenDotSep">·</span>
          <span className="fx-zenReadinessTier">
            {readiness.tier === 'PEAK' ? t('hero.tierPeak') : readiness.tier === 'OPTIMAL' ? t('hero.tierOptimal') : t('hero.tierRecovery')}
          </span>
          {showReadinessDetails ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>
      </div>

      {/* DETAYLI HAZIRLIK DRAWER'I (İSTEĞE BAĞLI AÇILIR) */}
      {showReadinessDetails && (
        <div className="fx-zenReadinessDrawer animate-fade-in">
          <div className="fx-zenReadinessGrid">
            <div className="fx-zenFactorCell">
              <Moon size={13} color="#6366f1" />
              <div>
                <small>{t('hero.sleep')}</small>
                <b>{readiness.factors.sleep.val}</b>
              </div>
            </div>
            <div className="fx-zenFactorCell">
              <Utensils size={13} color="#ff4d1c" />
              <div>
                <small>{t('hero.protein')}</small>
                <b>{readiness.factors.nutrition.val}</b>
              </div>
            </div>
            <div className="fx-zenFactorCell">
              <Flame size={13} color="#f59e0b" />
              <div>
                <small>{t('hero.load')}</small>
                <b>{readiness.factors.fatigue.val}</b>
              </div>
            </div>
            <div className="fx-zenFactorCell">
              <Droplets size={13} color="#00b4d8" />
              <div>
                <small>{t('hero.hydration')}</small>
                <b>{readiness.factors.hydration.val}</b>
              </div>
            </div>
          </div>
          <p className="fx-zenReadinessAdvice">
            <Sparkles size={12} color={readiness.color} />
            <span>{readiness.advice}</span>
          </p>
        </div>
      )}

      {/* KART GÖVDESİ: ANTRENMAN İSMİ & METADATA */}
      <div className="fx-zenHeroBody">
        <div className="fx-heroRewardPills">
          <span className="fx-heroRewardPill fx-heroRewardPill--xp">⚡ +150 XP</span>
          {!isRest && (
            <>
              <span className="fx-heroRewardPill">⏱️ ~{profile?.sessionDuration || 40} dk</span>
              <span className="fx-heroRewardPill">🔥 ~{Math.max(220, moveCount * 55)} kcal</span>
            </>
          )}
        </div>
        <h2 className="fx-zenHeroTitle">{workoutName}</h2>
        <p className="fx-zenHeroSub">
          {workoutDone ? (
            <span className="fx-zenDoneText">
              <CheckCircle2 size={15} color="#10b981" /> {t('hero.doneText')}
            </span>
          ) : isRest ? (
            plan?.tips?.[0] || t('hero.restDefaultSub')
          ) : (
            t('hero.movesMeta', { count: moveCount })
          )}
        </p>

        {/* RESİMLİ HAREKET KARTLARI ÖNİZLEMESİ (HEVY / NIKE TRAINING TARZI) */}
        {!workoutDone && !isRest && plan?.moves?.length > 0 && (
          <div className="fx-zenMovesWrap">
            <div className="fx-hevyMovesScroller">
              {plan.moves.map((m, idx) => (
                <button
                  key={m.name || idx}
                  type="button"
                  className="fx-hevyMovePill"
                  onClick={(e) => {
                    e.stopPropagation();
                    sounds.tap();
                    setShowAllMoves((prev) => !prev);
                  }}
                >
                  <span className="fx-hevyMoveIndex">{idx + 1}</span>
                  <div className="fx-hevyMoveInfo">
                    <b>{m.name}</b>
                    <small>{m.sets || '3 × 10-12'}{m.muscle ? ` · ${m.muscle}` : ''}</small>
                  </div>
                </button>
              ))}
            </div>

            {/* TÜM HAREKETLER LİSTESİ ÇEKMECESİ */}
            {showAllMoves && (
              <div className="fx-zenAllMovesDrawer animate-scale-in">
                <div className="fx-allMovesHead">
                  <span>{t('hero.allMovesHead', { count: plan.moves.length })}</span>
                  <button
                    type="button"
                    className="fx-closeMovesBtn"
                    onClick={() => setShowAllMoves(false)}
                    aria-label="Close"
                  >
                    ✕
                  </button>
                </div>
                <div className="fx-allMovesList">
                  {plan.moves.map((m, idx) => (
                    <div key={m.name || idx} className="fx-moveDetailRow">
                      <span className="fx-moveNum">{idx + 1}</span>
                      <div className="fx-moveMeta">
                        <b>{m.name}</b>
                        <small>
                          {m.muscle ? `${m.muscle} · ` : ''}
                          {m.sets || '3 × 10-12'}
                          {m.suggestedKg && m.suggestedKg !== '0' ? ` (${m.suggestedKg} kg)` : ''}
                        </small>
                        {m.tip && <span className="fx-moveTip">💡 {m.tip}</span>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* KART AKSİYONU (TEK, BELİRGİN VE OTORİTER BUTON) */}
      <div className="fx-zenHeroActions">
        {!workoutDone && !isRest ? (
          <div className="fx-heroPrimaryActionCol">
            <button
              type="button"
              className="fx-neonActionBtn fx-solarBtn fx-btn--block"
              onClick={handleStart}
            >
              <Play size={18} fill="currentColor" /> {t('hero.startBtn')}
            </button>
            <div className="fx-heroSubActionRow">
              <button
                type="button"
                className="fx-btn fx-btn--ghost fx-btn--sm"
                onClick={() => {
                  sounds.tap();
                  setShowAllMoves((prev) => !prev);
                }}
              >
                {showAllMoves ? '▲ Hareketleri Gizle' : `📋 Hareketleri Gör (${moveCount})`}
              </button>
              <button
                type="button"
                className="fx-btn fx-btn--ghost fx-btn--sm"
                onClick={() => {
                  sounds.tap();
                  onNavigate('training');
                }}
              >
                🔄 Başka Antrenman Seç
              </button>
            </div>
          </div>
        ) : workoutDone ? (
          <div className="fx-zenDoneButtonRow">
            <span className="fx-zenCompletedBadge">
              <CheckCircle2 size={16} /> {t('hero.completedBtn')}
            </span>
            {onOpenStoryCard && (
              <button
                type="button"
                className="fx-btn fx-btn--ghost fx-zenStoryBtn"
                onClick={() => {
                  sounds.tap();
                  onOpenStoryCard();
                }}
              >
                <Share2 size={15} /> {t('hero.shareStory')}
              </button>
            )}
          </div>
        ) : (
          <button
            type="button"
            className="fx-btn fx-solarBtn fx-btn--block"
            onClick={() => onNavigate('training')}
          >
            <Dumbbell size={15} /> {t('hero.restDetailsBtn')}
          </button>
        )}
      </div>
    </section>
  );
}
