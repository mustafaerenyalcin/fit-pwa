import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { Bar, Card, Facts, NumberField, Pills, Tiles } from './ui.jsx';

/** Günlük su hedefi önerisi ve bugünkü gerçek su kaydı. */
export default function HydrationSmartLab({ profile, entries, target, day, onQuickWaterAdd, onSaveTarget }) {
  const [weight, setWeight] = useState(String(profile?.weight || 75));
  const [minutes, setMinutes] = useState(45);
  const [heat, setHeat] = useState('mild');

  const kg = Number(weight);
  const suggested =
    kg >= 30 ? Math.round((kg * 33 + minutes * 10 + { cool: 0, mild: 200, hot: 600 }[heat]) / 50) * 50 : null;
  const drunk = Number(entries?.habit?.find((h) => h.day === day)?.payload?.water) || 0;
  const goal = target?.water || 2500;
  const liters = (ml) => `${(ml / 1000).toLocaleString('tr-TR', { maximumFractionDigits: 2 })} L`;

  return (
    <div className="dz-stack">
      <Card title="Bugün" subtitle={`${liters(drunk)} içtin, hedefin ${liters(goal)}`}>
        <Bar value={drunk} max={goal} label="Bugünkü su" up={drunk >= goal} />
        <div className="dz-pills" role="group" aria-label="Su ekle">
          {[250, 500, 750].map((ml) => (
            <button key={ml} type="button" className="dz-pill" onClick={() => onQuickWaterAdd?.(ml)}>
              <Plus size={16} aria-hidden="true" /> {ml} ml
            </button>
          ))}
        </div>
      </Card>

      <Card title="Hedefini hesapla">
        <NumberField label="Kilo (kg)" value={weight} onChange={setWeight} min="30" max="250" step="0.5" />
        <div className="dz-stack dz-stack--tight">
          <h4 className="dz-h4">Bugünkü antrenman</h4>
          <Pills
            label="Antrenman süresi"
            value={minutes}
            onChange={setMinutes}
            options={[[0, 'Yok'], [30, '30 dk'], [45, '45 dk'], [60, '60 dk'], [90, '90 dk']]}
          />
        </div>
        <div className="dz-stack dz-stack--tight">
          <h4 className="dz-h4">Hava</h4>
          <Pills label="Hava" value={heat} onChange={setHeat} options={[['cool', 'Serin'], ['mild', 'Ilıman'], ['hot', 'Sıcak']]} />
        </div>
        <Tiles items={[['Önerilen', suggested ? liters(suggested) : '–', 'içecek ve yemekteki su dahil']]} />
        {suggested && suggested !== goal && (
          <button type="button" className="fx-btn fx-btn--primary fx-btn--block" onClick={() => onSaveTarget?.(suggested)}>
            Günlük hedefim yap
          </button>
        )}
      </Card>

      <Facts
        title="Ne kadar su yeterli?"
        items={[
          ['Genel kural', 'Susadığında iç ve idrar rengini izle: açık sarı iyi bir işarettir.'],
          ['Uzun ve terli antrenman', 'Bir saati geçen antrenmanda terle tuz da kaybedilir. Tuzlu bir ara öğün çoğu zaman yeterlidir.'],
          ['Dikkat', 'Kısa sürede çok fazla su içmek de zararlıdır. Böbrek veya kalp rahatsızlığın varsa hedefini doktorunla belirle.']
        ]}
      />
    </div>
  );
}
