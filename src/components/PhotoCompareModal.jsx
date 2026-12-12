import React, { useState } from 'react';
import { Field, Modal, Pills } from './ui.jsx';
import { useI18n } from '../lib/i18n.js';

/** İki gelişim fotoğrafını yan yana ya da kaydırıcıyla üst üste gösterir. Liste yeniden eskiye sıralıdır. */
export default function PhotoCompareModal({ photos = [], onClose }) {
  const { speechLang } = useI18n();
  const [beforeId, setBeforeId] = useState(photos[photos.length - 1]?.id);
  const [afterId, setAfterId] = useState(photos[0]?.id);
  const [mode, setMode] = useState('side');
  const [split, setSplit] = useState(50);
  const before = photos.find((p) => p.id === beforeId);
  const after = photos.find((p) => p.id === afterId);
  const label = (p) =>
    new Date(`${p.day}T12:00:00`).toLocaleDateString(speechLang, { day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <Modal title="Fotoğraf karşılaştır" onClose={onClose}>
      <div className="dz-formGrid">
        {[
          ['Önce', beforeId, setBeforeId],
          ['Sonra', afterId, setAfterId]
        ].map(([title, id, setId]) => (
          <Field key={title} label={title}>
            <select className="dz-input" value={id} onChange={(e) => setId(e.target.value)}>
              {photos.map((p) => (
                <option key={p.id} value={p.id}>{label(p)}</option>
              ))}
            </select>
          </Field>
        ))}
      </div>
      <Pills label="Görünüm" value={mode} onChange={setMode} options={[['side', 'Yan yana'], ['slider', 'Kaydırıcı']]} />
      {before && after && mode === 'side' && (
        <div className="dz-compare">
          <img src={before.dataUrl} alt={`Önce: ${label(before)}`} />
          <img src={after.dataUrl} alt={`Sonra: ${label(after)}`} />
        </div>
      )}
      {before && after && mode === 'slider' && (
        <>
          <div className="dz-compareStage" style={{ '--split': `${split}%` }}>
            <img src={after.dataUrl} alt={`Sonra: ${label(after)}`} />
            <img src={before.dataUrl} alt={`Önce: ${label(before)}`} />
          </div>
          <input
            type="range"
            className="dz-range"
            min="0"
            max="100"
            value={split}
            onChange={(e) => setSplit(Number(e.target.value))}
            aria-label="Önce ve sonra arasında kaydır"
          />
        </>
      )}
    </Modal>
  );
}
