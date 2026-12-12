import React from 'react';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { tierLabelKey } from './HeroWorkoutCard.jsx';
import { useI18n } from '../lib/i18n.js';

const fmtKg = (n, locale) => {
  if (n >= 10000) return `${(n / 1000).toLocaleString(locale, { maximumFractionDigits: 1 })}k`;
  return Math.round(n).toLocaleString(locale);
};

/**
 * Haftalık performans: antrenman hedefi, hacim karşılaştırması, hazırlık ve protein.
 */
export default function PerformancePanel({ discipline, readiness }) {
  const { t, locale } = useI18n();
  const d = discipline;
  const VerdictIcon = d.verdict === 'up' ? TrendingUp : d.verdict === 'down' ? TrendingDown : Minus;
  const left = Math.max(0, d.weeklyGoal - d.weeklyWorkouts);

  const delta = d.volumeDelta;
  const deltaClass = delta === null ? '' : delta >= 0 ? 'is-up' : 'is-down';
  const DeltaIcon = delta === null ? null : delta >= 0 ? TrendingUp : TrendingDown;

  return (
    <section className="dz-card" aria-labelledby="dz-perf-title">
      <div className="dz-perfHead">
        <h2 id="dz-perf-title" className="dz-eyebrow">
          {t('dz.perfTitle')}
        </h2>
        <span className={`dz-verdict dz-verdict--${d.verdict}`}>
          <VerdictIcon size={15} strokeWidth={2.4} aria-hidden="true" />
          {t(`dz.verdict.${d.verdict}`)}
        </span>
      </div>

      <div className="dz-perfGrid">
        <div className="dz-stat">
          <p className="dz-eyebrow">{t('dz.workouts')}</p>
          <div className="dz-statValue">
            <span className="dz-num">{d.weeklyWorkouts}</span>
            <small>/ {d.weeklyGoal}</small>
          </div>
          <div className="dz-segments" aria-hidden="true">
            {Array.from({ length: d.weeklyGoal }, (_, i) => (
              <span key={i} className={i < d.weeklyWorkouts ? 'is-on' : ''} />
            ))}
          </div>
          <div className="dz-statSub">{left === 0 ? t('dz.goalDone') : t('dz.goalLeft', { n: left })}</div>
        </div>

        <div className="dz-stat">
          <p className="dz-eyebrow">{t('dz.volume')}</p>
          <div className="dz-statValue">
            <span className="dz-num">{fmtKg(d.volumeThisWeek, locale)}</span>
            <small>kg</small>
          </div>
          <div className={`dz-statSub ${deltaClass}`}>
            {DeltaIcon && <DeltaIcon size={14} strokeWidth={2.4} aria-hidden="true" />}
            {delta === null ? t('dz.noCompare') : `${delta > 0 ? '+' : ''}${delta}% ${t('dz.vsLastWeek')}`}
          </div>
        </div>

        <div className="dz-stat">
          <p className="dz-eyebrow">{t('dz.readiness')}</p>
          <div className="dz-statValue">
            <span className="dz-num">{readiness?.score ?? '—'}</span>
            <small>/ 100</small>
          </div>
          <div className="dz-statSub">{readiness ? t(tierLabelKey(readiness.tier)) : ''}</div>
        </div>

        <div className="dz-stat">
          <p className="dz-eyebrow">{t('dz.protein')}</p>
          <div className="dz-statValue">
            <span className="dz-num">{d.proteinDays}</span>
            <small>/ 7</small>
          </div>
          <div className="dz-statSub">{t('dz.proteinSub')}</div>
        </div>
      </div>
    </section>
  );
}
