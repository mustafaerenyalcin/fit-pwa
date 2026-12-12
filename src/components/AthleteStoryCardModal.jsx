import React, { useEffect, useState } from 'react';
import { Share2 } from 'lucide-react';
import { Modal } from './ui.jsx';
import { shareOrDownloadBlob } from '../lib/share.js';
import { workoutCard } from '../lib/shareCard.js';
import { useI18n } from '../lib/i18n.js';

/** Biten antrenmanın hikâye boyutunda görseli */
export default function AthleteStoryCardModal({ workout, userName, streak, onClose }) {
  const { speechLang } = useI18n();
  const [card, setCard] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let url = '';
    let alive = true;
    workoutCard({ userName, streak, workout, dateText: new Date().toLocaleDateString(speechLang, { day: 'numeric', month: 'long' }) })
      .then((blob) => {
        if (!alive) return;
        url = URL.createObjectURL(blob);
        setCard({ blob, url });
      })
      .catch(() => alive && setError('Görsel hazırlanamadı. Tekrar dene.'));
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
    // Pencere açıldığı andaki antrenman paylaşılır
  }, []);

  return (
    <Modal
      title="Antrenmanı paylaş"
      onClose={onClose}
      footer={
        <button
          type="button"
          className="fx-btn fx-btn--primary fx-btn--block"
          disabled={!card}
          onClick={() =>
            shareOrDownloadBlob(card.blob, 'fit-antrenman.png', { title: workout.name }).catch(() =>
              setError('Paylaşılamadı. Tekrar dene.')
            )
          }
        >
          <Share2 size={18} aria-hidden="true" /> Paylaş veya indir
        </button>
      }
    >
      {error && (
        <p className="dz-msg dz-msg--error" role="alert">
          {error}
        </p>
      )}
      <div className="dz-storyPreview">{card && <img src={card.url} alt={`${workout.name} antrenman özeti`} />}</div>
    </Modal>
  );
}
