import React, { useState } from 'react';
import { Card, Choice, Field, NumberField } from '../components/ui.jsx';
import { PROFILE_GOALS, PROFILE_LIMITS, PROFILE_OPTIONS, profileNumberError } from '../lib/constants.js';
import { useI18n } from '../lib/i18n.js';

export default function ProfileView({ profile, onSaveProfile }) {
  const { t } = useI18n();
  const [form, setForm] = useState({
    name: profile.name || '',
    height: profile.height || '',
    weight: profile.weight || '',
    age: profile.age || '',
    sex: profile.sex || '',
    activity: profile.activity || 'medium',
    training: profile.training || 'home',
    experience: profile.experience || 'beginner',
    goal: profile.goal || 'recomp',
    focus: profile.focus || 'balanced',
    trainingFrequency: profile.trainingFrequency || 4,
    equipmentDumbbells: profile.equipmentDumbbells || '',
    injuries: profile.injuries || '',
    water: profile.water || 2500,
    steps: profile.steps || 8000,
    unitSystem: profile.unitSystem || 'metric'
  });
  const [msg, setMsg] = useState(null);

  const set = (field) => (val) => {
    setMsg(null);
    setForm((prev) => ({ ...prev, [field]: val }));
  };
  const select = (field, options, label, props = {}) => (
    <Field label={label} {...props}>
      <select className="dz-input" value={form[field]} onChange={(e) => set(field)(e.target.value)}>
        {options.map(([id, text]) => (
          <option key={id} value={id}>
            {text}
          </option>
        ))}
      </select>
    </Field>
  );

  const save = async (e) => {
    e.preventDefault();
    const next = { ...form, name: form.name.trim(), trainingFrequency: Number(form.trainingFrequency) };
    const keys = Object.keys(PROFILE_LIMITS).filter((key) => key !== 'age' || form.age !== '');
    const error = profileNumberError(form, keys);
    if (error) {
      setMsg({ tone: 'error', text: error });
      return;
    }
    for (const key of keys) next[key] = Number(form[key]);
    const ok = await onSaveProfile(next);
    setMsg(ok ? { tone: 'up', text: 'Profilin kaydedildi.' } : { tone: 'error', text: 'Kaydedilemedi. Tekrar dene.' });
  };

  return (
    <form className="dz-stack" onSubmit={save} noValidate>
      <Card title="Bilgilerin" subtitle="Kalori ve protein hedefin bunlara göre hesaplanır.">
        <div className="dz-formGrid">
          <Field label="Ad" wide>
            <input
              className="dz-input"
              value={form.name}
              onChange={(e) => set('name')(e.target.value)}
              autoComplete="given-name"
              maxLength={40}
            />
          </Field>
          <NumberField label="Boy (cm)" value={form.height} onChange={set('height')} />
          <NumberField label="Kilo (kg)" value={form.weight} onChange={set('weight')} step="0.1" />
          <NumberField label="Yaş" value={form.age} onChange={set('age')} />
          {select('sex', PROFILE_OPTIONS.sex, 'Biyolojik cinsiyet')}
          {select(
            'activity',
            PROFILE_OPTIONS.activity,
            'Günlük hareket',
            { wide: true }
          )}
          {select(
            'unitSystem',
            [['metric', t('profile.unitMetric')], ['imperial', t('profile.unitImperial')]],
            t('profile.unitLabel'),
            { wide: true }
          )}
        </div>
      </Card>

      <Card title="Hedefin">
        <div className="dz-stack dz-stack--tight">
          {PROFILE_GOALS.map(([id, title, desc]) => (
            <Choice key={id} active={form.goal === id} onClick={() => set('goal')(id)} title={title} desc={desc} />
          ))}
        </div>
        <div className="dz-formGrid">
          {select(
            'focus',
            PROFILE_OPTIONS.focus,
            'Öncelikli bölge'
          )}
          {select('trainingFrequency', PROFILE_OPTIONS.frequency, 'Haftalık antrenman')}
          <NumberField label="Su hedefi (ml)" value={form.water} onChange={set('water')} step="100" />
          <NumberField label="Adım hedefi" value={form.steps} onChange={set('steps')} step="500" />
        </div>
      </Card>

      <Card
        title="Antrenman koşulların"
        subtitle="Yeri veya ekipmanı değiştirirsen programını Antrenman ekranından yeniden oluştur."
      >
        <div className="dz-formGrid">
          {select('training', [['home', 'Ev'], ['gym', 'Spor salonu']], 'Yer')}
          {select('experience', PROFILE_OPTIONS.experience, 'Seviye')}
          <Field label="Evdeki ekipman" wide>
            <input
              className="dz-input"
              value={form.equipmentDumbbells}
              onChange={(e) => set('equipmentDumbbells')(e.target.value)}
              placeholder="Örn. 2 adet 5 kg, 2 adet 10 kg dambıl"
            />
          </Field>
          <Field label="Sakatlık veya hassas bölge" hint="Koç önerilerini buna göre hazırlar." wide>
            <input
              className="dz-input"
              value={form.injuries}
              onChange={(e) => set('injuries')(e.target.value)}
              placeholder="Örn. sol omuz"
            />
          </Field>
        </div>
      </Card>

      {msg && (
        <p className={`dz-msg dz-msg--${msg.tone}`} role={msg.tone === 'error' ? 'alert' : 'status'}>
          {msg.text}
        </p>
      )}
      <button type="submit" className="fx-btn fx-btn--primary fx-btn--block">
        Profili kaydet
      </button>
    </form>
  );
}
