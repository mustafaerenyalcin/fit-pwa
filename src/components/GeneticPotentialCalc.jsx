import React, { useState } from 'react';
import { Card, Facts, Field, NumberField, Tiles } from './ui.jsx';
import { estimateNaturalPotential } from '../lib/calculations.js';

export default function GeneticPotentialCalc({ profile, entries }) {
  const last = (key) => entries?.weight?.find((w) => Number(w.payload?.[key]) > 0)?.payload[key];
  const [height, setHeight] = useState(String(profile?.height || ''));
  const [wrist, setWrist] = useState('');
  const [ankle, setAnkle] = useState('');
  const [bodyFat, setBodyFat] = useState('10');
  const [arm, setArm] = useState(String(last('arms') || ''));

  const valid = Number(height) >= 120 && Number(wrist) >= 12 && Number(ankle) >= 15;
  const result = valid ? estimateNaturalPotential({ heightCm: height, wristCm: wrist, ankleCm: ankle, bodyFat }) : null;
  const armGap = result && Number(arm) > 0 ? Math.round((result.armCm - Number(arm)) * 10) / 10 : null;

  return (
    <div className="dz-stack">
      <Card title="Ölçülerin" subtitle="Bilekleri en dar yerinden, mezurayı sıkmadan ölç.">
        <div className="dz-formGrid">
          <NumberField label="Boy (cm)" value={height} onChange={setHeight} min="120" max="230" />
          <NumberField label="El bileği (cm)" value={wrist} onChange={setWrist} min="12" max="25" step="0.1" placeholder="17,5" />
          <NumberField label="Ayak bileği (cm)" value={ankle} onChange={setAnkle} min="15" max="35" step="0.1" placeholder="22,5" />
          <NumberField label="Kolun şu an (cm)" value={arm} onChange={setArm} min="20" max="60" step="0.5" placeholder="36" />
          <Field label="Hangi yağ oranında?" wide>
            <select className="dz-input" value={bodyFat} onChange={(e) => setBodyFat(e.target.value)}>
              <option value="8">%8: yarışma formu</option>
              <option value="10">%10: çok belirgin kas</option>
              <option value="12">%12: atletik</option>
              <option value="15">%15: sürdürülebilir</option>
            </select>
          </Field>
        </div>
      </Card>

      <Card title="Tahmini doğal üst sınır">
        {result ? (
          <>
            <Tiles
              items={[
                ['Vücut ağırlığı', `${result.weightKg} kg`, `%${bodyFat} yağda`],
                ['Yağsız kütle', `${result.leanKg} kg`],
                ['Kol', `${result.armCm} cm`, armGap === null ? '' : armGap > 0 ? `${armGap} cm yol var` : 'sınıra ulaştın'],
                ['Göğüs', `${result.chestCm} cm`],
                ['Üst bacak', `${result.thighCm} cm`],
                ['Baldır', `${result.calfCm} cm`]
              ]}
            />
            <p className="dz-footnote">Buraya yaklaşmak çoğu kişi için uzun yıllar düzenli antrenman ister.</p>
          </>
        ) : (
          <p className="dz-sub">Boy, el bileği ve ayak bileği ölçünü gir.</p>
        )}
      </Card>

      <Facts
        title="Bu hesap neye dayanıyor?"
        items={[
          ['Formül', "Casey Butt'ın doğal vücut geliştirme sporcularının ölçülerinden çıkardığı denklem. Çoğunlukla erkek sporcular incelenmiştir."],
          ['Sınırı', 'Bir tahmindir, kişisel tavan değildir. Kadınlarda sonuç olması gerekenden yüksek çıkar.']
        ]}
      />
    </div>
  );
}
