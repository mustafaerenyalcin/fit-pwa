import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, SkipForward } from 'lucide-react';
import { Bar, Card, Facts, NumberField, Pills } from './ui.jsx';
import { sounds } from '../lib/audio.js';
import { useWakeLock } from '../lib/useWakeLock.js';
import {
  advanceInterval,
  pauseInterval,
  phaseLength,
  resumeInterval,
  secondsLeft,
  skipInterval,
  startInterval
} from '../lib/intervalTimer.js';

const PRESETS = [
  ['tabata', 'Tabata', { work: 20, rest: 10, rounds: 8 }],
  ['hiit', '30/30', { work: 30, rest: 30, rounds: 10 }],
  ['emom', '50/10', { work: 50, rest: 10, rounds: 10 }],
  ['boxing', 'Boks', { work: 180, rest: 60, rounds: 3 }]
];
const LABELS = { prep: 'Hazırlan', work: 'Çalış', rest: 'Dinlen', finished: 'Bitti' };
const pad = (n) => String(n).padStart(2, '0');
const clock = (s) => `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;

export default function TabataIntervalTimer() {
  const [form, setForm] = useState({ work: '20', rest: '10', rounds: '8' });
  const [run, setRun] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [sound, setSound] = useState(true);
  const lastSpoken = useRef('');

  const config = {
    work: Math.min(3600, Math.max(5, Number(form.work) || 0)),
    rest: Math.min(3600, Math.max(0, Number(form.rest) || 0)),
    rounds: Math.min(99, Math.max(1, Number(form.rounds) || 0))
  };
  const totalSeconds = config.rounds * config.work + (config.rounds - 1) * config.rest;
  const ticking = Boolean(run) && run.phase !== 'finished' && run.pausedLeft === null;
  useWakeLock(ticking);

  useEffect(() => {
    if (!ticking) return undefined;
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      setRun((r) => (r ? advanceInterval(r, t) : r));
    }, 200);
    return () => clearInterval(id);
  }, [ticking]);

  const left = run ? secondsLeft(run, now) : config.work;

  // Faz değişiminde ve son üç saniyede ses ver
  useEffect(() => {
    if (!run || !sound) return;
    const key = `${run.phase}-${run.round}-${left <= 3 ? left : 'x'}`;
    if (key === lastSpoken.current) return;
    const previous = lastSpoken.current;
    lastSpoken.current = key;
    if (run.phase === 'finished') sounds.success();
    else if (!previous.startsWith(`${run.phase}-${run.round}-`)) sounds.bellDing();
    else if (left > 0 && left <= 3) sounds.pop();
  }, [run, left, sound]);

  const begin = () => {
    const t = Date.now();
    lastSpoken.current = '';
    setNow(t);
    setRun(startInterval(config, t));
  };
  const act = (fn) => {
    const t = Date.now();
    setNow(t);
    setRun((r) => fn(r, t));
  };

  return (
    <div className="dz-stack">
      <Card>
        {run ? (
          <div className={`dz-interval dz-interval--${run.phase}`}>
            <p className="dz-intervalPhase" role="status">
              {run.pausedLeft === null ? LABELS[run.phase] : 'Duraklatıldı'}
            </p>
            <p className="dz-intervalClock dz-num" role="timer">{clock(left)}</p>
            <p className="dz-sub">
              Tur {run.round} / {run.config.rounds}
            </p>
            {run.phase !== 'finished' && (
              <Bar value={phaseLength(run) - left} max={phaseLength(run)} label={LABELS[run.phase]} up={run.phase === 'rest'} />
            )}
            <div className="dz-btnRow">
              <button type="button" className="fx-btn fx-btn--ghost" onClick={() => setRun(null)}>
                <RotateCcw size={18} aria-hidden="true" /> {run.phase === 'finished' ? 'Ayarlara dön' : 'Sıfırla'}
              </button>
              {run.phase !== 'finished' && run.pausedLeft === null && (
                <button type="button" className="fx-btn fx-btn--ghost" onClick={() => act(skipInterval)}>
                  <SkipForward size={18} aria-hidden="true" /> Geç
                </button>
              )}
              {run.phase === 'finished' ? (
                <button type="button" className="fx-btn fx-btn--primary" onClick={begin}>Tekrar başlat</button>
              ) : run.pausedLeft === null ? (
                <button type="button" className="fx-btn fx-btn--primary" onClick={() => act(pauseInterval)}>
                  <Pause size={18} aria-hidden="true" /> Duraklat
                </button>
              ) : (
                <button type="button" className="fx-btn fx-btn--primary" onClick={() => act(resumeInterval)}>
                  <Play size={18} aria-hidden="true" /> Devam
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            <Pills
              label="Hazır ayarlar"
              value={
                PRESETS.find(([, , c]) => c.work === config.work && c.rest === config.rest && c.rounds === config.rounds)?.[0]
              }
              onChange={(id) => {
                const c = PRESETS.find(([pid]) => pid === id)[2];
                setForm({ work: String(c.work), rest: String(c.rest), rounds: String(c.rounds) });
              }}
              options={PRESETS.map(([id, label]) => [id, label])}
            />
            <div className="dz-formGrid dz-formGrid--3">
              <NumberField label="Çalış (sn)" value={form.work} onChange={(v) => setForm((f) => ({ ...f, work: v }))} min="5" max="3600" step="1" />
              <NumberField label="Dinlen (sn)" value={form.rest} onChange={(v) => setForm((f) => ({ ...f, rest: v }))} min="0" max="3600" step="1" />
              <NumberField label="Tur" value={form.rounds} onChange={(v) => setForm((f) => ({ ...f, rounds: v }))} min="1" max="99" step="1" />
            </div>
            <button type="button" className="fx-btn fx-btn--primary fx-btn--block" onClick={begin}>
              <Play size={18} aria-hidden="true" /> Başlat · {clock(totalSeconds)}
            </button>
          </>
        )}
        <button type="button" role="switch" aria-checked={sound} className="dz-row" onClick={() => setSound((v) => !v)}>
          <span className="dz-rowText">
            <b>Ses</b>
            <small>Faz değişiminde ve son üç saniyede</small>
          </span>
          <span className="dz-switch" aria-hidden="true" />
        </button>
      </Card>

      <Facts
        title="Ne sıklıkla yapmalı?"
        items={[
          ['Haftada', 'Çoğu kişi için haftada 1–3 yüksek yoğunluklu seans yeterli. Aralarına en az bir gün koy.'],
          ['Başlamadan', '5 dakika hafif tempoyla ısın. Kalp rahatsızlığın varsa önce doktoruna danış.']
        ]}
      />
    </div>
  );
}
