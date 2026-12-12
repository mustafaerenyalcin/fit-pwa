import React, { useState } from 'react';
import { useI18n } from '../lib/i18n.js';

const W = 300;
const H = 110;
const PAD = 8;

/** Tek serili küçük çizgi grafik. Grafiğe dokununca o günün değeri üstte görünür. */
export default function MiniChart({ rows = [], title, unit = '' }) {
  const { speechLang } = useI18n();
  const [picked, setPicked] = useState(null);

  const data = (rows || [])
    .filter((r) => r && r.value !== undefined && r.value !== null && r.value !== '' && !Number.isNaN(Number(r.value)))
    .slice(-12)
    .map((r) => ({ day: r.day || '', value: Number(r.value) }));

  if (data.length < 2) {
    return (
      <div className="dz-chart">
        <h4 className="dz-h4">{title}</h4>
        <p className="dz-footnote">Grafik için en az iki ölçüm gerekiyor.</p>
      </div>
    );
  }

  const values = data.map((d) => d.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const points = data.map((d, i) => ({
    ...d,
    x: PAD + (i / (data.length - 1)) * (W - PAD * 2),
    y: max === min ? H / 2 : PAD + (1 - (d.value - min) / range) * (H - PAD * 2)
  }));
  const line = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const fmt = (n) => n.toLocaleString(speechLang, { maximumFractionDigits: 1 });
  const date = (iso) =>
    iso ? new Date(`${iso}T12:00:00`).toLocaleDateString(speechLang, { day: 'numeric', month: 'short' }) : '';
  const last = points[points.length - 1];
  const active = points[picked] || last;
  const diff = active.value - points[0].value;

  const pick = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientX - box.left) / box.width;
    setPicked(Math.max(0, Math.min(points.length - 1, Math.round(ratio * (points.length - 1)))));
  };

  return (
    <figure className="dz-chart">
      <figcaption>
        <h4 className="dz-h4">{title}</h4>
        <span>
          <b className="dz-num">
            {fmt(active.value)} {unit}
          </b>
          <small className="dz-num">
            {date(active.day)} · {diff > 0 ? '+' : ''}
            {fmt(diff)} {unit}
          </small>
        </span>
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`${title}: ${date(points[0].day)} ${fmt(points[0].value)} ${unit}, ${date(last.day)} ${fmt(last.value)} ${unit}. En düşük ${fmt(min)}, en yüksek ${fmt(max)}.`}
        onPointerMove={pick}
        onPointerDown={pick}
        onPointerLeave={() => setPicked(null)}
      >
        {[PAD, H / 2, H - PAD].map((y) => (
          <line key={y} x1="0" x2={W} y1={y} y2={y} className="dz-chartGrid" vectorEffect="non-scaling-stroke" />
        ))}
        <line x1={active.x} x2={active.x} y1="0" y2={H} className="dz-chartCursor" vectorEffect="non-scaling-stroke" />
        <polyline points={line} className="dz-chartLine" vectorEffect="non-scaling-stroke" />
        {/* Sıfır uzunlukta yuvarlak uçlu çizgi: grafik esnese de nokta yuvarlak kalır */}
        {points.map((p, i) => (
          <line
            key={i}
            x1={p.x}
            x2={p.x}
            y1={p.y}
            y2={p.y}
            className={p === active ? 'dz-chartDot is-active' : 'dz-chartDot'}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
      <div className="dz-chartAxis">
        <small>{date(points[0].day)}</small>
        <small>{date(last.day)}</small>
      </div>
    </figure>
  );
}
