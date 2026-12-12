import React, { useState } from 'react';
import { Image as ImageIcon, Share2 } from 'lucide-react';
import { Modal } from './ui.jsx';
import { shareOrDownloadBlob, shareText } from '../lib/share.js';
import { wagerCard } from '../lib/shareCard.js';

export default function WagerContractModal({ profile, buddy, stake, onClose }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const me = profile?.name || 'Ben';
  const text = `${me} ve ${buddy.name} iddiaya girdi: ${stake.title}. ${stake.rule}`;

  const shareImage = async () => {
    setBusy(true);
    setMsg('');
    try {
      await shareOrDownloadBlob(await wagerCard({ me, friend: buddy.name, stake }), 'fit-iddia.png', { title: 'FIT iddiası', text });
    } catch (err) {
      setMsg(err?.message || 'Görsel hazırlanamadı.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={`${buddy.name} ile iddia`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="fx-btn fx-btn--ghost" onClick={shareImage} disabled={busy}>
            <ImageIcon size={18} aria-hidden="true" /> {busy ? 'Hazırlanıyor…' : 'Görsel paylaş'}
          </button>
          <button
            type="button"
            className="fx-btn fx-btn--primary"
            onClick={async () => {
              if ((await shareText({ title: 'FIT iddiası', text })) === 'copied') setMsg('Metin kopyalandı.');
            }}
          >
            <Share2 size={18} aria-hidden="true" /> Metin gönder
          </button>
        </>
      }
    >
      <h4 className="dz-h4">{stake.title}</h4>
      <p className="dz-sub">{stake.rule}</p>
      <p className="dz-footnote">Takibi siz yaparsınız; uygulama arkadaşının kayıtlarını doğrulamaz.</p>
      {msg && <p className="dz-msg" role="status">{msg}</p>}
    </Modal>
  );
}
