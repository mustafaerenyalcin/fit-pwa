import React, { useState } from 'react';
import { Plus, Play, Trash2, Check, ChevronUp } from 'lucide-react';
import { getSetting, setSetting } from '../lib/store.js';
import { scheduleSync } from '../lib/supabase.js';

export const EXERCISE_LIBRARY = {
  Omuz: [
    { name: 'Seated Dumbbell Shoulder Press', sets: '3 × 8-12', muscle: 'Ön & Yan Omuz', tip: 'Sehpada dik otur, karın sıkı, dambılları kulak hizasından yukarı it.' },
    { name: 'Lateral Raise', sets: '4 × 12-15', muscle: 'Yan Omuz', tip: 'Dirsekler hafif bükülü, omuz hizasına kadar kontrollü kaldır.' },
    { name: 'Rear Delt Fly', sets: '3 × 12-15', muscle: 'Arka Omuz', tip: 'Gövde öne eğik, kürek kemiklerini birbirine yaklaştır.' },
    { name: 'Arnold Press', sets: '3 × 10-12', muscle: 'Tüm Omuz', tip: 'Avuç içleri sana bakarken başla, yukarı iterken dışa çevir.' },
    { name: 'Pike Push-Ups', sets: '3 × 8-12', muscle: 'Omuz & Triceps', tip: 'Kalça yukarıda ters V pozisyonunda başı yere yaklaştır.' }
  ],
  Göğüs: [
    { name: 'Dumbbell Bench Press', sets: '3 × 8-12', muscle: 'Orta Göğüs', tip: 'Düz sehpada kürek kemiklerini sabitle, dirsekler 45° açıyla indir ve bas.' },
    { name: 'Incline Dumbbell Press', sets: '3 × 8-12', muscle: 'Üst Göğüs', tip: '30-45° eğimli sehpada dambılları üst göğüs hizasına indirip yukarı bas.' },
    { name: 'Decline Dumbbell Press', sets: '3 × 10-12', muscle: 'Alt Göğüs', tip: 'Baş aşağı eğimli sehpada göğsün alt liflerini sıkarak kontrollü bas.' },
    { name: 'Dumbbell Fly', sets: '3 × 12-15', muscle: 'Göğüs İç/Dış', tip: 'Dirsek açısını bozmadan göğsü esneterek aç ve ortada birleştir.' }
  ],
  Sırt: [
    { name: 'One-Arm Dumbbell Row', sets: '3 × 10-12', muscle: 'Kanat (Lat)', tip: 'Dambılı kalçana doğru çek, üst noktada sırtını sık.' },
    { name: 'Bent-Over Dumbbell Row', sets: '3 × 8-12', muscle: 'Orta Sırt', tip: 'Bel düz, gövde 45° eğik, dirsekleri geriye çek.' },
    { name: 'Pull-Up', sets: '3 × Maks', muscle: 'Üst Sırt & Kanat', tip: 'Avuç içleri karşıya bakacak şekilde geniş tut, göğsü bara çek.' },
    { name: 'Chin-Up', sets: '3 × Maks', muscle: 'Alt Kanat & Biceps', tip: 'Avuç içleri sana bakacak şekilde omuz genişliğinde tut, çeneyi barın üzerine çıkar.' }
  ],
  'Karın / Core': [
    { name: 'Plank', sets: '3 × 45-60 sn', muscle: 'Core', tip: 'Bel çökmeden karın ve kalçayı sıkarak sabit kal.' },
    { name: 'Weighted Crunch', sets: '3 × 15-20', muscle: 'Üst Karın', tip: 'Göğüste dambıl ile omuzları yerden kaldırıp karnı sık.' },
    { name: 'Lying Leg Raise', sets: '3 × 12-15', muscle: 'Alt Karın', tip: 'Sırtüstü bel boşluğunu yere bastırarak bacakları kontrollü kaldır.' },
    { name: 'Russian Twist', sets: '3 × 20', muscle: 'Oblik (Yan Karın)', tip: 'Gövdeyi sağa ve sola kontrollü döndür.' },
    { name: 'Dead Bug', sets: '3 × 12', muscle: 'Derin Core', tip: 'Belin yere temasını kesmeden çapraz kol ve bacağı yavaşça uzat.' }
  ],
  Kol: [
    { name: 'Dumbbell Bicep Curl', sets: '3 × 10-12', muscle: 'Biceps', tip: 'Dirsekleri gövdeye sabitle, sallanmadan kaldır.' },
    { name: 'Hammer Curl', sets: '3 × 10-12', muscle: 'Brachialis & Ön Kol', tip: 'Avuç içleri birbirine bakacak şekilde kontrollü kaldır.' },
    { name: 'Dumbbell Overhead Triceps Extension', sets: '3 × 10-15', muscle: 'Triceps Uzun Baş', tip: 'Dirsekleri açmadan dambılı baş arkasına indirip yukarı kilitle.' },
    { name: 'Dumbbell Skull Crusher', sets: '3 × 10-12', muscle: 'Triceps', tip: 'Düz sehpada dirsekleri sabit tutarak dambılları alın yanına indir ve it.' }
  ],
  Bacak: [
    { name: 'Goblet Squat', sets: '3 × 10-12', muscle: 'Ön Bacak & Kalça', tip: 'Dambılı göğüste tut, dik gövdeyle derin çömel.' },
    { name: 'Dumbbell Romanian Deadlift', sets: '3 × 10-12', muscle: 'Arka Bacak & Kalça', tip: 'Dizler hafif bükülü, kalçayı geriye iterek dambılları indir.' },
    { name: 'Bulgarian Split Squat', sets: '3 × 8-10', muscle: 'Bacak & Kalça', tip: 'Arka ayak yüksekte, ön bacakla dengeli çömel.' },
    { name: 'Standing Calf Raise', sets: '4 × 15-20', muscle: 'Baldır (Kalf)', tip: 'Ayakta parmak ucunda yükselip tepe noktada 1 saniye sık.' }
  ]
};

export default function CustomWorkoutBuilder({ onStartWorkout }) {
  const [templates, setTemplates] = useState(() => {
    try {
      return getSetting('customWorkouts') || [];
    } catch {
      return [];
    }
  });
  const [building, setBuilding] = useState(false);
  const [title, setTitle] = useState('');
  const [activeCat, setActiveCat] = useState('Omuz');
  const [selectedMoves, setSelectedMoves] = useState([]);

  const toggleMove = (move) => {
    if (selectedMoves.some((m) => m.name === move.name)) {
      setSelectedMoves(selectedMoves.filter((m) => m.name !== move.name));
    } else {
      setSelectedMoves([...selectedMoves, { ...move, defaultSets: 3, restSeconds: 75 }]);
    }
  };

  const saveTemplate = () => {
    if (!title.trim() || !selectedMoves.length) return;
    const newTpl = {
      id: 'cw-' + Date.now(),
      name: title.trim(),
      focus: `${selectedMoves.length} hareket · Özel rutin`,
      moves: selectedMoves
    };
    const next = [newTpl, ...templates];
    setTemplates(next);
    setSetting('customWorkouts', next);
    scheduleSync();
    setTitle('');
    setSelectedMoves([]);
    setBuilding(false);
  };

  const removeTemplate = (id) => {
    const next = templates.filter((t) => t.id !== id);
    setTemplates(next);
    setSetting('customWorkouts', next);
    scheduleSync();
  };

  return (
    <section className="dz-card dz-builder">
      <div className="dz-planHeader">
        <div>
          <h3>Kendi antrenmanını kur</h3>
          <p>Hareket kütüphanesinden kendi rutinini seç ve kaydet.</p>
        </div>
        <button
          type="button"
          className="fx-btn fx-btn--ghost"
          aria-expanded={building}
          onClick={() => setBuilding((v) => !v)}
        >
          {building ? <ChevronUp size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
          {building ? 'Kapat' : 'Yeni rutin'}
        </button>
      </div>

      {building && (
        <div className="dz-builderBox">
          <label className="dz-field">
            <span>Antrenman adı</span>
            <input
              className="dz-input"
              type="text"
              placeholder="Örn: 20 dk omuz ve karın"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <div className="dz-pills" role="group" aria-label="Kas grubu">
            {Object.keys(EXERCISE_LIBRARY).map((cat) => (
              <button
                key={cat}
                type="button"
                className={`dz-pill ${activeCat === cat ? 'is-active' : ''}`}
                aria-pressed={activeCat === cat}
                onClick={() => setActiveCat(cat)}
              >
                {cat}
              </button>
            ))}
          </div>
          <ul className="dz-libList">
            {EXERCISE_LIBRARY[activeCat].map((mv) => {
              const picked = selectedMoves.some((m) => m.name === mv.name);
              return (
                <li key={mv.name}>
                  <button type="button" className="dz-libItem" aria-pressed={picked} onClick={() => toggleMove(mv)}>
                    <span>
                      <b>{mv.name}</b>
                      <small>
                        {mv.muscle} · {mv.sets}
                      </small>
                    </span>
                    {picked ? <Check size={18} aria-hidden="true" /> : <Plus size={18} aria-hidden="true" />}
                  </button>
                </li>
              );
            })}
          </ul>
          {selectedMoves.length > 0 && (
            <div className="dz-builderFooter">
              <small>
                Seçilen ({selectedMoves.length}): {selectedMoves.map((m) => m.name).join(', ')}
              </small>
              <button
                type="button"
                className="fx-btn fx-btn--primary fx-btn--block"
                onClick={saveTemplate}
                disabled={!title.trim()}
              >
                Rutini kaydet · {selectedMoves.length} hareket
              </button>
            </div>
          )}
        </div>
      )}

      {templates.length > 0 ? (
        <ul className="dz-history">
          {templates.map((tpl) => (
            <li key={tpl.id}>
              <span>
                <b>{tpl.name}</b>
                <small>{tpl.moves.map((m) => m.name).join(' · ')}</small>
              </span>
              <span className="dz-rowActions">
                <button type="button" className="fx-btn fx-btn--primary" onClick={() => onStartWorkout(tpl)}>
                  <Play size={14} fill="currentColor" aria-hidden="true" /> Başla
                </button>
                <button type="button" className="dz-iconBtn" onClick={() => removeTemplate(tpl.id)} aria-label="Rutini sil">
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        !building && <p className="dz-footnote">Henüz kendi rutinin yok. "Yeni rutin" ile oluşturabilirsin.</p>
      )}
    </section>
  );
}
