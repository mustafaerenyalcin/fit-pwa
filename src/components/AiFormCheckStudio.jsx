import React, { useRef, useState } from 'react';
import { Camera, Loader2 } from 'lucide-react';
import { Card, Field } from './ui.jsx';
import AiQuotaNote from './AiQuotaNote.jsx';
import { callAI } from '../lib/api.js';
import { useI18n } from '../lib/i18n.js';

/** Hareket başına, fotoğraf olmadan da kullanılan kontrol listesi */
const EXERCISES = {
  squat: {
    name: 'Back squat',
    checks: [
      ['Dizler', 'Ayak parmaklarıyla aynı yöne baksın, içe çökmesin.'],
      ['Derinlik', 'Kalça en az diz hizasına insin, bel yuvarlanmadan inebildiğin kadar.'],
      ['Sırt', 'İnmeden nefes al ve karnını sık; sırtın düz kalsın.'],
      ['Bar yolu', 'Bar ayağının ortasının üstünde dikey insin ve çıksın.']
    ]
  },
  deadlift: {
    name: 'Deadlift',
    checks: [
      ['Sırt', 'Çekmeden önce sırtını sık ve düz tut.'],
      ['Bar mesafesi', 'Bar bacağına yakın kalsın.'],
      ['Başlangıç', 'Bardaki boşluğu al, sonra yeri ayağınla it.'],
      ['Bitiş', 'Dik dur, belini geriye bükme.']
    ]
  },
  bench: {
    name: 'Bench press',
    checks: [
      ['Kürek kemikleri', 'Geri ve aşağı çek, set boyunca sehpada sabit kalsın.'],
      ['Dirsekler', 'Gövdeyle 45–75 derece; tam yana açma.'],
      ['Temas noktası', 'Barı göğsünün alt-orta hattına kontrollü indir, sektirme.'],
      ['Ayaklar', 'Yere tam bassın.']
    ]
  },
  ohp: {
    name: 'Overhead press',
    checks: [
      ['Gövde', 'Karnını ve kalçanı sık, belini geriye bükme.'],
      ['Önkol', 'Başlangıçta yere dik olsun.'],
      ['Bitiş', 'Bar kulaklarının üstünde, dirsekler kilitli bitsin.']
    ]
  },
  row: {
    name: 'Bent-over row',
    checks: [
      ['Gövde', 'Öne 30–45 derece eğil ve tekrarlarda sallanma.'],
      ['Çekiş', 'Dirseğini kalçana doğru çek, barı karnına getir.'],
      ['Sırt', 'Bel düz kalsın; kalamıyorsa ağırlığı azalt.']
    ]
  },
  bulgarian: {
    name: 'Bulgarian split squat',
    checks: [
      ['Ön diz', 'Ayak ucunu geçebilir ama içe çökmesin.'],
      ['Yük', 'Ağırlığın çoğu ön ayakta olsun, arka ayak yalnızca denge için.'],
      ['Adım mesafesi', 'Dizin sıkışıyorsa öne, kalçan zorlanıyorsa geriye al.']
    ]
  }
};

/**
 * Seçilen resim veya videodan max 768px boyutunda net JPEG data URL karesi çıkarır.
 */
async function extractCompressedFrame(file) {
  const MAX_DIM = 768;

  if (file.type.startsWith('video/')) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.preload = 'metadata';

      video.onloadedmetadata = () => {
        const target = Math.min(1.0, Math.max(0.1, (video.duration || 2) * 0.25));
        video.currentTime = target;
      };
      video.onseeked = () => {
        try {
          const w = video.videoWidth || 640;
          const h = video.videoHeight || 480;
          const scale = Math.min(1, MAX_DIM / Math.max(w, h));
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(w * scale);
          canvas.height = Math.round(h * scale);
          canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
          URL.revokeObjectURL(url);
          resolve(canvas.toDataURL('image/jpeg', 0.85));
        } catch (err) {
          URL.revokeObjectURL(url);
          reject(err);
        }
      };
      video.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Video karesi okunamadı.'));
      };
      video.src = url;
    });
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, MAX_DIM / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => reject(new Error('Görsel okunamadı.'));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error('Dosya okunamadı.'));
    reader.readAsDataURL(file);
  });
}

export default function AiFormCheckStudio() {
  const { t } = useI18n();
  const [exercise, setExercise] = useState('squat');
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(null);
  const inputRef = useRef(null);
  const selected = EXERCISES[exercise];

  const analyze = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setError('');
    setReport(null);
    try {
      const image = await extractCompressedFrame(file);
      setPreview(image);
      const res = await callAI('form_check', { exerciseName: selected.name, image });
      if (!res?.data) throw new Error('Yanıt okunamadı. Tekrar dene.');
      setReport(res.data);
    } catch (err) {
      setError(err?.message || t('formCheck.offlineWarn'));
    } finally {
      setBusy(false);
    }
  };

  const valid = report && report.valid !== false;

  return (
    <div className="dz-stack">
      <Card title={t('formCheck.title')} subtitle="Hareketin en zor anından, yandan çekilmiş bir fotoğraf seç. Videodan tek bir kare alınır." action={<AiQuotaNote />}>
        <Field label="Hareket">
          <select
            className="dz-input"
            value={exercise}
            onChange={(e) => {
              setExercise(e.target.value);
              setReport(null);
              setError('');
            }}
          >
            {Object.entries(EXERCISES).map(([key, item]) => (
              <option key={key} value={key}>{item.name}</option>
            ))}
          </select>
        </Field>
        {preview && <img src={preview} alt="İncelenen kare" className="dz-formPhoto" />}
        {error && <p className="dz-msg dz-msg--error" role="alert">{error}</p>}
        <button
          type="button"
          className="fx-btn fx-btn--primary fx-btn--block"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
        >
          {busy ? <Loader2 size={18} className="dz-spin" aria-hidden="true" /> : <Camera size={18} aria-hidden="true" />}
          {busy ? 'İnceleniyor…' : preview ? 'Başka görsel seç' : 'Fotoğraf veya video seç'}
        </button>
        <input ref={inputRef} type="file" accept="image/*,video/*" aria-label="Hareket görseli" hidden onChange={analyze} />
      </Card>

      {report && (
        <Card
          title={valid ? 'AI değerlendirmesi' : 'Bu kare değerlendirilemedi'}
          subtitle={report.note}
          action={valid && report.score != null && <span className="dz-chip">{report.score} / 10</span>}
        >
          {valid && report.joints?.length > 0 && (
            <ul className="dz-rows">
              {report.joints.map((j) => (
                <li key={j.name} className="dz-row">
                  <span className="dz-rowText">
                    <b>{j.name}</b>
                    <small>{j.detail}</small>
                  </span>
                  <span className="dz-chip">{j.status}</span>
                </li>
              ))}
            </ul>
          )}
          {valid && report.tips?.length > 0 && (
            <ul className="dz-bullets">
              {report.tips.map((tip) => <li key={tip}>{tip}</li>)}
            </ul>
          )}
          <p className="dz-footnote">Tek kareden yapılan tahmindir. Ağrın varsa bir uzmana görün.</p>
        </Card>
      )}

      <Card title={`${selected.name}: kendin kontrol et`}>
        <ul className="dz-rows">
          {selected.checks.map(([label, detail]) => (
            <li key={label} className="dz-row">
              <span className="dz-rowText">
                <b>{label}</b>
                <small>{detail}</small>
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
