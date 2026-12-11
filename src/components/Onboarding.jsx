import React, { useState, useMemo, useEffect } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Sparkles,
  Check,
  Loader2,
  Flame,
  Utensils,
  Droplets,
  Dumbbell,
  Shield,
  Activity,
  Zap,
  Target,
  Trophy,
  Clock,
  HeartPulse,
  TrendingUp,
  Cpu,
  Layers,
  Scale,
  Award
} from 'lucide-react';
import { generateProgram } from '../lib/programGenerator.js';
import { calculateCalories, targets } from '../lib/calculations.js';
import { sounds } from '../lib/audio.js';

const TOTAL_STEPS = 4;

export default function Onboarding({ initialProfile = {}, onComplete, onCancel }) {
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Form State
  const [p, setP] = useState({
    name: initialProfile.name || '',
    sex: initialProfile.sex || 'male',
    age: initialProfile.age || 25,
    height: initialProfile.height || 178,
    weight: initialProfile.weight || 76,
    targetWeight: initialProfile.targetWeight || 74,
    bodyType: initialProfile.bodyType || 'athletic',
    goal: initialProfile.goal || 'recomp',
    focus: initialProfile.focus || 'shoulders-abs',
    training: initialProfile.training || 'home',
    equipment: initialProfile.equipment || ['adjustable'],
    dumbbellWeights: initialProfile.dumbbellWeights || '2×5 kg, 2×10 kg',
    trainingFrequency: initialProfile.trainingFrequency || 4,
    sessionDuration: initialProfile.sessionDuration || 45,
    dietStyle: initialProfile.dietStyle || 'turkish',
    experience: initialProfile.experience || 'returning',
    directorMode: initialProfile.directorMode || 'ai_auto',
    injuries: initialProfile.injuries || 'Yok'
  });

  const setField = (key, value) => {
    sounds.tap();
    setP((prev) => ({ ...prev, [key]: value }));
  };

  // Real-time metabolic calculations
  const liveStats = useMemo(() => {
    const w = Number(p.weight) || 75;
    const h = Number(p.height) || 178;
    const a = Number(p.age) || 25;
    const isMale = p.sex === 'male';

    const bmr = Math.round(
      isMale
        ? 10 * w + 6.25 * h - 5 * a + 5
        : 10 * w + 6.25 * h - 5 * a - 161
    );

    const freq = Number(p.trainingFrequency) || 4;
    const mult = freq <= 3 ? 1.35 : freq <= 5 ? 1.5 : 1.65;
    const tdee = Math.round(bmr * mult);

    let targetKcal = tdee;
    if (p.goal === 'cut') targetKcal = Math.round(tdee - 450);
    else if (p.goal === 'gain') targetKcal = Math.round(tdee + 350);
    else if (p.goal === 'recomp') targetKcal = Math.round(tdee - 150);

    const proteinG = Math.round(w * (p.goal === 'cut' ? 2.2 : 2.0));
    const fatG = Math.round((targetKcal * 0.25) / 9);
    const carbsG = Math.max(80, Math.round((targetKcal - (proteinG * 4 + fatG * 9)) / 4));
    const waterL = ((Math.round((w * 35) / 100) * 100) / 1000).toFixed(1);

    const bmi = (w / ((h / 100) * (h / 100))).toFixed(1);
    const targetLossOrGain = (Number(p.targetWeight || w) - w).toFixed(1);

    return {
      bmr,
      tdee,
      targetKcal,
      proteinG,
      carbsG,
      fatG,
      waterL,
      bmi,
      targetLossOrGain
    };
  }, [p]);

  const stepValid = useMemo(() => {
    if (step === 1) return p.age >= 12 && p.height >= 120 && p.weight >= 30;
    return true;
  }, [step, p]);

  const handleNext = () => {
    if (!stepValid) return;
    sounds.tap();
    if (step < TOTAL_STEPS) {
      setStep((s) => s + 1);
      if (step === TOTAL_STEPS - 1) {
        sounds.success();
      }
    }
  };

  const handleBack = () => {
    sounds.tap();
    setStep((s) => Math.max(1, s - 1));
  };

  const buildFinalProfile = () => {
    const isGym = p.training === 'gym';
    return {
      ...initialProfile,
      name: p.name.trim() || 'Şampiyon',
      sex: p.sex,
      age: Number(p.age) || 25,
      height: Number(p.height) || 178,
      weight: Number(p.weight) || 76,
      targetWeight: Number(p.targetWeight) || Number(p.weight) || 74,
      bodyType: p.bodyType,
      goal: p.goal,
      focus: p.focus,
      training: isGym ? 'gym' : 'home',
      trainingFrequency: Number(p.trainingFrequency) || 4,
      sessionDuration: Number(p.sessionDuration) || 45,
      equipment: isGym ? ['gym', 'barbell', 'cables'] : p.equipment,
      dumbbellWeights: p.dumbbellWeights,
      dietStyle: p.dietStyle,
      diet: p.dietStyle === 'fasting' ? 'Aralıklı Oruç (16:8)' : 'Yüksek Proteinli Türk Sporcu Mutfağı',
      experience: p.experience,
      directorMode: p.directorMode,
      injuries: p.injuries || 'Yok',
      water: Math.round((Number(p.weight) || 75) * 35),
      startWeight: Number(p.weight) || 76,
      onboarded: true,
      onboardedAt: new Date().toISOString()
    };
  };

  const handleComplete = async (generateWithAI = false) => {
    setError('');
    const finalProfile = buildFinalProfile();

    if (generateWithAI) {
      setBusy(true);
      try {
        await generateProgram(finalProfile);
      } catch (err) {
        setBusy(false);
        setError(`AI program üretimi atlandı: ${err.message}. Hazır programla devam ediliyor.`);
      }
    }

    sounds.success();
    await onComplete(finalProfile);
  };

  return (
    <div className="fx-quizOverlay">
      {/* Üst Bar */}
      <header className="fx-quizTopBar">
        <div className="fx-quizBrand">
          <span className="fx-logo">
            FIT<span>.</span>
          </span>
          <span className="fx-quizTag">HIZLI SPORCU KURULUMU</span>
        </div>

        <div className="fx-quizProgressWrap">
          <div className="fx-quizProgressMeta">
            <span>ADIM {step} / {TOTAL_STEPS}</span>
            <b>%{Math.round((step / TOTAL_STEPS) * 100)}</b>
          </div>
          <div className="fx-quizProgressBar">
            <span style={{ width: `${(step / TOTAL_STEPS) * 100}%` }} />
          </div>
        </div>

        <button
          type="button"
          className="fx-btn fx-btn--ghost fx-btn--sm"
          onClick={() => (onCancel ? onCancel() : handleComplete(false))}
          title="Hızlı Geç"
          style={{ whiteSpace: 'nowrap' }}
        >
          Hızlı Geç
        </button>
      </header>

      {/* Canlı Hedef Özeti Şeridi */}
      <div className="fx-quizTelemetryStrip">
        <div className="fx-stripPod">
          <small>GÜNLÜK KALORİ</small>
          <strong>{liveStats.targetKcal} <span className="unit">kcal</span></strong>
        </div>
        <div className="fx-stripPod">
          <small>PROTEİN HEDEFİ</small>
          <strong style={{ color: 'var(--dz-text)' }}>{liveStats.proteinG} <span className="unit">g</span></strong>
        </div>
        <div className="fx-stripPod">
          <small>SU HEDEFİ</small>
          <strong style={{ color: 'var(--dz-up)' }}>{liveStats.waterL} <span className="unit">L</span></strong>
        </div>
        <div className="fx-stripPod">
          <small>ANTRENMAN</small>
          <strong>{p.trainingFrequency} <span className="unit">gün/hf</span></strong>
        </div>
      </div>

      {/* Ana Soru Sahnesi */}
      <main className="fx-quizStage">
        {/* ADIM 1: TANIŞALIM (İSİM, BOY, KİLO, YAŞ) */}
        {step === 1 && (
          <div className="fx-quizStep animate-slideUp">
            <span className="fx-stepBadge">ADIM 1 / 4 · TANIŞALIM</span>
            <h1 className="fx-stepHeadline">Sana özel program için boy ve kilonu girelim!</h1>
            <p className="fx-stepDesc">
              Kalori, protein ve su hedeflerin ile öneri beslenme programın bu bilgilere göre otomatik hesaplanır.
            </p>

            <div className="fx-stepFormBox">
              <label className="fx-quizInputRow">
                <span>ADIN (SANA NASIL HİTAP EDELİM?)</span>
                <input
                  type="text"
                  autoFocus
                  placeholder="Örn: Eren"
                  value={p.name}
                  onChange={(e) => setP({ ...p, name: e.target.value })}
                />
              </label>

              <div className="fx-quizGrid2">
                <div className="fx-quizField">
                  <span>CİNSİYET</span>
                  <div className="fx-binaryChoiceRow">
                    <button
                      type="button"
                      className={`fx-binaryBtn ${p.sex === 'male' ? 'active' : ''}`}
                      onClick={() => setField('sex', 'male')}
                    >
                      ERKEK
                    </button>
                    <button
                      type="button"
                      className={`fx-binaryBtn ${p.sex === 'female' ? 'active' : ''}`}
                      onClick={() => setField('sex', 'female')}
                    >
                      KADIN
                    </button>
                  </div>
                </div>

                <label className="fx-quizInputRow">
                  <span>YAŞ</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="12"
                    max="90"
                    value={p.age}
                    onChange={(e) => setField('age', e.target.value)}
                  />
                </label>
              </div>

              <div className="fx-quizGrid3">
                <label className="fx-quizInputRow">
                  <span>BOY (CM)</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={p.height}
                    onChange={(e) => setField('height', e.target.value)}
                  />
                </label>

                <label className="fx-quizInputRow">
                  <span>KİLO (KG)</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.5"
                    value={p.weight}
                    onChange={(e) => setField('weight', e.target.value)}
                  />
                </label>

                <label className="fx-quizInputRow">
                  <span>HEDEF KİLO (KG)</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.5"
                    value={p.targetWeight}
                    onChange={(e) => setField('targetWeight', e.target.value)}
                  />
                </label>
              </div>

              <div className="fx-telemetryInsight">
                <Activity size={16} className="fx-accentIcon" />
                <span>
                  Vücut Kitle İndeksin (BMI): <b>{liveStats.bmi}</b> · Hedefin için günlük{' '}
                  <b>{liveStats.targetKcal} kcal</b> ve <b>{liveStats.proteinG}g protein</b> öneriliyor!
                </span>
              </div>
            </div>
          </div>
        )}

        {/* ADIM 2: ANA HEDEF & ODAK BÖLGE */}
        {step === 2 && (
          <div className="fx-quizStep animate-slideUp">
            <span className="fx-stepBadge">ADIM 2 / 4 · HEDEFİNİ SEÇ</span>
            <h1 className="fx-stepHeadline">En büyük spor hedefin hangisi?</h1>
            <p className="fx-stepDesc">
              Seçtiğin hedefe göre antrenman temposu ve beslenme kalorisi otomatik ayarlanır.
            </p>

            <div className="fx-quizBentoGrid4">
              <button
                type="button"
                className={`fx-quizCard ${p.goal === 'recomp' ? 'selected' : ''}`}
                onClick={() => setField('goal', 'recomp')}
              >
                <div className="fx-cardTag">EN POPÜLER</div>
                <div className="fx-cardIconBox" style={{ color: 'var(--dz-text)' }}>
                  <TrendingUp size={26} />
                </div>
                <h3>Fit & Atletik Vücut (Recomp)</h3>
                <p>Aynı anda hem yağ yakıp sıkılaş, hem de temiz kas kütlesi kazan.</p>
                <span className="fx-cardSelectTick"><Check size={14} /></span>
              </button>

              <button
                type="button"
                className={`fx-quizCard ${p.goal === 'cut' ? 'selected' : ''}`}
                onClick={() => setField('goal', 'cut')}
              >
                <div className="fx-cardTag">-450 KCAL</div>
                <div className="fx-cardIconBox" style={{ color: 'var(--dz-accent)' }}>
                  <Flame size={26} />
                </div>
                <h3>Hızlı Yağ Yakımı & Definasyon</h3>
                <p>Kas kaybetmeden fazlalıklardan kurtul ve karın hatlarını ortaya çıkar.</p>
                <span className="fx-cardSelectTick"><Check size={14} /></span>
              </button>

              <button
                type="button"
                className={`fx-quizCard ${p.goal === 'gain' ? 'selected' : ''}`}
                onClick={() => setField('goal', 'gain')}
              >
                <div className="fx-cardTag">+350 KCAL</div>
                <div className="fx-cardIconBox" style={{ color: 'var(--dz-up)' }}>
                  <Dumbbell size={26} />
                </div>
                <h3>Kas Yap & Hacimlen (Bulk)</h3>
                <p>Kol, göğüs ve omuz hacmini büyütmek için yüksek proteinli büyüme modu.</p>
                <span className="fx-cardSelectTick"><Check size={14} /></span>
              </button>

              <button
                type="button"
                className={`fx-quizCard ${p.goal === 'strength' ? 'selected' : ''}`}
                onClick={() => setField('goal', 'strength')}
              >
                <div className="fx-cardTag">MAKSİMUM GÜÇ</div>
                <div className="fx-cardIconBox" style={{ color: 'var(--dz-text-2)' }}>
                  <Trophy size={26} />
                </div>
                <h3>Saf Kuvvet & Kondisyon</h3>
                <p>Ağırlık rekorlarını (1RM) kırmak ve patlayıcı atletik güç kazanmak.</p>
                <span className="fx-cardSelectTick"><Check size={14} /></span>
              </button>
            </div>

            <div className="fx-stepSubSection">
              <span className="fx-subLabel">ÖNCELİKLİ GELİŞTİRMEK İSTEDİĞİN BÖLGE:</span>
              <div className="fx-frequencySelector">
                {[
                  ['shoulders-abs', 'Omuz & Karın', 'Geniş Omuz · Six-Pack'],
                  ['upper', 'Göğüs & Kol', 'Üst Vücut Hacmi'],
                  ['sixpack', 'Sıkı Karın & Bel', 'Core & Yağ Yakımı'],
                  ['balanced', 'Tüm Vücut', 'Dengeli Gelişim']
                ].map(([key, label, sub]) => (
                  <button
                    key={key}
                    type="button"
                    className={`fx-freqBtn ${p.focus === key ? 'active' : ''}`}
                    onClick={() => setField('focus', key)}
                  >
                    <strong>{label}</strong>
                    <small>{sub}</small>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ADIM 3: SPOR YERİ, GÜN SAYISI & BESLENME TARZI */}
        {step === 3 && (
          <div className="fx-quizStep animate-slideUp">
            <span className="fx-stepBadge">ADIM 3 / 4 · ANTRENMAN & BESLENME</span>
            <h1 className="fx-stepHeadline">Nerede spor yapıyorsun ve nasıl beslenirsin?</h1>
            <p className="fx-stepDesc">
              Sana sadece elindeki imkanlarla yapabileceğin hareketleri ve sevdiğin yemekleri önereceğiz.
            </p>

            <div className="fx-quizBentoGrid4">
              <button
                type="button"
                className={`fx-quizCard ${p.training === 'home' ? 'selected' : ''}`}
                onClick={() => setField('training', 'home')}
              >
                <div className="fx-cardTag">EVDE SPOR</div>
                <div className="fx-cardIconBox" style={{ color: 'var(--dz-up)' }}>
                  <Dumbbell size={26} />
                </div>
                <h3>Evde Dambıl ile</h3>
                <p>Evdeki dambıllarla etkili kas geliştirme ve yağ yakım antrenmanları.</p>
                <span className="fx-cardSelectTick"><Check size={14} /></span>
              </button>

              <button
                type="button"
                className={`fx-quizCard ${p.training === 'gym' ? 'selected' : ''}`}
                onClick={() => setField('training', 'gym')}
              >
                <div className="fx-cardTag">SPOR SALONU</div>
                <div className="fx-cardIconBox" style={{ color: 'var(--dz-text)' }}>
                  <Layers size={26} />
                </div>
                <h3>Spor Salonu (Gym)</h3>
                <p>Barbell, dambıl, kablo ve salon makineleriyle tam kapsamlı program.</p>
                <span className="fx-cardSelectTick"><Check size={14} /></span>
              </button>

              <button
                type="button"
                className={`fx-quizCard ${p.training === 'calisthenics' ? 'selected' : ''}`}
                onClick={() => setField('training', 'calisthenics')}
              >
                <div className="fx-cardTag">EKİPMANSIZ</div>
                <div className="fx-cardIconBox" style={{ color: 'var(--dz-accent)' }}>
                  <HeartPulse size={26} />
                </div>
                <h3>Vücut Ağırlığı</h3>
                <p>Hiçbir alet gerekmeden şınav, squat, plank ve core hareketleri.</p>
                <span className="fx-cardSelectTick"><Check size={14} /></span>
              </button>

              <button
                type="button"
                className={`fx-quizCard ${p.training === 'hiit' ? 'selected' : ''}`}
                onClick={() => setField('training', 'hiit')}
              >
                <div className="fx-cardTag">HIZLI & YOĞUN</div>
                <div className="fx-cardIconBox" style={{ color: 'var(--dz-text-2)' }}>
                  <Clock size={26} />
                </div>
                <h3>30 Dk Hızlı Antrenman</h3>
                <p>Vakti az olanlar için kısa sürede maksimum kalori yakan süpersetler.</p>
                <span className="fx-cardSelectTick"><Check size={14} /></span>
              </button>
            </div>

            <div className="fx-stepSubSection">
              <span className="fx-subLabel">HAFTADA KAÇ GÜN SPOR YAPACAKSIN?</span>
              <div className="fx-frequencySelector">
                {[3, 4, 5, 6].map((days) => (
                  <button
                    key={days}
                    type="button"
                    className={`fx-freqBtn ${Number(p.trainingFrequency) === days ? 'active' : ''}`}
                    onClick={() => setField('trainingFrequency', days)}
                  >
                    <strong>{days} Gün</strong>
                    <small>
                      {days === 3 ? 'Tüm Vücut' : days === 4 ? 'İdeal Tempo' : days === 5 ? 'Yoğun Gelişim' : 'Şampiyon Modu'}
                    </small>
                  </button>
                ))}
              </div>
            </div>

            <div className="fx-stepSubSection">
              <span className="fx-subLabel">SEVİYEN VE BESLENME TARZIN:</span>
              <div className="fx-frequencySelector">
                {[
                  ['turkish', 'Türk Mutfağı', 'Yumurta, Tavuk, Pilav, Yoğurt'],
                  ['fasting', 'Aralıklı Oruç', '16:8 Yağ Yakım Modu'],
                  ['lowcarb', 'Düşük Karb', 'Bol Protein & Hızlı Definasyon'],
                  ['balanced', 'Esnek Liste', 'Her Şeyden Dengeli Makro']
                ].map(([key, label, sub]) => (
                  <button
                    key={key}
                    type="button"
                    className={`fx-freqBtn ${p.dietStyle === key ? 'active' : ''}`}
                    onClick={() => setField('dietStyle', key)}
                  >
                    <strong>{label}</strong>
                    <small>{sub}</small>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ADIM 4: HAZIR ÖZET & BAŞLA */}
        {step === 4 && (
          <div className="fx-quizStep animate-slideUp">
            <div className="fx-blueprintHero">
              <span className="fx-blueprintEyebrow">
                <Sparkles size={14} /> HER ŞEY HAZIR // BAŞLIYORUZ
              </span>
              <h1 className="fx-blueprintTitle">
                Harika {p.name || 'Şampiyon'}! Kişisel Spor & Beslenme Planın Hazır!
              </h1>
              <p className="fx-blueprintSub">
                Boy ({p.height} cm) ve kilona ({p.weight} kg) göre günlük hedeflerin hesaplandı. İstediğin zaman Ayarlar veya Beslenme sekmesinden güncelleyebilirsin.
              </p>
            </div>

            <div className="fx-blueprintMatrixTable">
              <div className="fx-matrixCol fx-matrixCol--accent">
                <small>GÜNLÜK KALORİ HEDEFİN</small>
                <strong style={{ color: 'var(--dz-accent)' }}>{liveStats.targetKcal} <span className="unit">kcal</span></strong>
                <span>{p.goal === 'cut' ? 'Yağ Yakım Odaklı' : p.goal === 'gain' ? 'Kas Hacmi Odaklı' : 'Fit & Atletik Dengeli'}</span>
              </div>
              <div className="fx-matrixCol">
                <small>GÜNLÜK PROTEİN</small>
                <strong style={{ color: 'var(--dz-text)' }}>{liveStats.proteinG} <span className="unit">g</span></strong>
                <span>Kas gelişimi için ideal miktar</span>
              </div>
              <div className="fx-matrixCol">
                <small>GÜNLÜK SU HEDEFİN</small>
                <strong style={{ color: 'var(--dz-up)' }}>{liveStats.waterL} <span className="unit">Litre</span></strong>
                <span>Maksimum enerji ve toparlanma</span>
              </div>
              <div className="fx-matrixCol">
                <small>HAFTALIK ANTRENMAN</small>
                <strong>{p.trainingFrequency} <span className="unit">Gün</span></strong>
                <span>{p.training === 'gym' ? 'Spor Salonu Programı' : 'Ev / Dambıl Programı'}</span>
              </div>
            </div>

            {error && <div className="fx-alert fx-alert--error">{error}</div>}
          </div>
        )}
      </main>

      {/* Alt Navigasyon & Aksiyon Barı */}
      <footer className="fx-quizFooterBar">
        <div className="fx-footerInner">
          {step > 1 && (
            <button type="button" className="fx-quizBackBtn" onClick={handleBack} disabled={busy}>
              <ArrowLeft size={16} /> Geri
            </button>
          )}

          {step < TOTAL_STEPS ? (
            <button
              type="button"
              className="fx-quizNextBtn"
              onClick={handleNext}
              disabled={!stepValid || busy}
            >
              <span>{step === TOTAL_STEPS - 1 ? 'Planımı Göster' : 'Devam Et'}</span>
              <ArrowRight size={17} />
            </button>
          ) : (
            <div className="fx-blueprintActionGroup">
              <button
                type="button"
                className="fx-btn fx-solarBtn fx-btn--lg"
                onClick={() => handleComplete(false)}
                disabled={busy}
              >
                <Zap size={18} />
                <span>Hemen Uygulamaya Başla!</span>
              </button>

              <button
                type="button"
                className="fx-btn fx-ivoryBtn fx-btn--lg"
                onClick={() => handleComplete(true)}
                disabled={busy}
              >
                {busy ? <Loader2 size={18} className="fx-spin" /> : <Sparkles size={18} />}
                <span>{busy ? 'AI Programın Üretiliyor…' : 'AI ile Özel Program Üretip Başla'}</span>
              </button>
            </div>
          )}
        </div>
      </footer>
    </div>
  );
}
