import React, { useRef, useState } from 'react';
import { Camera, Check, Trash2 } from 'lucide-react';
import { PRESET_AVATARS } from '../lib/avatarPresets.js';
import { Card } from './ui.jsx';
import UserAvatar from './UserAvatar.jsx';

const SIZE = 256;

/** Seçilen görseli kare kırpıp küçük bir JPEG'e çevirir. */
async function toAvatar(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = SIZE;
    canvas.height = SIZE;
    canvas
      .getContext('2d')
      .drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, SIZE, SIZE);
    return canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function AvatarPicker({ avatarUrl, userName = 'Sporcu', onSelectAvatar }) {
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      onSelectAvatar(await toAvatar(file));
    } catch {
      setError('Bu dosya açılamadı. JPG veya PNG bir fotoğraf seç.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="Profil resmi">
      <div className="dz-avatarRow">
        <UserAvatar avatarUrl={avatarUrl} name={userName} size={72} />
        <div className="dz-btnRow">
          <button type="button" className="fx-btn fx-btn--ghost" onClick={() => inputRef.current?.click()} disabled={busy}>
            <Camera size={18} aria-hidden="true" /> {busy ? 'Yükleniyor…' : 'Fotoğraf seç'}
          </button>
          {avatarUrl && (
            <button type="button" className="dz-iconBtn" onClick={() => onSelectAvatar('')} aria-label="Profil resmini kaldır">
              <Trash2 size={18} aria-hidden="true" />
            </button>
          )}
        </div>
        <input ref={inputRef} type="file" accept="image/*" hidden onChange={onFile} />
      </div>
      {error && (
        <p className="dz-msg dz-msg--error" role="alert">
          {error}
        </p>
      )}
      <div className="dz-swatches" role="group" aria-label="Avatar rengi">
        {PRESET_AVATARS.map((p) => {
          const on = avatarUrl === `preset:${p.id}`;
          return (
            <button
              key={p.id}
              type="button"
              className="dz-swatch"
              style={{ background: p.bg }}
              aria-pressed={on}
              aria-label={p.name}
              onClick={() => onSelectAvatar(`preset:${p.id}`)}
            >
              {on && <Check size={20} aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </Card>
  );
}
