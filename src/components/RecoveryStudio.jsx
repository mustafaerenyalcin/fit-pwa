import React, { useEffect, useState } from 'react';
import { Pause, Play, RotateCcw, SkipForward } from 'lucide-react';
import { Bar, Card, Pills } from './ui.jsx';
import { sounds } from '../lib/audio.js';
import { useWakeLock } from '../lib/useWakeLock.js';

const MOBILITY_STEPS = [
  ['Omuz daireleri', 30, 'Kollarını yana aç, omzunu yavaş ve geniş dairelerle önce öne, sonra arkaya çevir.'],
  ['Kürek kemiği şınavı', 35, 'Şınav pozisyonunda dirseklerini bükmeden kürek kemiklerini yaklaştır ve uzaklaştır.'],
  ['Üst sırt dönüşü', 40, 'Emekleme pozisyonunda bir elini ensene koy, dirseğini tavana doğru aç. Yarısında taraf değiştir.'],
  ['Havluyla omuz geçişi', 35, 'Havluyu geniş tut, kollarını bükmeden başının üstünden arkaya götür ve geri getir.'],
  ['Derin çömelme', 40, 'Aşağıda kal, dirseklerinle dizlerini hafifçe dışa it, göğsünü dik tut.']
];
const BREATH = [
  ['Burnundan nefes al', 4],
  ['Nefesini tut', 7],
  ['Ağzından yavaşça ver', 8]
];

/** Isınma ve nefes akışı: adımlar sırayla, saniye saniye ilerler. */
export default function RecoveryStudio() {
  const [mode, setMode] = useState('mobility');
  const [running, setRunning] = useState(false);
  const [pos, setPos] = useState({ step: 0, spent: 0 });
  const isBreath = mode === 'breath';
  const steps = isBreath ? BREATH : MOBILITY_STEPS;
  const [title, seconds, tip] = steps[pos.step];
  const finished = pos.spent >= seconds;
  useWakeLock(running);

  useEffect(() => {
    if (!running) return undefined;
    const id = setTimeout(() => {
      if (pos.spent + 1 < seconds) setPos({ step: pos.step, spent: pos.spent + 1 });
      else if (isBreath) setPos({ step: (pos.step + 1) % steps.length, spent: 0 });
      else if (pos.step + 1 < steps.length) {
        sounds.chime();
        setPos({ step: pos.step + 1, spent: 0 });
      } else {
        sounds.success();
        setPos({ step: pos.step, spent: seconds });
        setRunning(false);
      }
    }, 1000);
    return () => clearTimeout(id);
  }, [running, pos, seconds, isBreath, steps]);

  const reset = (nextMode = mode) => {
    setRunning(false);
    setMode(nextMode);
    setPos({ step: 0, spent: 0 });
  };

  return (
    <Card title="Isınma ve nefes" subtitle={isBreath ? 'Sakinleşmek için 4-7-8 nefesi. Dört tur yeterli.' : 'Antrenmandan önce 3 dakikalık eklem ısınması.'}>
      <Pills label="Çalışma" value={mode} onChange={reset} options={[['mobility', 'Isınma'], ['breath', 'Nefes']]} />
      <div className="dz-interval">
        <p className="dz-intervalPhase" role="status">{finished ? 'Isınma tamam' : title}</p>
        <p className="dz-intervalClock dz-num" role="timer">{Math.max(0, seconds - pos.spent)}</p>
        {tip && !finished && <p className="dz-sub">{tip}</p>}
        <Bar value={pos.spent} max={seconds} label={title} up />
        {!isBreath && (
          <p className="dz-footnote">
            Adım {pos.step + 1} / {steps.length}
          </p>
        )}
        <div className="dz-btnRow">
          <button type="button" className="fx-btn fx-btn--ghost" onClick={() => reset()}>
            <RotateCcw size={18} aria-hidden="true" /> Baştan
          </button>
          {!isBreath && pos.step + 1 < steps.length && (
            <button type="button" className="fx-btn fx-btn--ghost" onClick={() => setPos({ step: pos.step + 1, spent: 0 })}>
              <SkipForward size={18} aria-hidden="true" /> Geç
            </button>
          )}
          {!finished && (
            <button type="button" className="fx-btn fx-btn--primary" onClick={() => setRunning((r) => !r)}>
              {running ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
              {running ? 'Duraklat' : 'Başlat'}
            </button>
          )}
        </div>
      </div>
      {isBreath && <p className="dz-footnote">Başın dönerse dur ve normal nefes al.</p>}
    </Card>
  );
}
