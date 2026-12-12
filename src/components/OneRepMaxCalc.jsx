import React, { useState } from 'react';
import { Card, Facts, Field, NumberField, Tiles } from './ui.jsx';
import {
  calculateDotsScore,
  calculateOneRepMax,
  calculatePlateLoadout,
  calculateWilksScore
} from '../lib/calculations.js';

const ZONES = [
  [100, '1 tekrar', 'Maksimum'],
  [95, '2 tekrar', 'Güç'],
  [90, '3–4 tekrar', 'Güç'],
  [85, '5–6 tekrar', 'Güç'],
  [80, '7–8 tekrar', 'Kas gelişimi'],
  [75, '9–10 tekrar', 'Kas gelişimi'],
  [70, '11–12 tekrar', 'Kas gelişimi'],
  [65, '13–15 tekrar', 'Dayanıklılık']
];

export default function OneRepMaxCalc({ profile }) {
  const [weight, setWeight] = useState('80');
  const [reps, setReps] = useState('6');
  const [bar, setBar] = useState('20');
  const [bodyWeight, setBodyWeight] = useState(String(profile?.weight || 75));
  const [sex, setSex] = useState(profile?.sex === 'female' ? 'female' : 'male');
  const [total, setTotal] = useState('');

  const max = calculateOneRepMax(weight, reps);
  const body = Number(bodyWeight) || 0;
  const base = Number(total) || max;
  const load = calculatePlateLoadout(Number(weight), Number(bar));

  return (
    <div className="dz-stack">
      <Card title="Kaldırdığın set">
        <div className="dz-formGrid">
          <NumberField label="Ağırlık (kg)" value={weight} onChange={setWeight} min="1" max="500" step="0.5" />
          <NumberField label="Tekrar" value={reps} onChange={setReps} min="1" max="20" step="1" />
        </div>
        <Tiles
          items={[
            ['Tahmini 1RM', max ? `${Math.round(max)} kg` : '–', 'tek tekrarlık maksimum'],
            ['Vücut ağırlığının', max && body ? `${Math.round((max / body) * 100) / 100} katı` : '–']
          ]}
        />
        {Number(reps) > 10 && <p className="dz-footnote">10 tekrarın üstünde tahmin daha az isabetlidir.</p>}
      </Card>

      <Card title="Bara takılacak plakalar" subtitle="Barın her iki ucuna da aynısını tak.">
        <Field label="Bar ağırlığı">
          <select className="dz-input" value={bar} onChange={(e) => setBar(e.target.value)}>
            {[20, 15, 10, 7.5].map((kg) => (
              <option key={kg} value={kg}>{kg} kg</option>
            ))}
          </select>
        </Field>
        {load.perSide.length > 0 ? (
          <ul className="dz-plates" aria-label="Tek tarafa takılacak plakalar">
            {load.perSide.map((p) => (
              <li key={p.weight} className="dz-chip">
                <b>{p.count} ×</b> {p.weight} kg
              </li>
            ))}
          </ul>
        ) : (
          <p className="dz-sub">Bu ağırlık için boş bar yeterli.</p>
        )}
        {load.remainderKg > 0 && (
          <p className="dz-footnote">
            En yakın yükleme {load.loadedTotalKg} kg. Kalan {load.remainderKg} kg için daha küçük plaka gerekir.
          </p>
        )}
      </Card>

      {max > 0 && (
        <Card title="Hangi ağırlıkla kaç tekrar?">
          <div className="dz-tableWrap">
            <table className="dz-table">
              <thead>
                <tr>
                  <th scope="col">1RM</th>
                  <th scope="col">Ağırlık</th>
                  <th scope="col">Tekrar</th>
                  <th scope="col">Amaç</th>
                </tr>
              </thead>
              <tbody>
                {ZONES.map(([pct, r, goal]) => (
                  <tr key={pct}>
                    <th scope="row">%{pct}</th>
                    <td className="dz-num">{Math.round((max * pct) / 100)} kg</td>
                    <td>{r}</td>
                    <td>{goal}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Card title="DOTS ve Wilks puanı" subtitle="Farklı kilodaki sporcuların gücünü karşılaştırmak için kullanılır.">
        <div className="dz-formGrid">
          <NumberField label="Vücut ağırlığı (kg)" value={bodyWeight} onChange={setBodyWeight} min="35" max="210" step="0.5" />
          <Field label="Cinsiyet">
            <select className="dz-input" value={sex} onChange={(e) => setSex(e.target.value)}>
              <option value="male">Erkek</option>
              <option value="female">Kadın</option>
            </select>
          </Field>
          <NumberField
            label="Squat + bench + deadlift toplamı (kg)"
            hint="Boş bırakırsan üstteki 1RM kullanılır."
            value={total}
            onChange={setTotal}
            min="0"
            max="1200"
            step="0.5"
            wide
          />
        </div>
        <Tiles
          items={[
            ['DOTS', base && body ? calculateDotsScore(base, body, sex) : '–'],
            ['Wilks', base && body ? calculateWilksScore(base, body, sex) : '–']
          ]}
        />
      </Card>

      <Facts
        title="Nasıl kullanılır?"
        items={[
          ['1RM nasıl bulunuyor?', 'Epley ve Brzycki formüllerinin ortalaması. Gerçek maksimumun o günkü formuna göre değişebilir.'],
          ['Kaç tekrar payı bırakmalı?', 'Çoğu sette 1–3 tekrar daha yapabilecekken durmak, toparlanmayı kolaylaştırır ve gelişimi yavaşlatmaz.']
        ]}
      />
    </div>
  );
}
