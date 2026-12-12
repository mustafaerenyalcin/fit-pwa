import React, { useState } from 'react';
import { Share2 } from 'lucide-react';
import { Card, Field, Tiles } from './ui.jsx';
import { shareOrDownloadBlob } from '../lib/share.js';
import { workoutCard } from '../lib/shareCard.js';
import { sessionRecords, sessionResults, sessionStats, toWorkoutEntry } from '../lib/workoutSession.js';
import { useI18n } from '../lib/i18n.js';

const setText = (r) => (r.kg > 0 ? `${r.kg} kg × ${r.reps}` : `${r.reps} ${r.unit || 'tekrar'}`);

/** Antrenman bitince görünen özet */
export default function WorkoutSummaryCard({ session, seconds, workouts, userName, streak, onNote, onSave, onBack, onDiscard }) {
  const { speechLang } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { volume, done } = sessionStats(session);
  const results = sessionResults(session);
  const records = sessionRecords(session, workouts);

  const share = async () => {
    setBusy(true);
    setError('');
    try {
      const blob = await workoutCard({
        userName,
        streak,
        workout: toWorkoutEntry(session),
        dateText: new Date().toLocaleDateString(speechLang, { day: 'numeric', month: 'long' })
      });
      await shareOrDownloadBlob(blob, 'fit-antrenman.png', { title: session.planName });
    } catch {
      setError('Görsel hazırlanamadı. Tekrar dene.');
    } finally {
      setBusy(false);
    }
  };

  if (!done) {
    return (
      <Card title="Henüz set tamamlamadın">
        <p className="dz-sub">Antrenmanı kaydetmek için yaptığın setleri işaretle.</p>
        <button type="button" className="fx-btn fx-btn--primary fx-btn--block" onClick={onBack}>
          Setlere dön
        </button>
        <button type="button" className="fx-btn fx-btn--ghost fx-btn--block" onClick={onDiscard}>
          Kaydetmeden çık
        </button>
      </Card>
    );
  }

  return (
    <div className="dz-stack">
      <Card title={session.planName} subtitle="Antrenman bitti, kaydetmeyi unutma.">
        <Tiles
          items={[
            ['Süre', `${Math.max(1, Math.round(seconds / 60))} dk`],
            ['Toplam', `${volume.toLocaleString(speechLang)} kg`],
            ['Set', done]
          ]}
        />
        {records.length > 0 && (
          <p className="dz-msg dz-msg--up">
            Yeni rekor: {records.map((r) => `${r.name} ${setText(r)}`).join(', ')}
          </p>
        )}
        <ul className="dz-rows">
          {results.map((r) => (
            <li key={r.name} className="dz-row">
              <span className="dz-rowText">
                <b>{r.name}</b>
                <small>{r.sets} set</small>
              </span>
              <span className="dz-num">{setText(r)}</span>
            </li>
          ))}
        </ul>
        <Field label="Not (isteğe bağlı)">
          <textarea className="dz-input" rows={2} value={session.note} onChange={(e) => onNote(e.target.value)} maxLength={500} />
        </Field>
        {error && (
          <p className="dz-msg dz-msg--error" role="alert">
            {error}
          </p>
        )}
        <button type="button" className="fx-btn fx-btn--primary fx-btn--block" onClick={onSave}>
          Antrenmanı kaydet
        </button>
        <div className="dz-btnRow">
          <button type="button" className="fx-btn fx-btn--ghost" onClick={onBack}>
            Setlere dön
          </button>
          <button type="button" className="fx-btn fx-btn--ghost" onClick={share} disabled={busy}>
            <Share2 size={18} aria-hidden="true" /> {busy ? 'Hazırlanıyor…' : 'Paylaş'}
          </button>
        </div>
      </Card>
      <button type="button" className="dz-linkBtn dz-center" onClick={onDiscard}>
        Kaydetmeden çık
      </button>
    </div>
  );
}
