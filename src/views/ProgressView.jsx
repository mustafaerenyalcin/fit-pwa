import React, { useState, useMemo } from 'react';
import { ChartNoAxesCombined, Dumbbell, Trash2 } from 'lucide-react';
import { Card, Field, PageHead, Pills, Tiles } from '../components/ui.jsx';
import MiniChart from '../components/MiniChart.jsx';
import EmptyState from '../components/EmptyState.jsx';
import ProgressPhotos from '../components/ProgressPhotos.jsx';
import { getExerciseHistory } from '../lib/exerciseStats.js';
import { calculateBMI, calculateWaistToHeightRatio } from '../lib/calculations.js';
import { useI18n } from '../lib/i18n.js';

const COMMON_LIFTS = [
  'Dumbbell Floor Press',
  'Dumbbell Shoulder Press',
  'Lateral Raise',
  'Single-arm DB Row',
  'Goblet Squat',
  'DB Romanian Deadlift'
];

export default function ProgressView({
  day,
  profile,
  entries,
  onAddWeight,
  onRemoveWeight
}) {
  const { t, speechLang } = useI18n();
  const [timeFilter, setTimeFilter] = useState('all'); // '7d' | '30d' | '90d' | 'all'
  // Önce kullanıcının gerçekten kaydettiği hareketler, sonra yaygın olanlar
  const exerciseNames = useMemo(() => {
    const logged = (entries.workout || []).flatMap((w) => Object.keys(w.payload?.sets || {}));
    return [...new Set([...logged, ...COMMON_LIFTS])];
  }, [entries.workout]);
  const [selectedExChart, setSelectedExChart] = useState(exerciseNames[0]);

  const [form, setForm] = useState({});

  // Filter weight entries based on time filter
  const filteredEntries = useMemo(() => {
    const sorted = [...entries.weight].reverse(); // Oldest to newest for charts
    if (timeFilter === 'all') return sorted;

    const daysCount = timeFilter === '7d' ? 7 : timeFilter === '30d' ? 30 : 90;
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - daysCount);
    const cutoffStr = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, '0')}-${String(cutoff.getDate()).padStart(2, '0')}`;

    return sorted.filter((e) => e.day >= cutoffStr);
  }, [entries.weight, timeFilter]);

  const latestWeight = entries.weight[0]?.payload?.weight || profile.weight || 77;
  const initialWeight = Number(profile.weight) || 77;
  const latestWaist = entries.weight[0]?.payload?.waist;

  const bmiData = calculateBMI(latestWeight, profile.height || 180);
  const waistRatioData = latestWaist
    ? calculateWaistToHeightRatio(latestWaist, profile.height || 180)
    : null;

  // Strength Progression history for selected exercise
  const exerciseHistory = useMemo(() => {
    return getExerciseHistory(entries.workout, selectedExChart);
  }, [entries.workout, selectedExChart]);

  const handleSubmitMeasurement = (e) => {
    e.preventDefault();
    if (!form.weight) return;
    const num = (k) => (form[k] ? Number(form[k]) : null);
    onAddWeight(Object.fromEntries(['weight', 'waist', 'chest', 'arms', 'shoulders', 'legs'].map((k) => [k, num(k)])));
    setForm({});
  };

  const delta = Math.round((latestWeight - initialWeight) * 10) / 10;
  const series = (key) => filteredEntries.map((e) => ({ day: e.day, value: e.payload?.[key] }));
  const longDate = (iso) =>
    new Date(`${iso}T12:00:00`).toLocaleDateString(speechLang, { day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <div className="dz-stack">
      <PageHead title={t('prog.title')}>{t('prog.sub')}</PageHead>

      <Tiles
        items={[
          [t('prog.lastWeight'), `${latestWeight} kg`, `${delta > 0 ? '+' : ''}${delta} kg`],
          [t('prog.startWeight'), `${initialWeight} kg`],
          [t('prog.bmi'), `${bmiData.bmi}`, bmiData.label],
          [t('prog.waistRatio'), waistRatioData ? `${waistRatioData.ratio}` : '–', waistRatioData ? waistRatioData.status : 'bel ölçüsü gir']
        ]}
      />

      <Card title={t('prog.addTitle')} subtitle={t('prog.addSub')}>
        <form className="dz-formGrid" onSubmit={handleSubmitMeasurement}>
          {[
            ['weight', t('prog.weightKg'), 30, 300, '77'],
            ['waist', 'Bel (cm)', 40, 200, '82'],
            ['shoulders', 'Omuz (cm)', 50, 200, '118'],
            ['chest', 'Göğüs (cm)', 50, 200, '102'],
            ['arms', 'Kol (cm)', 20, 70, '36'],
            ['legs', 'Bacak (cm)', 30, 100, '56']
          ].map(([key, label, min, max, placeholder]) => (
            <Field key={key} label={label}>
              <input
                className="dz-input"
                type="number"
                inputMode="decimal"
                min={min}
                max={max}
                step="0.1"
                placeholder={placeholder}
                value={form[key] || ''}
                required={key === 'weight'}
                onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
              />
            </Field>
          ))}
          <button type="submit" className="fx-btn fx-btn--primary dz-field--wide" disabled={!form.weight}>
            Ölçümü kaydet
          </button>
        </form>
      </Card>

      <Card title="Grafikler">
        <Pills
          label="Zaman aralığı"
          value={timeFilter}
          onChange={setTimeFilter}
          options={[['7d', '7 gün'], ['30d', '30 gün'], ['90d', '90 gün'], ['all', 'Tümü']]}
        />
        <div className="dz-cols">
          <MiniChart title="Kilo" unit="kg" rows={series('weight')} />
          <MiniChart title="Bel" unit="cm" rows={series('waist')} />
          <MiniChart title="Omuz" unit="cm" rows={series('shoulders')} />
          <MiniChart title="Kol" unit="cm" rows={series('arms')} />
        </div>
      </Card>

      <Card title="Güç gelişimi" subtitle="Seçtiğin harekette kaldırdığın en yüksek ağırlık.">
        <Field label="Hareket">
          <select className="dz-input" value={selectedExChart} onChange={(e) => setSelectedExChart(e.target.value)}>
            {exerciseNames.map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </Field>
        {exerciseHistory.length >= 2 ? (
          <MiniChart title={selectedExChart} unit="kg" rows={exerciseHistory} />
        ) : (
          <EmptyState icon={Dumbbell} title="Henüz yeterli kayıt yok" description="Bu hareketi ağırlığıyla iki antrenmanda kaydedince grafik çıkar." />
        )}
      </Card>

      <ProgressPhotos day={day} weight={latestWeight} />

      <Card title="Ölçüm geçmişi">
        {entries.weight.length ? (
          <ul className="dz-rows">
            {entries.weight.map((e) => (
              <li className="dz-row" key={e.id}>
                <span className="dz-rowText">
                  <b>{e.payload?.weight} kg</b>
                  <small>
                    {[
                      longDate(e.day),
                      ...[['waist', 'bel'], ['shoulders', 'omuz'], ['chest', 'göğüs'], ['arms', 'kol'], ['legs', 'bacak']]
                        .filter(([k]) => e.payload?.[k])
                        .map(([k, label]) => `${label} ${e.payload[k]} cm`)
                    ].join(' · ')}
                  </small>
                </span>
                <button type="button" className="dz-iconBtn" onClick={() => onRemoveWeight(e.id)} aria-label={`${longDate(e.day)} ölçümünü sil`}>
                  <Trash2 size={18} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon={ChartNoAxesCombined} title="Henüz ölçüm yok" description="Yukarıdan kilonu girerek başla." />
        )}
      </Card>

    </div>
  );
}
