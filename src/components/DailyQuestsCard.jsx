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
  CUSTOM_QUEST_PRESETS,
  getDayQuestState,
  buildDailyQuests,
  syncDayQuestExtraXp,
  toggleQuestCompletion,
  addCustomDailyQuest,
  removeCustomDailyQuest
} from '../lib/dailyQuests.js';
import { sounds } from '../lib/audio.js';
import { celebration } from '../lib/celebration.js';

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
  const [dayState, setDayState] = useState(() => getDayQuestState(day));
  const [customTitle, setCustomTitle] = useState('');
  const [errMsg, setErrMsg] = useState('');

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
    plan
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
      celebration.sparks({ color: '#ff6b35', count: 16 });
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
      const next = addCustomDailyQuest(day, title);
      setDayState(next);
      if (!presetText) setCustomTitle('');
      sounds.tap();
    } catch (err) {
      setErrMsg(err?.message || 'Görev eklenemedi.');
    }
  };

  const handleRemoveCustom = (id) => {
    sounds.tap();
    setDayState(removeCustomDailyQuest(day, id));
  };

  const existingCustomTitles = new Set(
    dayState.customTasks.map((t) => t.title.toLowerCase())
  );
  const availablePresets = CUSTOM_QUEST_PRESETS.filter(
    (p) => !existingCustomTitles.has(p.toLowerCase())
  );

  return (
    <section id="daily-quests-card" className="fx-questsCard animate-fade-in">
      <div className="fx-questsHead">
        <div className="fx-questsTitleWrap">
          <div className="fx-questsEyebrowRow">
            <span className="fx-questsEyebrow">
              <Target size={14} color="#ff6b35" /> GÜNLÜK GÖREVLER
            </span>
            <span className={`fx-questsCountBadge ${summary.comboUnlocked ? 'complete' : ''}`}>
              {summary.totalCompleted} / {summary.totalQuests} Tamamlandı
            </span>
          </div>
          <p className="fx-questsSub">
            {summary.comboUnlocked
              ? `Tüm 5 ana görev tamamlandı! +${summary.comboBonusXp} XP Tam Gün Kombosu hesabına eklendi.`
              : `Tüm 5 ana görevi tamamla ve +${summary.comboBonusXp} XP Tam Gün Kombosu kazan.`}
          </p>
        </div>

        <div className={`fx-questsXpBox ${summary.comboUnlocked ? 'complete' : ''}`}>
          <span className="fx-questsXpVal">
            <Zap size={13} color={summary.comboUnlocked ? '#10b981' : '#f5c451'} /> +{summary.earnedXp} XP
          </span>
          <small className="fx-questsXpMax">/ {summary.possibleXp} XP</small>
        </div>
      </div>

      {/* İlerleme Çubuğu + Combo Rozeti */}
      <div className="fx-questsBarRow">
        <div className="fx-questsBarTrack" aria-label={`Görev tamamlama %${summary.completionPct}`}>
          <div
            className={`fx-questsBarFill ${summary.comboUnlocked ? 'complete' : ''}`}
            style={{ width: `${summary.completionPct}%` }}
          />
        </div>
        <span className={`fx-questsComboPill ${summary.comboUnlocked ? 'active' : ''}`}>
          <Award size={12} /> {summary.comboUnlocked ? 'Kombo +100 XP Aktif!' : `Kombo ${summary.coreCompleted}/5`}
        </span>
      </div>

      {/* Görev Listesi */}
      <div className="fx-questsList">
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

          return (
            <div key={q.id} className={`fx-questRow ${q.done ? 'done' : ''}`}>
              {isToggleable ? (
                <button
                  type="button"
                  className="fx-questToggleBtn"
                  onClick={() => handleToggleQuest(q)}
                  aria-pressed={q.done}
                  aria-label={`${q.title} ${q.done ? 'tamamlandı' : 'tamamla'}`}
                >
                  {q.done ? (
                    <CheckCircle2 size={19} color="#10b981" />
                  ) : (
                    <Circle size={19} color="var(--fx-muted)" />
                  )}
                </button>
              ) : (
                <div className="fx-questToggleBtn static" aria-hidden="true">
                  {q.done ? (
                    <CheckCircle2 size={19} color="#10b981" />
                  ) : (
                    <IconComponent size={17} color="#ff6b35" />
                  )}
                </div>
              )}

              <div
                className="fx-questBody"
                onClick={() => isToggleable && handleToggleQuest(q)}
                style={{ cursor: isToggleable ? 'pointer' : 'default' }}
              >
                <div className="fx-questTitleLine">
                  <span className="fx-questTitle">{q.title}</span>
                  <span className={`fx-questXpBadge ${q.done ? 'done' : ''}`}>
                    +{q.xp} XP
                  </span>
                </div>
                <div className="fx-questMetaLine">
                  <small>{q.hint}</small>
                  {!q.done && q.progressPct > 0 && q.progressPct < 100 && (
                    <span className="fx-questPctText">%{q.progressPct}</span>
                  )}
                </div>
                {!q.done && q.progressPct > 0 && q.progressPct < 100 && (
                  <div className="fx-questMiniBar">
                    <span style={{ width: `${q.progressPct}%` }} />
                  </div>
                )}
              </div>

              <div className="fx-questRightActions">
                {!isToggleable && !q.done && (
                  <button
                    type="button"
                    className="fx-questActionBtn"
                    onClick={() => handleAction(q)}
                  >
                    {q.ctaLabel}
                  </button>
                )}
                {isToggleable && !q.done && q.kind === 'toggle' && (
                  <button
                    type="button"
                    className="fx-questActionBtn subtle"
                    onClick={() => handleToggleQuest(q)}
                  >
                    {q.ctaLabel}
                  </button>
                )}
                {q.kind === 'custom' && (
                  <button
                    type="button"
                    className="fx-iconBtn"
                    onClick={() => handleRemoveCustom(q.id)}
                    aria-label="Özel görevi sil"
                    title="Görevi kaldır"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Özel Günlük Görev Ekleme */}
      <form onSubmit={handleAddCustom} className="fx-questAddForm">
        <input
          type="text"
          value={customTitle}
          onChange={(e) => setCustomTitle(e.target.value)}
          placeholder="+ Kendine görev ekle (ör. 10.000 adım, 20 dk kardiyo)"
          maxLength={80}
          aria-label="Yeni günlük görev"
        />
        <button
          type="submit"
          className="fx-btn fx-btn--sm fx-solarBtn"
          disabled={!customTitle.trim()}
        >
          <Plus size={14} /> Ekle
        </button>
      </form>

      {errMsg && <p className="fx-questErr">{errMsg}</p>}

      {availablePresets.length > 0 && (
        <div className="fx-questPresetRow">
          {availablePresets.map((preset) => (
            <button
              key={preset}
              type="button"
              className="fx-questPresetChip"
              onClick={() => handleAddCustom(null, preset)}
            >
              + {preset}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
