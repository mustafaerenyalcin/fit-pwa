import React, { useState } from 'react';
import { Bar, Card, Facts, NumberField, Tiles } from './ui.jsx';

const GOLDEN = 1.618;

export default function AdonisRatioCalc({ entries }) {
  const last = (key) => entries?.weight?.find((w) => Number(w.payload?.[key]) > 0)?.payload[key];
  const [shoulder, setShoulder] = useState(String(last('shoulders') || ''));
  const [waist, setWaist] = useState(String(last('waist') || ''));

  const s = Number(shoulder);
  const w = Number(waist);
  const ready = s >= 70 && w >= 40;
  const ratio = ready ? Math.round((s / w) * 100) / 100 : null;
  const shoulderGap = ready ? Math.round(w * GOLDEN - s) : 0;
  const waistGap = ready ? Math.round(w - s / GOLDEN) : 0;

  return (
    <div className="dz-stack">
      <Card title="Ölçülerin" subtitle="Mezurayı omzun en geniş, belin en dar yerinden geçir.">
        <div className="dz-formGrid">
          <NumberField label="Omuz çevresi (cm)" value={shoulder} onChange={setShoulder} min="70" max="200" step="0.5" placeholder="118" />
          <NumberField label="Bel çevresi (cm)" value={waist} onChange={setWaist} min="40" max="180" step="0.5" placeholder="82" />
        </div>
      </Card>

      <Card title="Omuz-bel oranın">
        {ready ? (
          <>
            <Tiles
              items={[
                ['Oranın', ratio, `referans ${GOLDEN}`],
                ['Omuz farkı', shoulderGap > 0 ? `+${shoulderGap} cm` : 'Tamam', shoulderGap > 0 ? 'belin aynı kalırsa' : ''],
                ['Bel farkı', waistGap > 0 ? `−${waistGap} cm` : 'Tamam', waistGap > 0 ? 'omzun aynı kalırsa' : '']
              ]}
            />
            <Bar value={ratio - 1} max={GOLDEN - 1} label="Referans orana yakınlık" up={ratio >= 1.55} />
          </>
        ) : (
          <p className="dz-sub">Omuz ve bel ölçünü gir, oranın burada çıksın.</p>
        )}
      </Card>

      <Facts
        title="Bu oran ne anlatır?"
        items={[
          ['1,618 nedir?', 'Estetikte sık kullanılan bir referans. Sağlık ölçüsü değildir ve herkesin iskelet yapısı buna uymaz.'],
          ['Oranı ne değiştirir?', 'Yan omuz ve sırt çalışmak omzu genişletir; kalori dengesi bel ölçüsünü etkiler.']
        ]}
      />
    </div>
  );
}
