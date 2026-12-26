import React, { useState } from 'react';
import { Card, Facts, Field, NumberField, Pills, Tiles } from './ui.jsx';
import MacroBars from './MacroBars.jsx';
import { calculateBMR, calculateCalorieCycleSplit, calculateKatchMcArdleBMR, targets } from '../lib/calculations.js';
import { ACTIVITY_LEVELS } from '../lib/constants.js';

const GOALS = [
  ['cut', 'Yağ azalt', -400],
  ['recomp', 'Koru', 0],
  ['gain', 'Kas kazan', 300]
];

export default function MetabolicEngineCalc({ profile = {} }) {
  const [form, setForm] = useState({
    age: String(profile.age || 25),
    height: String(profile.height || 175),
    weight: String(profile.weight || 75),
    sex: profile.sex === 'female' ? 'female' : 'male',
    activity: profile.activity || 'medium',
    bodyFat: ''
  });
  const [goal, setGoal] = useState(GOALS.some(([id]) => id === profile.goal) ? profile.goal : 'recomp');
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));

  const weight = Number(form.weight) || 0;
  const bodyFat = Number(form.bodyFat);
  const usesLeanMass = bodyFat >= 4 && bodyFat <= 55;
  const bmr = usesLeanMass ? calculateKatchMcArdleBMR(weight, bodyFat) : calculateBMR(form);
  const tdee = bmr ? Math.round(bmr * ACTIVITY_LEVELS[form.activity].multiplier) : null;
  const delta = GOALS.find(([id]) => id === goal)[2];
  // Büyüme çağında kalori açığı hedeflenmez
  const kcal = tdee ? Math.max(1200, tdee + (Number(form.age) < 18 ? Math.max(0, delta) : delta)) : null;
  const protein = weight ? targets({ weight, goal }).protein : 0;
  const fat = Math.round(weight * 0.8);
  const carbs = kcal ? Math.max(50, Math.round((kcal - protein * 4 - fat * 9) / 4)) : 0;
  const cycle = kcal ? calculateCalorieCycleSplit(kcal, protein, fat, 150) : null;

  return (
    <div className="dz-stack">
      <Card title="Bilgilerin" subtitle="Profilinden dolduruldu. Buradaki değişiklik profilini etkilemez.">
        <div className="dz-formGrid">
          <NumberField label="Yaş" value={form.age} onChange={set('age')} min="14" max="100" step="1" />
          <Field label="Cinsiyet">
            <select className="dz-input" value={form.sex} onChange={(e) => set('sex')(e.target.value)}>
              <option value="male">Erkek</option>
              <option value="female">Kadın</option>
            </select>
          </Field>
          <NumberField label="Boy (cm)" value={form.height} onChange={set('height')} min="120" max="240" />
          <NumberField label="Kilo (kg)" value={form.weight} onChange={set('weight')} min="35" max="250" step="0.1" />
          <Field label="Hareket düzeyi" wide>
            <select className="dz-input" value={form.activity} onChange={(e) => set('activity')(e.target.value)}>
              <option value="low">Az: masa başı iş</option>
              <option value="medium">Orta: haftada 3–5 antrenman</option>
              <option value="high">Çok: ağır egzersiz veya fiziksel iş</option>
            </select>
          </Field>
          <NumberField
            label="Yağ oranı (%), biliyorsan"
            hint="Girersen hesap yağsız kütlene göre yapılır."
            value={form.bodyFat}
            onChange={set('bodyFat')}
            min="4"
            max="55"
            step="0.5"
            wide
          />
        </div>
      </Card>

      <Card title="Günlük ihtiyacın">
        <Pills label="Hedef" value={goal} onChange={setGoal} options={GOALS.map(([id, label]) => [id, label])} />
        <Tiles
          items={[
            ['Dinlenirken', bmr ? `${bmr} kcal` : '–', 'BMR'],
            ['Günlük harcama', tdee ? `${tdee} kcal` : '–', 'TDEE'],
            ['Formül hedefi', kcal ? `${kcal} kcal` : '–', 'günde']
          ]}
        />
        {kcal ? (
          <>
            <MacroBars items={[['Protein', protein, 0, 'g'], ['Karbonhidrat', carbs, 0, 'g'], ['Yağ', fat, 0, 'g']]} />
            <p className="dz-footnote">
              İstersen antrenman günü {cycle.training.kcal} kcal ({cycle.training.carbs} g karbonhidrat), dinlenme günü{' '}
              {cycle.rest.kcal} kcal ({cycle.rest.carbs} g karbonhidrat) alarak aynı ortalamayı tutturabilirsin.
            </p>
          </>
        ) : (
          <p className="dz-footnote">Sonuç için yaş, boy ve kiloyu doldur.</p>
        )}
      </Card>

      <Facts
        title="Bu sayılar ne kadar doğru?"
        items={[
          ['Formül', 'Yağ oranı girmezsen Mifflin-St Jeor, girersen Katch-McArdle kullanılır. İkisi de tahmindir; kişiden kişiye yüzde 10 kadar sapabilir.'],
          ['Ne yapmalı?', 'Hedefi iki hafta uygula ve tartıyı izle. Kilon beklediğin yönde gitmiyorsa günde 100–200 kcal oynat.']
        ]}
      />
    </div>
  );
}
