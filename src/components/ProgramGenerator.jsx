import React, { useState } from 'react';
import { Sparkles, Loader2 } from 'lucide-react';
import { generateProgram } from '../lib/programGenerator.js';

export default function ProgramGenerator({ profile, program, onDone }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async () => {
    if (program && !confirm('Mevcut kişisel programın yenisiyle değiştirilecek. Devam edilsin mi?')) return;
    setBusy(true);
    setError('');
    try {
      const p = await generateProgram(profile);
      onDone?.(p);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const trainingDays = program?.days?.filter((d) => !d.rest).length || 0;

  return (
    <section className="dz-card dz-generator">
      <div className="dz-planHeader">
        <div>
          <h3>{program ? program.name : 'Sana özel program oluştur'}</h3>
          <p>
            {program
              ? `${trainingDays} gün antrenman · ${program.summary || 'Ekipmanına ve hedefine göre hazırlandı'}`
              : `${profile.trainingFrequency || 4} gün, ${profile.equipmentDumbbells || 'ekipmanın'} ve hedefine göre yapay zekâ hazırlar.`}
          </p>
        </div>
        <button type="button" className="fx-btn fx-btn--primary" onClick={run} disabled={busy}>
          {busy ? <Loader2 size={16} className="fx-spin" aria-hidden="true" /> : <Sparkles size={16} aria-hidden="true" />}
          {busy ? 'Hazırlanıyor…' : program ? 'Yenile' : 'Oluştur'}
        </button>
      </div>
      {error && <div className="fx-alert fx-alert--error">{error}</div>}
      {program && (
        <ol className="dz-genWeek">
          {program.days.map((d) => (
            <li key={d.dayIndex} className={d.rest ? 'is-rest' : ''}>
              <b>{['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'][d.dayIndex]}</b>
              <small>{d.rest ? 'Dinlen' : (d.name || '').split('·').pop().trim()}</small>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
