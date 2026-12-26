import React, { useMemo, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { Card, Ring, Tiles } from './ui.jsx';
import { DecisionList } from './DecisionCard.jsx';
import AiQuotaNote from './AiQuotaNote.jsx';
import { useI18n } from '../lib/i18n.js';
import { aiAvailable, callAI, buildContext } from '../lib/api.js';
import { decide, decisionContext } from '../lib/decisions.js';
import { getWorkoutForDay } from '../lib/workoutPlans.js';
import AccountNotice from './AccountNotice.jsx';

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function lastDays(n) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    out.push(iso(d));
  }
  return out;
}

/**
 * Haftalık rapor: son 7 günün yerel istatistikleri + AI teşhisi ("neden ilerlemiyorum?").
 * AI raporu 'report' kaydı olarak saklanır.
 */
export default function WeeklyReport({ profile, entries, target, onSaveReport, onDecision, onStartWorkout }) {
  const { speechLang } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const days = useMemo(() => lastDays(7), []);
  const since = days[0];

  const stats = useMemo(() => {
    const workouts = (entries.workout || []).filter((w) => w.day >= since);
    const workoutDays = new Set(workouts.map((w) => w.day)).size;

    const mealByDay = {};
    for (const m of (entries.meal || []).filter((x) => x.day >= since)) {
      mealByDay[m.day] = (mealByDay[m.day] || 0) + Number(m.payload?.protein || 0);
    }
    const loggedDays = Object.keys(mealByDay).length;
    const avgProtein = loggedDays ? Math.round(Object.values(mealByDay).reduce((a, b) => a + b, 0) / loggedDays) : 0;

    const sleeps = [
      ...(entries.habit || []).filter((h) => h.day >= since).map((h) => Number(h.payload?.sleep || 0)),
      ...(entries.checkin || []).filter((c) => c.day >= since).map((c) => Number(c.payload?.sleep || 0))
    ].filter(Boolean);
    const avgSleep = sleeps.length ? Math.round((sleeps.reduce((a, b) => a + b, 0) / sleeps.length) * 10) / 10 : null;

    const weights = (entries.weight || []).filter((w) => w.payload?.weight);
    const recent = weights.find((w) => w.day >= since);
    const before = weights.find((w) => w.day < since);
    const weightDelta = recent && before ? Math.round((recent.payload.weight - before.payload.weight) * 10) / 10 : null;

    const heat = days.map((d) => ({
      d,
      workout: workouts.some((w) => w.day === d),
      meal: !!mealByDay[d]
    }));

    return { workoutDays, loggedDays, avgProtein, avgSleep, weightDelta, heat };
  }, [entries, since, days]);

  const plan = getWorkoutForDay(profile.training || 'home', (new Date().getDay() + 6) % 7);
  const decision = decide({ entries, profile, plan });

  const latestReport = (entries.report || [])[0];
  const report = latestReport?.payload;
  const reportIsFresh = latestReport && latestReport.day >= since;

  const generate = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await callAI('weekly', {
        profile,
        context: buildContext({ entries, target, days: 7 }) + `\n${decisionContext(decision)}\nHaftalık hedef antrenman günü: ${profile.trainingFrequency || 4}`
      });
      const d = res.data || {};
      onSaveReport({
        score: Math.max(0, Math.min(100, Number(d.score) || 0)),
        headline: d.headline || '',
        wins: Array.isArray(d.wins) ? d.wins : [],
        issues: Array.isArray(d.issues) ? d.issues : [],
        diagnosis: d.diagnosis || '',
        actions: Array.isArray(d.actions) ? d.actions.slice(0, 3) : [],
        stats: { ...stats, heat: undefined }
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const goal = Number(profile.trainingFrequency) || 4;

  return (
    <div className="dz-stack">
      <DecisionList result={decision} onAct={(action) => (action.type === 'workout' ? onStartWorkout(plan) : onDecision(action))} />

      <Card title="Son 7 gün">
        <Tiles
          items={[
            ['Antrenman', `${stats.workoutDays}/${goal}`, 'gün', stats.workoutDays >= goal ? 'up' : ''],
            ['Protein', stats.avgProtein ? `${stats.avgProtein} g` : '–', `günlük ortalama, hedef ${target.protein} g`],
            ['Uyku', stats.avgSleep ? `${stats.avgSleep} sa` : '–', 'günlük ortalama'],
            [
              'Kilo',
              stats.weightDelta === null ? '–' : `${stats.weightDelta > 0 ? '+' : ''}${stats.weightDelta} kg`,
              'önceki tartıya göre'
            ]
          ]}
        />
        <table className="dz-weekTable">
          <caption className="dz-srOnly">Son 7 günün antrenman ve öğün kayıtları</caption>
          <thead>
            <tr>
              <td />
              {stats.heat.map((h) => (
                <th key={h.d} scope="col">
                  {new Date(h.d + 'T12:00:00').toLocaleDateString(speechLang, { weekday: 'short' })}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[
              ['Antrenman', 'workout'],
              ['Öğün', 'meal']
            ].map(([label, key]) => (
              <tr key={key}>
                <th scope="row">{label}</th>
                {stats.heat.map((h) => (
                  <td key={h.d} className={h[key] ? 'is-on' : ''}>
                    {h[key] ? <Check size={16} role="img" aria-label="var" /> : <span aria-label="yok">·</span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {report && (
        <Card>
          <div className="dz-reportHead">
            <Ring value={report.score} size={76} stroke={7} color="var(--dz-up)">
              <b>{report.score}</b>
            </Ring>
            <div className="dz-planHeader">
              <div>
                <p>
                  AI haftalık rapor ·{' '}
                  {new Date(latestReport.day + 'T12:00:00').toLocaleDateString(speechLang, { day: 'numeric', month: 'long' })}
                </p>
                <h3>{report.headline}</h3>
              </div>
            </div>
          </div>
          {report.diagnosis && <p className="dz-sub">{report.diagnosis}</p>}
          <div className="dz-cols">
            {[
              ['İyi gidenler', report.wins],
              ['Dikkat edilecekler', report.issues]
            ].map(([label, rows]) =>
              rows?.length ? (
                <div key={label}>
                  <h4 className="dz-h4">{label}</h4>
                  <ul className="dz-bullets">{rows.map((w, i) => <li key={i}>{w}</li>)}</ul>
                </div>
              ) : null
            )}
          </div>
          {report.actions?.length > 0 && (
            <div>
              <h4 className="dz-h4">Gelecek hafta yapılacaklar</h4>
              <ol className="dz-bullets">{report.actions.map((a, i) => <li key={i}>{a}</li>)}</ol>
            </div>
          )}
        </Card>
      )}

      {error && <p className="dz-msg dz-msg--error" role="alert">{error}</p>}

      {aiAvailable() ? (
        <>
          <button type="button" className="fx-btn fx-btn--primary fx-btn--block" onClick={generate} disabled={busy}>
            {busy && <Loader2 size={18} className="dz-spin" aria-hidden="true" />}
            {busy ? 'Haftan inceleniyor…' : reportIsFresh ? 'Raporu güncelle' : 'Haftalık AI raporu oluştur'}
          </button>
          <div className="dz-centerRow">
            <AiQuotaNote />
          </div>
          {stats.loggedDays < 3 && (
            <p className="dz-footnote">Daha isabetli bir rapor için haftada en az 3 gün öğün kaydı gir.</p>
          )}
        </>
      ) : (
        <AccountNotice />
      )}
    </div>
  );
}
