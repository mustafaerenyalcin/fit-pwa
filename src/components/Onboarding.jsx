import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import { Bar, Choice, Field, NumberField, Tiles, useDialog } from './ui.jsx';
import { PROFILE_GOALS, PROFILE_OPTIONS, profileNumberError } from '../lib/constants.js';
import { aiAvailable } from '../lib/api.js';
import { generateProgram } from '../lib/programGenerator.js';
import { targets } from '../lib/calculations.js';

const TITLES = ['Seni tanıyalım', 'Hedefin ne?', 'Nerede çalışacaksın?', 'Günlük hedeflerin hazır'];
const LAST = TITLES.length;
const num = (v) => Number(v).toLocaleString('tr-TR');

/** İlk kurulum ve Ayarlar'daki "yeniden ayarla" akışı */
export default function Onboarding({ initialProfile = {}, onComplete, onCancel }) {
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const headingRef = useRef(null);
  const [p, setP] = useState({
    name: initialProfile.name || '',
    sex: initialProfile.sex || '',
    age: initialProfile.age || '',
    height: initialProfile.height || '',
    weight: initialProfile.weight || '',
    activity: initialProfile.activity || 'medium',
    goal: initialProfile.goal || 'recomp',
    focus: initialProfile.focus || 'balanced',
    training: initialProfile.training || 'home',
    trainingFrequency: initialProfile.trainingFrequency || 3,
    experience: initialProfile.experience || 'beginner',
    equipmentDumbbells: initialProfile.equipmentDumbbells || initialProfile.dumbbellWeights || '',
    injuries: initialProfile.injuries || ''
  });

  // Adım değişince ekran okuyucu ve klavye yeni başlıktan devam eder
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) firstRender.current = false;
    else headingRef.current?.focus();
  }, [step]);

  // Ayarlar'dan açıldığında uygulamanın üstünde bir penceredir, ilk kurulumda sayfanın kendisidir
  const dialog = useDialog(onCancel || (() => {}));

  const set = (field) => (value) => {
    setError('');
    setP((prev) => ({ ...prev, [field]: value }));
  };
  const select = (field, options, label, props = {}) => (
    <Field label={label} {...props}>
      <select className="dz-input" value={p[field]} onChange={(e) => set(field)(e.target.value)}>
        {options.map(([id, text]) => (
          <option key={id} value={id}>
            {text}
          </option>
        ))}
      </select>
    </Field>
  );

  const profile = {
    ...p,
    name: p.name.trim(),
    age: Number(p.age),
    height: Number(p.height),
    weight: Number(p.weight),
    trainingFrequency: Number(p.trainingFrequency),
    // Yeniden ayarlarken elle belirlenmiş su hedefi korunur
    water: (onCancel && initialProfile.water) || Math.min(5000, Math.round((Number(p.weight) * 35) / 100) * 100),
    steps: initialProfile.steps || 8000
  };
  const goal = targets(profile);

  const next = (e) => {
    e.preventDefault();
    const problem = step === 1 ? profileNumberError(p, ['age', 'height', 'weight']) : '';
    if (problem) return setError(problem);
    if (step < LAST) return setStep(step + 1);
    return finish(false);
  };

  const finish = async (withAi) => {
    setBusy(true);
    setError('');
    if (withAi) {
      try {
        await generateProgram(profile);
      } catch (err) {
        setError(`AI programı hazırlanamadı: ${err.message} Hazır programla başlayabilirsin.`);
        setBusy(false);
        return;
      }
    }
    await onComplete({ ...profile, onboarded: true, onboardedAt: new Date().toISOString() });
  };

  return (
    <div lang="tr" className="dz-setup dz-page" {...(onCancel ? { ...dialog, role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Hedeflerini yeniden ayarla' } : {})}>
      <form className="dz-setupBox" onSubmit={next} noValidate>
        <header className="dz-setupHead">
          {step > 1 ? (
            <button type="button" className="dz-iconBtn" onClick={() => setStep(step - 1)} disabled={busy} aria-label="Önceki adım">
              <ArrowLeft size={20} aria-hidden="true" />
            </button>
          ) : (
            <span className="dz-iconBtn" aria-hidden="true" />
          )}
          <Bar value={step} max={LAST} label={`Adım ${step} / ${LAST}`} thin />
          {onCancel ? (
            <button type="button" className="dz-iconBtn fx-modalClose" onClick={onCancel} aria-label="Kapat">
              <X size={20} aria-hidden="true" />
            </button>
          ) : (
            <span className="dz-num dz-setupCount">
              {step}/{LAST}
            </span>
          )}
        </header>

        <div className="dz-stack dz-setupBody">
          <h1 className="dz-authTitle" tabIndex={-1} ref={headingRef}>
            {TITLES[step - 1]}
          </h1>

          {step === 1 && (
            <>
              <p className="dz-sub">Kalori, protein ve su hedefin bu bilgilerle hesaplanır. Sonra Ayarlar’dan değiştirebilirsin.</p>
              <div className="dz-formGrid">
                <Field label="Ad (isteğe bağlı)" wide>
                  <input
                    className="dz-input"
                    value={p.name}
                    onChange={(e) => set('name')(e.target.value)}
                    autoComplete="given-name"
                    maxLength={40}
                  />
                </Field>
                <NumberField label="Yaş" value={p.age} onChange={set('age')} />
                <NumberField label="Boy (cm)" value={p.height} onChange={set('height')} />
                <NumberField label="Kilo (kg)" value={p.weight} onChange={set('weight')} step="0.1" />
                {select('sex', PROFILE_OPTIONS.sex, 'Biyolojik cinsiyet')}
                {select('activity', PROFILE_OPTIONS.activity, 'Günlük hareket', { wide: true })}
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div className="dz-stack dz-stack--tight">
                {PROFILE_GOALS.map(([id, title, desc]) => (
                  <Choice key={id} active={p.goal === id} onClick={() => set('goal')(id)} title={title} desc={desc} />
                ))}
              </div>
              {select('focus', PROFILE_OPTIONS.focus, 'Öncelikli bölge')}
            </>
          )}

          {step === 3 && (
            <>
              <div className="dz-stack dz-stack--tight">
                <Choice
                  active={p.training === 'home'}
                  onClick={() => set('training')('home')}
                  title="Evde"
                  desc="Dambıl, sandalye ve vücut ağırlığıyla."
                />
                <Choice
                  active={p.training === 'gym'}
                  onClick={() => set('training')('gym')}
                  title="Spor salonunda"
                  desc="Halter, makine ve kablo hareketleriyle."
                />
              </div>
              <div className="dz-formGrid">
                {select('trainingFrequency', PROFILE_OPTIONS.frequency, 'Haftada kaç gün?')}
                {select('experience', PROFILE_OPTIONS.experience, 'Seviyen')}
                {p.training === 'home' && (
                  <Field label="Evdeki ekipman (isteğe bağlı)" wide>
                    <input
                      className="dz-input"
                      value={p.equipmentDumbbells}
                      onChange={(e) => set('equipmentDumbbells')(e.target.value)}
                      placeholder="Örn. 2 adet 5 kg dambıl"
                      maxLength={200}
                    />
                  </Field>
                )}
                <Field label="Sakatlık veya hassas bölge (isteğe bağlı)" wide>
                  <input
                    className="dz-input"
                    value={p.injuries}
                    onChange={(e) => set('injuries')(e.target.value)}
                    placeholder="Örn. sol omuz"
                    maxLength={200}
                  />
                </Field>
              </div>
            </>
          )}

          {step === 4 && (
            <>
              <Tiles
                items={[
                  ['Kalori', goal.calories ? `${num(goal.calories)} kcal` : 'Yok'],
                  ['Protein', `${goal.protein} g`],
                  ['Su', `${num(goal.water)} ml`],
                  ['Antrenman', `${profile.trainingFrequency} gün`, 'haftada']
                ]}
              />
              {!goal.calories && <p className="dz-msg">Kalori hedefi için biyolojik cinsiyet bilgisi gerekiyor. İstersen sonra eklersin.</p>}
              <p className="dz-sub">
                Hazır programla hemen başlayabilirsin.
                {aiAvailable() && ' İstersen yapay zekâ, yazdığın ekipmana ve gün sayısına göre program hazırlar.'}
              </p>
            </>
          )}

          {error && (
            <p className="dz-msg dz-msg--error" role="alert">
              {error}
            </p>
          )}
        </div>

        <footer className="dz-stack dz-stack--tight">
          <button type="submit" className="fx-btn fx-btn--primary fx-btn--block" disabled={busy}>
            {step < LAST ? 'Devam' : onCancel ? 'Kaydet' : 'Hazır programla başla'}
          </button>
          {step === LAST && aiAvailable() && (
            <button type="button" className="fx-btn fx-btn--ghost fx-btn--block" disabled={busy} onClick={() => finish(true)}>
              {busy ? 'Hazırlanıyor, bir dakika sürebilir…' : 'AI ile program hazırla'}
            </button>
          )}
        </footer>
      </form>
    </div>
  );
}
