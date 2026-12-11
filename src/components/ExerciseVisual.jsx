import React, { useEffect, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { resolveExerciseMedia } from '../lib/exerciseMedia.js';

const PING_PONG_SEQUENCE = [1, 2, 3, 2];

export default function ExerciseVisual({ name = '', size = 'compact', muscle = '', tip = '' }) {
  const media = resolveExerciseMedia(name);
  const [seqIndex, setSeqIndex] = useState(0);
  const [manualFrame, setManualFrame] = useState(null);
  const [isPlaying, setIsPlaying] = useState(true);

  useEffect(() => {
    setSeqIndex(0);
    setManualFrame(null);
    setIsPlaying(true);
  }, [name]);

  useEffect(() => {
    if (!isPlaying) return undefined;
    const id = window.setInterval(() => {
      setSeqIndex((prev) => (prev + 1) % PING_PONG_SEQUENCE.length);
    }, size === 'stage' ? 850 : 1000);
    return () => window.clearInterval(id);
  }, [isPlaying, size]);

  const activeFrame = isPlaying ? PING_PONG_SEQUENCE[seqIndex] : (manualFrame ?? 1);
  const isCompact = size === 'compact';

  const selectFrame = (targetFrame) => {
    setIsPlaying(false);
    setManualFrame(targetFrame);
  };

  const togglePlay = () => {
    setIsPlaying((prev) => {
      if (prev) {
        setManualFrame(activeFrame);
        return false;
      }
      setManualFrame(null);
      return true;
    });
  };

  const primaryMuscleLabel = muscle || media.primaryMuscleTr || 'Tüm Vücut';

  const phases = [
    [1, 'Başlangıç', media.step1, media.frame1],
    [2, 'Orta faz', media.step2, media.frame2],
    [3, 'Zirve', media.step3, media.frame3]
  ];
  return (
    <div className={`dz-exVisual ${isCompact ? 'is-compact' : ''}`}>
      <div className="dz-exVisualMeta">
        <span className="dz-chip">{isPlaying ? 'Oynatılıyor' : `Faz ${activeFrame}/3`}</span>
        {media.equipmentTr && <span className="dz-chip">{media.equipmentTr}</span>}
        <span className="dz-chip">{primaryMuscleLabel}</span>
      </div>
      <div className="dz-exStage">
        {phases.map(([n, label, , src]) => (
          <img
            key={n}
            src={src}
            alt={`${media.label || name} – ${label}`}
            className={activeFrame === n ? 'is-visible' : ''}
            loading="eager"
            decoding="async"
          />
        ))}
        <div className="dz-exStageCtrl">
          <div className="dz-exFrames" role="group" aria-label="Hareket fazı">
            {phases.map(([n, label]) => (
              <button
                key={n}
                type="button"
                aria-pressed={activeFrame === n}
                aria-label={`${n}. faz: ${label}`}
                onClick={() => selectFrame(n)}
              >
                {n}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="dz-exPlay"
            onClick={togglePlay}
            aria-label={isPlaying ? 'Animasyonu duraklat' : 'Animasyonu oynat'}
          >
            {isPlaying ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
          </button>
        </div>
      </div>
      <p className="dz-exVisualName">
        <b>{media.label || name}</b>
        {media.secondaryMusclesTr ? ` · Destek: ${media.secondaryMusclesTr}` : ''}
      </p>
      {!isCompact && (
        <ol className="dz-exPhases">
          {phases.map(([n, label, text]) => (
            <li key={n}>
              <button type="button" aria-pressed={activeFrame === n} onClick={() => selectFrame(n)}>
                <b>
                  {n}. {label}
                </b>
                <span>{text}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
      {tip && <p className="dz-exVisualTip">{tip}</p>}
    </div>
  );
}
