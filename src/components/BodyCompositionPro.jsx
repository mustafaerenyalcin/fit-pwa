import React, { useState } from 'react';
import { Card, Facts, NumberField, Tiles } from './ui.jsx';
import { calculateUsNavyBodyFat } from '../lib/calculations.js';

/** Mezurayla yağ oranı (US Navy), yağsız kütle ve FFMI. */
export default function BodyCompositionPro({ profile = {}, entries }) {
  const last = (key) => entries?.weight?.find((w) => Number(w.payload?.[key]) > 0)?.payload[key];
  const female = profile.sex === 'female';
  const [form, setForm] = useState({
    height: String(profile.height || ''),
    weight: String(last('weight') || profile.weight || ''),
    waist: String(last('waist') || ''),
    neck: String(last('neck') || ''),
    hip: String(last('hip') || ''),
    measured: ''
  });
  const num = (k) => Number(form[k]) || 0;

  const navy =
    num('height') && num('waist') && num('neck') && (!female || num('hip'))
      ? calculateUsNavyBodyFat({
          sex: female ? 'female' : 'male',
          heightCm: num('height'),
          waistCm: num('waist'),
          neckCm: num('neck'),
          hipCm: num('hip')
        })
      : null;
  const fat = num('measured') >= 3 && num('measured') <= 60 ? num('measured') : navy;
  const lean = fat !== null && num('weight') ? Math.round(num('weight') * (1 - fat / 100) * 10) / 10 : null;
  const meters = num('height') / 100;
  const ffmi = lean && meters ? Math.round((lean / meters ** 2 + 6.1 * (1.8 - meters)) * 10) / 10 : null;

  const fields = [
    ['height', 'Boy (cm)', '178'],
    ['weight', 'Kilo (kg)', '75'],
    ['waist', 'Bel, göbek hizası (cm)', '84'],
    ['neck', 'Boyun (cm)', '38'],
    ...(female ? [['hip', 'Kalça (cm)', '98']] : [])
  ];

  return (
    <div className="dz-stack">
      <Card title="Yağ oranını hesapla">
        <div className="dz-formGrid">
          {fields.map(([key, label, placeholder]) => (
            <NumberField
              key={key}
              label={label}
              placeholder={placeholder}
              value={form[key]}
              onChange={(v) => setForm((f) => ({ ...f, [key]: v }))}
              min="20"
              max="260"
              step="0.5"
            />
          ))}
          <NumberField
            label="Cihazla ölçülen yağ oranı (%)"
            hint="Varsa yaz; mezura hesabı yerine bu kullanılır."
            value={form.measured}
            onChange={(v) => setForm((f) => ({ ...f, measured: v }))}
            min="3"
            max="60"
            step="0.1"
            wide
          />
        </div>
        <Tiles
          items={[
            ['Yağ oranı', fat !== null ? `%${fat}` : '–', fat === null ? 'bel ve boyun ölçünü gir' : form.measured ? 'senin ölçümün' : 'mezurayla tahmin'],
            ['Yağsız kütle', lean ? `${lean} kg` : '–'],
            ['FFMI', ffmi || '–', 'boya göre kas miktarı']
          ]}
        />
      </Card>
      <Facts
        title="Sonuç ne kadar doğru?"
        items={[
          ['Yağ oranı', 'Mezura yöntemi yaklaşık 3–4 puan sapabilir. Aynı yöntemle düzenli ölçüp değişime bakmak tek sayıdan daha anlamlıdır.'],
          ['FFMI', 'Erkeklerde 18–20, kadınlarda 15–17 ortalamadır. 25 üstü, uzun yıllar antrenman yapan sporcularda bile nadirdir.']
        ]}
      />
    </div>
  );
}
