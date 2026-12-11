import React, { useEffect, useState } from 'react';
import {
  Target,
  CheckCircle2,
  Circle,
  Sparkles,
  Plus,
  Trash2,
  Droplets,
  Dumbbell,
  Utensils,
  Zap,
  Award
} from 'lucide-react';
import {
  getCustomQuestPresets,
  getDayQuestState,
  buildDailyQuests,
  syncDayQuestExtraXp,
  toggleQuestCompletion,
  addCustomDailyQuest,
  removeCustomDailyQuest
} from '../lib/dailyQuests.js';
import { sounds } from '../lib/audio.js';
import { celebration } from '../lib/celebration.js';
import { useI18n } from '../lib/i18n.js';

export default function DailyQuestsCard({
  day,
  plan,
  entries,
  target,
  totals,
  water,
  onStartWorkout,
  onNavigate,
  onQuickWaterAdd
}) {
  const { t } = useI18n();
  const [dayState, setDayState] = useState(() => getDayQuestState(day));
  const [customTitle, setCustomTitle] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [showCustomForm, setShowCustomForm] = useState(false);

  useEffect(() => {
    setDayState(getDayQuestState(day));
    const refresh = () => setDayState(getDayQuestState(day));
    window.addEventListener('fit-quests-changed', refresh);
    return () => window.removeEventListener('fit-quests-changed', refresh);
  }, [day]);

  const summary = buildDailyQuests({
    day,
    entries,
    target,
    totals,
    water,
    dayState,
    plan,
    t
  });

  useEffect(() => {
    syncDayQuestExtraXp(day, summary);
  }, [day, summary.expectedExtraXp]);

  const handleToggleQuest = (quest) => {
    if (quest.actionType !== 'toggle') return;
    const nextDone = !quest.done;
    const nextState = toggleQuestCompletion(day, quest.id);
    setDayState(nextState);
    if (nextDone) {
      sounds.success();
      celebration.sparks({ color: 'var(--dz-accent)', count: 16 });
    } else {
      sounds.tap();
    }
  };

  const handleAction = (quest) => {
    sounds.tap();
    if (quest.actionType === 'workout' && onStartWorkout) {
      onStartWorkout(plan);
    } else if (quest.actionType === 'nutrition' && onNavigate) {
      onNavigate('nutrition');
    } else if (quest.actionType === 'water' && onQuickWaterAdd) {
      onQuickWaterAdd(500);
    } else if (quest.actionType === 'checkin') {
      window.dispatchEvent(new CustomEvent('fit-open-checkin'));
    }
  };

  const handleAddCustom = (e, presetText = null) => {
    if (e) e.preventDefault();
    setErrMsg('');
    const title = presetText ?? customTitle;
    try {
      const next = addCustomDailyQuest(day, title, t);
      setDayState(next);
      if (!presetText) setCustomTitle('');
      sounds.tap();
    } catch (err) {
      setErrMsg(err?.message || t('quests.errFailed'));
    }
  };

  const handleRemoveCustom = (id) => {
    sounds.tap();
    setDayState(removeCustomDailyQuest(day, id));
  };

  const existingCustomTitles = new Set(
    dayState.customTasks.map((tItem) => tItem.title.toLowerCase())
  );
  const availablePresets = getCustomQuestPresets(t).filter(
    (p) => !existingCustomTitles.has(p.toLowerCase())
  );

  return (
    <section id="daily-quests-card" className="dz-card dz-quests">
      <header className="dz-cardHead">
        <span className="dz-eyebrow">
          <Target size={14} aria-hidden="true" /> {t('quests.eyebrow')}
        </span>
        <span className={`dz-chip ${summary.comboUnlocked ? 'dz-chip--up' : ''}`}>
          <Zap size={13} aria-hidden="true" /> +{summary.earnedXp} / {summary.possibleXp} XP
        </span>
      </header>

      <div className="dz-questsSummary">
        <p>
          <b className="dz-num">
            {summary.totalCompleted}/{summary.totalQuests}
          </b>{' '}
          {summary.comboUnlocked
            ? t('quests.subActive', { xp: summary.comboBonusXp })
            : t('quests.subIdle', { xp: summary.comboBonusXp })}
        </p>
        <span className={`dz-bar ${summary.comboUnlocked ? 'dz-bar--up' : ''}`} aria-label={`%${summary.completionPct}`}>
          <span style={{ width: `${summary.completionPct}%` }} />
        </span>
        <small>
          <Award size={13} aria-hidden="true" />{' '}
          {summary.comboUnlocked
            ? t('quests.comboUnlocked', { xp: summary.comboBonusXp })
            : t('quests.comboProgress', { done: summary.coreCompleted, total: summary.coreTotal })}
        </small>
      </div>

      <ul className="dz-questList">
        {summary.quests.map((q) => {
          const isToggleable = q.actionType === 'toggle';
          const IconComponent =
            q.actionType === 'workout'
              ? Dumbbell
              : q.actionType === 'nutrition'
                ? Utensils
                : q.actionType === 'water'
                  ? Droplets
                  : Sparkles;
          const showProgress = !q.done && q.progressPct > 0 && q.progressPct < 100;
          const statusIcon = q.done ? (
            <CheckCircle2 size={20} aria-hidden="true" />
          ) : isToggleable ? (
            <Circle size={20} aria-hidden="true" />
          ) : (
            <IconComponent size={18} aria-hidden="true" />
          );
          return (
            <li key={q.id} className={`dz-quest ${q.done ? 'is-done' : ''}`}>
              {isToggleable ? (
                <button
                  type="button"
                  className="dz-questStatus"
                  onClick={() => handleToggleQuest(q)}
                  aria-pressed={q.done}
                  aria-label={`${q.title} ${q.done ? 'tamamlandı' : 'tamamla'}`}
                >
                  {statusIcon}
                </button>
              ) : (
                <span className="dz-questStatus">{statusIcon}</span>
              )}
              <span className="dz-questBody">
                <b>{q.title}</b>
                <small>
                  {q.hint} · +{q.xp} XP
                </small>
                {showProgress && (
                  <span className="dz-bar dz-bar--thin" aria-label={`%${q.progressPct}`}>
                    <span style={{ width: `${q.progressPct}%` }} />
                  </span>
                )}
              </span>
              {!q.done && !isToggleable && (
                <button type="button" className="dz-questCta" onClick={() => handleAction(q)}>
                  {q.ctaLabel}
                </button>
              )}
              {!q.done && isToggleable && q.kind === 'toggle' && (
                <button type="button" className="dz-questCta" onClick={() => handleToggleQuest(q)}>
                  {q.ctaLabel}
                </button>
              )}
              {q.kind === 'custom' && (
                <button
                  type="button"
                  className="dz-iconBtn"
                  onClick={() => handleRemoveCustom(q.id)}
                  aria-label={t('quests.deleteAria')}
                  title={t('quests.deleteTitle')}
                >
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              )}
            </li>
          );
        })}
      </ul>

      <button
        type="button"
        className="dz-linkBtn dz-questAddToggle"
        aria-expanded={showCustomForm}
        onClick={() => {
          sounds.tap();
          setShowCustomForm((v) => !v);
        }}
      >
        <Plus size={15} aria-hidden="true" /> {showCustomForm ? 'Vazgeç' : 'Kendi görevini ekle · +25 XP'}
      </button>
      {showCustomForm && (
        <div className="dz-questAdd">
          <form onSubmit={handleAddCustom} className="dz-inlineForm">
            <input
              type="text"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder={t('quests.placeholder')}
              maxLength={80}
              aria-label={t('quests.placeholder')}
            />
            <button type="submit" className="fx-btn fx-btn--primary" disabled={!customTitle.trim()}>
              {t('quests.addBtn')}
            </button>
          </form>
          {errMsg && <p className="dz-formError">{errMsg}</p>}
          {availablePresets.length > 0 && (
            <div className="dz-pills">
              {availablePresets.map((preset) => (
                <button key={preset} type="button" className="dz-pill" onClick={() => handleAddCustom(null, preset)}>
                  + {preset}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
