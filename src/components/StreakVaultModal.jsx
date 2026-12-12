import React from 'react';
import { Check } from 'lucide-react';
import { Modal, Tiles } from './ui.jsx';
import { useI18n } from '../lib/i18n.js';

export default function StreakVaultModal({ streak = {}, onClose }) {
  const { speechLang } = useI18n();
  const current = streak.current || 0;
  return (
    <Modal title={current ? `${current} günlük seri` : 'Seri'} onClose={onClose}>
      <p className={`dz-msg ${streak.loggedToday ? 'dz-msg--up' : current ? 'dz-msg--warn' : ''}`}>
        {streak.loggedToday
          ? 'Bugünün kaydı tamam, serin güvende.'
          : current
            ? 'Bugün henüz kayıt girmedin.'
            : 'Bugün bir kayıt girerek serini başlat.'}
      </p>
      <ol className="dz-week">
        {(streak.last7 || []).map((d) => (
          <li key={d.day} className={`dz-weekDay ${d.isToday ? 'is-today' : ''}`}>
            <span>{new Date(`${d.day}T12:00:00`).toLocaleDateString(speechLang, { weekday: 'short' })}</span>
            <span className={`dz-weekMark ${d.active ? 'is-workout' : ''}`}>
              {d.active ? <Check size={18} strokeWidth={3} aria-label="kayıt var" /> : Number(d.day.slice(8))}
            </span>
          </li>
        ))}
      </ol>
      <Tiles
        items={[
          ['En uzun seri', `${streak.best || 0} gün`],
          ['Toplam aktif gün', streak.totalActiveDays || 0]
        ]}
      />
      <p className="dz-sub">
        Antrenman, öğün, alışkanlık, tartı veya check-in kaydı girdiğin her gün sayılır. Haftada bir gün kaçırırsan serin bozulmaz, iki gün
        üst üste kaçırırsan sıfırlanır.
        {streak.shieldsRemaining === 0 && ' Bu haftaki hakkını kullandın.'}
      </p>
    </Modal>
  );
}
