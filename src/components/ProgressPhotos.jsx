import React, { useRef, useState } from 'react';
import { ArrowLeftRight, Camera, Trash2 } from 'lucide-react';
import { Card } from './ui.jsx';
import PhotoCompareModal from './PhotoCompareModal.jsx';
import { compressImage } from '../lib/api.js';
import { loadPhotos, savePhotos } from '../lib/photos.js';
import { useI18n } from '../lib/i18n.js';

/** Gelişim fotoğrafları kartı: ekle, sil, karşılaştır. */
export default function ProgressPhotos({ day, weight }) {
  const { speechLang } = useI18n();
  const [photos, setPhotos] = useState(() => loadPhotos());
  const [comparing, setComparing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const input = useRef(null);

  const longDate = (iso) =>
    new Date(`${iso}T12:00:00`).toLocaleDateString(speechLang, { day: 'numeric', month: 'long', year: 'numeric' });

  const store = (next) => {
    if (!savePhotos(next)) return false;
    setPhotos(next);
    return true;
  };

  const add = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setBusy(true);
    try {
      const dataUrl = await compressImage(file, 1080, 0.75);
      const photo = { id: `photo-${Date.now()}`, day, dataUrl, ...(weight ? { weight } : {}) };
      if (!store([photo, ...photos])) setError('Cihazda yer kalmadı. Eski bir fotoğrafı silip tekrar dene.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = (id) => {
    if (window.confirm('Bu fotoğraf silinsin mi? Geri alınamaz.')) store(photos.filter((p) => p.id !== id));
  };

  return (
    <Card title="Gelişim fotoğrafları" subtitle="Fotoğraflar yalnızca bu cihazda durur, hiçbir sunucuya gönderilmez.">
      {error && <p className="dz-msg dz-msg--error" role="alert">{error}</p>}
      <div className="dz-btnRow">
        <button type="button" className="fx-btn fx-btn--primary" disabled={busy} onClick={() => input.current?.click()}>
          <Camera size={18} aria-hidden="true" /> {busy ? 'Ekleniyor…' : 'Fotoğraf ekle'}
        </button>
        {photos.length >= 2 && (
          <button type="button" className="fx-btn fx-btn--ghost" onClick={() => setComparing(true)}>
            <ArrowLeftRight size={18} aria-hidden="true" /> Karşılaştır
          </button>
        )}
        <input ref={input} type="file" accept="image/*" aria-label="Gelişim fotoğrafı" hidden onChange={add} />
      </div>
      {photos.length > 0 ? (
        <ul className="dz-photos">
          {photos.map((p) => (
            <li key={p.id}>
              <img src={p.dataUrl} alt={`${longDate(p.day)} gelişim fotoğrafı`} loading="lazy" />
              <div>
                <small>
                  {longDate(p.day)}
                  {p.weight ? ` · ${p.weight} kg` : ''}
                </small>
                <button
                  type="button"
                  className="dz-iconBtn"
                  onClick={() => remove(p.id)}
                  aria-label={`${longDate(p.day)} fotoğrafını sil`}
                >
                  <Trash2 size={18} aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="dz-footnote">Aynı ışıkta ve aynı mesafeden çekersen değişimi daha net görürsün.</p>
      )}
      {comparing && <PhotoCompareModal photos={photos} onClose={() => setComparing(false)} />}
    </Card>
  );
}
