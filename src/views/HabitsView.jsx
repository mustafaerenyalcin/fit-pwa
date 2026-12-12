import React, { useState } from 'react';
import { HeartPulse, Plus, Trash2 } from 'lucide-react';
import { Card, Facts, Field, PageHead } from '../components/ui.jsx';
import MacroBars from '../components/MacroBars.jsx';
import EmptyState from '../components/EmptyState.jsx';
import { useI18n } from '../lib/i18n.js';

const SLEEP_GOAL = 8;

export default function HabitsView({
  day,
  profile,
  entries,
  target,
  onAddHabit,
  onRemoveHabit,
  onQuickWaterAdd
}) {
  const { speechLang } = useI18n();
  const [sleep, setSleep] = useState('');
  const [water, setWater] = useState('');
  const [steps, setSteps] = useState('');
  const [energyLevel, setEnergyLevel] = useState(''); // 1-5; boşsa günün kayıtlı değeri
  const [notes, setNotes] = useState('');

  const todayHabitEntry = entries.habit.find((e) => e.day === day);
  const saved = todayHabitEntry?.payload || {};
  const currentWater = Number(todayHabitEntry?.payload?.water || 0);
  const currentSleep = Number(todayHabitEntry?.payload?.sleep || 0);
  const currentSteps = Number(todayHabitEntry?.payload?.steps || 0);

  const handleSubmit = (e) => {
    e.preventDefault();
    onAddHabit({
      ...saved,
      sleep: sleep ? Number(sleep) : currentSleep,
      water: water ? Number(water) : currentWater,
      steps: steps ? Number(steps) : currentSteps,
      energyLevel: Number(energyLevel || saved.energyLevel || 4),
      notes: notes.trim() || saved.notes || ''
    });
    setSleep('');
    setWater('');
    setSteps('');
    setNotes('');
    setEnergyLevel('');
  };

  // Smart Recovery Suggestion based on recent days
  const getRecoveryAdvice = () => {
    const recentWorkouts = entries.workout.filter((w) => {
      const diff = (new Date(day).getTime() - new Date(w.day).getTime()) / (1000 * 3600 * 24);
      return diff >= 0 && diff <= 3;
    });

    if (recentWorkouts.length >= 3) {
      return {
        level: 'warning',
        text: 'Son günlerde üst üste antrenman yaptın. Bugün veya yarın hafif bir yürüyüşle dinlenmek iyi gelir.'
      };
    }

    if (currentSleep > 0 && currentSleep < 6.5) {
      return {
        level: 'warning',
        text: 'Bugün 6,5 saatten az uyumuşsun. Bu akşam daha erken yatmayı dene.'
      };
    }

    return {
      level: 'good',
      text: 'Toparlanman dengeli görünüyor. Su ve uyku düzenini koru.'
    };
  };

  const recoveryAdvice = getRecoveryAdvice();

  const longDate = (iso) =>
    new Date(`${iso}T12:00:00`).toLocaleDateString(speechLang, { day: 'numeric', month: 'long' });

  return (
    <div lang="tr" className="dz-stack">
      <PageHead title="Uyku, su ve adım">Antrenmanın dışında kalan günlük alışkanlıklarını buradan takip et.</PageHead>

      <Card title="Bugün">
        <MacroBars
          items={[
            ['Uyku', currentSleep, SLEEP_GOAL, 'saat'],
            ['Su', currentWater, target.water, 'ml'],
            ['Adım', currentSteps, target.steps, '']
          ]}
        />
        <div className="dz-pills" role="group" aria-label="Su ekle">
          {[250, 500, 750].map((amt) => (
            <button key={amt} type="button" className="dz-pill" onClick={() => onQuickWaterAdd(amt)}>
              <Plus size={16} aria-hidden="true" /> {amt} ml su
            </button>
          ))}
        </div>
        <p className={`dz-msg ${recoveryAdvice.level === 'warning' ? 'dz-msg--warn' : ''}`}>{recoveryAdvice.text}</p>
      </Card>

      <div className="dz-cols">
        <Card title="Günü kaydet" subtitle="Boş bıraktığın alanlar bugünkü değerini korur.">
          <form className="dz-formGrid" onSubmit={handleSubmit}>
            {[
              ['Uyku (saat)', sleep, setSleep, currentSleep || 7.5, 24, '0.5'],
              ['Su (ml)', water, setWater, currentWater || 2500, 15000, '50'],
              ['Adım', steps, setSteps, currentSteps || 8000, 100000, '1']
            ].map(([label, value, setValue, placeholder, max, step]) => (
              <Field key={label} label={label}>
                <input
                  className="dz-input"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  max={max}
                  step={step}
                  placeholder={String(placeholder)}
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                />
              </Field>
            ))}
            <Field label="Enerji">
              <select className="dz-input" value={energyLevel || String(saved.energyLevel || 4)} onChange={(e) => setEnergyLevel(e.target.value)}>
                <option value="1">1 · Bitkin</option>
                <option value="2">2 · Düşük</option>
                <option value="3">3 · Normal</option>
                <option value="4">4 · İyi</option>
                <option value="5">5 · Çok iyi</option>
              </select>
            </Field>
            <Field label="Not" wide>
              <input className="dz-input" placeholder="Örn: Erken yattım, dinç uyandım." value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Field>
            <button type="submit" className="fx-btn fx-btn--primary dz-field--wide">
              Kaydet
            </button>
          </form>
        </Card>

        <Card title="Geçmiş">
          {entries.habit.length ? (
            <ul className="dz-rows">
              {entries.habit.slice(0, 30).map((h) => (
                <li className="dz-row" key={h.id}>
                  <span className="dz-rowText">
                    <b>{longDate(h.day)}</b>
                    <small>
                      {[
                        h.payload?.sleep && `${h.payload.sleep} saat uyku`,
                        h.payload?.water && `${h.payload.water} ml su`,
                        h.payload?.steps && `${Number(h.payload.steps).toLocaleString(speechLang)} adım`,
                        h.payload?.energyLevel && `enerji ${h.payload.energyLevel}/5`,
                        h.payload?.notes
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                  </span>
                  <button type="button" className="dz-iconBtn" onClick={() => onRemoveHabit(h.id)} aria-label={`${longDate(h.day)} kaydını sil`}>
                    <Trash2 size={18} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={HeartPulse} title="Henüz kayıt yok" description="Formdan ilk uyku ve su kaydını ekle." />
          )}
        </Card>
      </div>

      <Facts
        title="Neden önemli?"
        items={[
          ['Uyku', 'Yetişkinlere günde 7–9 saat önerilir. Hafta sonu dahil benzer saatte yatmak uyku kalitesini artırır.'],
          ['Su', 'İhtiyacın kilona, havaya ve terlemene göre değişir. İdrar renginin açık sarı olması iyi bir işarettir.'],
          ['Adım', 'Gün içindeki hareket toplam enerji harcamana katkı yapar ve antrenman dışında aktif kalmanı sağlar.']
        ]}
      />
    </div>
  );
}
