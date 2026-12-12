import React, { useMemo } from 'react';
import { Dumbbell } from 'lucide-react';
import { Card } from './ui.jsx';
import EmptyState from './EmptyState.jsx';
import { calculateOneRepMax } from '../lib/calculations.js';

/** Geçmiş kayıtlardan hareket başına tahmini 1RM ve sıradaki kilo/tekrar hedefi. */
export default function StrengthOverloadCard({ entries }) {
  const liftStats = useMemo(() => {
    const workouts = entries?.workout || [];
    const map = new Map();

    // Kronolojik sırayla (eskiden yeniye) gezerek her hareketin geçmişini çıkar
    const sorted = [...workouts].sort((a, b) => String(a.day).localeCompare(String(b.day)));

    for (const w of sorted) {
      const setsObj = w.payload?.sets;
      if (!setsObj || typeof setsObj !== 'object') continue;

      for (const [exName, data] of Object.entries(setsObj)) {
        const kg = Number(data?.kg) || 0;
        const reps = Number(data?.reps) || 0;
        if (kg <= 0 || reps <= 0) continue;

        const est1RM = calculateOneRepMax(kg, reps);
        const prev = map.get(exName);

        // Progressive Overload hedefi:
        // 10+ tekrar çıktıysa +2.5kg artış öner, 8'in altındaysa aynı ağırlıkta +1-2 tekrar öner
        const nextTarget =
          reps >= 10
            ? `${kg + 2.5} kg × 8–10`
            : `${kg} kg × ${reps + 1}–${reps + 2}`;

        map.set(exName, {
          name: exName,
          lastKg: kg,
          lastReps: reps,
          lastDay: w.day,
          best1RM: prev ? Math.max(prev.best1RM, est1RM) : est1RM,
          current1RM: est1RM,
          sessions: (prev?.sessions || 0) + 1,
          nextTarget
        });
      }
    }

    return Array.from(map.values())
      .sort((a, b) => b.best1RM - a.best1RM)
      .slice(0, 6);
  }, [entries?.workout]);

  return (
    <Card title="Bir sonraki ağırlığın" subtitle="Son antrenmanındaki kilo ve tekrarlara göre öneri.">
      {liftStats.length > 0 ? (
        <ul className="dz-rows">
          {liftStats.map((item) => (
            <li key={item.name} className="dz-row">
              <span className="dz-rowText">
                <b>{item.name}</b>
                <small>
                  Son {item.lastKg} kg × {item.lastReps} · tahmini 1RM {item.best1RM} kg
                </small>
              </span>
              <span className="dz-chip dz-chip--up">{item.nextTarget}</span>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={Dumbbell}
          title="Henüz ağırlık kaydın yok"
          description="Antrenmanda setlerini kilo ve tekrarla tamamla, her hareket için sıradaki hedefin burada çıksın."
        />
      )}
    </Card>
  );
}
