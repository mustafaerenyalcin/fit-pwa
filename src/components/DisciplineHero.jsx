import React from 'react';
import { Flame, Check, AlertTriangle, Play, Shield } from 'lucide-react';
import { useI18n } from '../lib/i18n.js';

const WEEKDAY_KEYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];

/**
 * Ana ekranın tepesi: seri, yolculuk günü ve haftalık disiplin şeridi.
 * Hesaplar dışarıdan gelir (streak: calculateStreak, discipline: computeDiscipline).
 */
export default function DisciplineHero({ name, greeting, level, streak, discipline, onOpenStreak }) {
  const { t, locale } = useI18n();
  const current = streak?.current || 0;
  const lit = current > 0;

  let status;
  if (streak?.loggedToday) {
    status = { kind: 'done', Icon: Check, text: t('dz.statusDone') };
  } else if (current > 0) {
    status = { kind: 'risk', Icon: AlertTriangle, text: t('dz.statusRisk', { n: current }) };
  } else {
    status = { kind: 'start', Icon: Play, text: t('dz.statusStart') };
  }

  const weekdayLabel = (iso, idx) => {
    try {
      return new Date(iso + 'T12:00:00').toLocaleDateString(locale || 'tr-TR', { weekday: 'short' }).slice(0, 3);
    } catch {
      return WEEKDAY_KEYS[idx];
    }
  };

  return (
    <section className="dz-card dz-hero" aria-label={t('dz.streakLabel')}>
      <div className="dz-heroTop">
        <p className="dz-heroHello">
          {greeting}, <strong>{name}</strong>
        </p>
        <span className="dz-level">{t('dz.level', { n: level })}</span>
      </div>

      <div className="dz-heroMain">
        <button
          type="button"
          className="dz-streak"
          onClick={onOpenStreak}
          style={{ background: 'none', border: 0, padding: 0, color: 'inherit', textAlign: 'left', cursor: 'pointer' }}
          aria-label={`${current} ${t('dz.streakLabel')}`}
        >
          <span className={`dz-streakIcon ${lit ? 'is-lit' : ''}`} aria-hidden="true">
            <Flame size={28} strokeWidth={2.2} />
          </span>
          <span>
            <span className="dz-num dz-streakValue">{current}</span>
            <span className="dz-streakLabel">{t('dz.streakLabel')}</span>
          </span>
        </button>

        <div className="dz-journey">
          <span className="dz-num">{t('dz.journeyDay', { n: discipline.journeyDay })}</span>
          <small>{t('dz.journeyLabel')}</small>
        </div>
      </div>

      <div className={`dz-status dz-status--${status.kind}`} role="status">
        <status.Icon size={18} strokeWidth={2.4} aria-hidden="true" />
        <span>{status.text}</span>
      </div>

      <div>
        <p className="dz-eyebrow" style={{ marginBottom: 10 }}>
          {t('dz.weekLabel')}
        </p>
        <ol className="dz-week">
          {discipline.week.map((cell, idx) => (
            <li key={cell.iso} className={`dz-weekDay ${cell.isToday ? 'is-today' : ''}`}>
              <span>{weekdayLabel(cell.iso, idx)}</span>
              <span className={`dz-weekMark is-${cell.state}`} title={cell.iso}>
                {cell.state === 'workout' ? <Check size={18} strokeWidth={3} aria-label="workout" /> : cell.dayNum}
              </span>
            </li>
          ))}
        </ol>
      </div>

      <div className="dz-heroFoot">
        <span>
          {t('dz.best')}: <b>{streak?.best || 0} {t('dz.days')}</b>
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <Shield size={14} aria-hidden="true" /> {t('dz.shields')}: <b>{streak?.shieldsRemaining ?? 1}</b>
        </span>
      </div>
    </section>
  );
}
