import React, { useRef, useState } from 'react';
import { Camera, Loader2, Trash2, Mic, Square } from 'lucide-react';
import { callAI, compressImage } from '../lib/api.js';
import { useI18n } from '../lib/i18n.js';
import { Card, Field, Pills } from './ui.jsx';
import AiQuotaNote from './AiQuotaNote.jsx';
import { getAiCache, setAiCache } from '../lib/aiQuota.js';

const CATEGORIES = ['Kahvaltı', 'Öğle', 'Akşam', 'Ara Öğün'];

const guessCategory = () => {
  const h = new Date().getHours();
  if (h < 11) return 'Kahvaltı';
  if (h < 16) return 'Öğle';
  if (h < 21) return 'Akşam';
  return 'Ara Öğün';
};

const toInt = (v) => Math.max(0, Math.round(Number(v) || 0));

/**
 * AI yemek kaydı: serbest metin, sesli dikte (tr-TR) ya da fotoğraf -> düzenlenebilir öğe listesi -> onayla ve kaydet.
 * AI sonucu kullanıcı onaylamadan kaydedilmez.
 */
export default function AiMealLogger({ profile, onAddMeal }) {
  const { t, speechLang } = useI18n();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null); // { items, category, note, photo }
  const fileRef = useRef(null);
  const recRef = useRef(null);

  const toggleVoiceInput = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setError('Tarayıcın sesli dikteyi desteklemiyor. Chrome, Edge veya Safari kullanabilirsin.');
      return;
    }

    if (listening && recRef.current) {
      recRef.current.stop();
      setListening(false);
      return;
    }

    setError('');
    const rec = new SpeechRecognition();
    rec.lang = speechLang || 'tr-TR';
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onstart = () => setListening(true);
    rec.onend = () => setListening(false);
    rec.onerror = () => {
      setListening(false);
      setError('Mikrofon erişimi alınamadı veya ses duyulamadı.');
    };
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setText((prev) => (prev ? `${prev}, ${transcript}` : transcript));
      }
    };

    recRef.current = rec;
    rec.start();
  };

  const analyzeText = async () => {
    const query = text.trim();
    if (!query) return;

    // Aynı metin daha önce hesaplandıysa hak harcama
    const cached = getAiCache(query);
    if (cached) {
      accept(cached);
      return;
    }

    setBusy(true);
    setError('');
    try {
      const res = await callAI('meal', { profile, question: query });
      setAiCache(query, res.data);
      accept(res.data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const analyzePhoto = async (file) => {
    if (!file) return;

    setBusy(true);
    setError('');
    try {
      const image = await compressImage(file);
      const res = await callAI('meal_photo', { profile, image, question: text.trim() || undefined });
      accept(res.data, image);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const accept = (data = {}, photo = null) => {
    const items = (data.items || []).map((it) => ({
      name: String(it.name || 'Yemek'),
      portion: String(it.portion || ''),
      calories: toInt(it.calories),
      protein: toInt(it.protein),
      carbs: toInt(it.carbs),
      fat: toInt(it.fat)
    }));
    if (!items.length) {
      setError(data.note || 'Yemek tanınamadı. Biraz daha detaylı yazmayı dene.');
      return;
    }
    setResult({
      items,
      category: CATEGORIES.includes(data.category) ? data.category : guessCategory(),
      note: data.note || '',
      photo
    });
  };

  const updateItem = (i, key, value) =>
    setResult((r) => ({
      ...r,
      items: r.items.map((it, idx) => (idx === i ? { ...it, [key]: key === 'name' || key === 'portion' ? value : toInt(value) } : it))
    }));

  const removeItem = (i) => setResult((r) => ({ ...r, items: r.items.filter((_, idx) => idx !== i) }));

  const save = () => {
    for (const it of result.items) {
      onAddMeal({
        category: result.category,
        name: it.portion ? `${it.name} (${it.portion})` : it.name,
        calories: it.calories,
        protein: it.protein,
        carbs: it.carbs,
        fat: it.fat,
        source: result.photo ? 'ai-photo' : 'ai-text'
      });
    }
    setResult(null);
    setText('');
  };

  const total = result?.items.reduce(
    (a, x) => ({ calories: a.calories + x.calories, protein: a.protein + x.protein, carbs: a.carbs + x.carbs, fat: a.fat + x.fat }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  );

  if (result) {
    return (
      <Card title="Doğru mu?" subtitle="AI tahminidir. Yanlış değeri düzeltip kaydet.">
        {result.photo && <img src={result.photo} alt="Çektiğin öğün" className="dz-mealPhoto" />}

        <ul className="dz-mealEdit">
          {result.items.map((it, i) => (
            <li key={i}>
              <div className="dz-mealEditTop">
                <Field label="Yemek">
                  <input className="dz-input" value={it.name} onChange={(e) => updateItem(i, 'name', e.target.value)} />
                </Field>
                <button type="button" className="dz-iconBtn" onClick={() => removeItem(i)} aria-label={`${it.name} satırını sil`}>
                  <Trash2 size={18} aria-hidden="true" />
                </button>
              </div>
              <Field label="Porsiyon">
                <input className="dz-input" value={it.portion} onChange={(e) => updateItem(i, 'portion', e.target.value)} />
              </Field>
              <div className="dz-macroInputs">
                {[
                  ['calories', 'kcal'],
                  ['protein', 'Protein'],
                  ['carbs', 'Karb'],
                  ['fat', 'Yağ']
                ].map(([k, l]) => (
                  <Field key={k} label={l}>
                    <input
                      className="dz-input"
                      type="number"
                      inputMode="numeric"
                      value={it[k]}
                      onChange={(e) => updateItem(i, k, e.target.value)}
                    />
                  </Field>
                ))}
              </div>
            </li>
          ))}
        </ul>

        <p className="dz-msg">
          <b>Toplam {total.calories} kcal</b> · {total.protein} g protein · {total.carbs} g karb · {total.fat} g yağ
        </p>
        {result.note && <p className="dz-footnote">{result.note}</p>}

        <Pills
          label="Öğün"
          value={result.category}
          onChange={(c) => setResult((r) => ({ ...r, category: c }))}
          options={CATEGORIES.map((c) => [c, c])}
        />

        <div className="dz-btnRow">
          <button type="button" className="fx-btn fx-btn--ghost" onClick={() => setResult(null)}>
            Vazgeç
          </button>
          <button type="button" className="fx-btn fx-btn--primary" onClick={save} disabled={!result.items.length}>
            {t('meal.saveBtn')}
          </button>
        </div>
      </Card>
    );
  }

  return (
    <Card title={t('meal.title')} subtitle={t('meal.subtitle')} action={<AiQuotaNote />}>
      <Field label="Ne yedin?">
        <textarea
          className="dz-input"
          rows={3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t('meal.placeholder')}
          disabled={busy}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              analyzeText();
            }
          }}
        />
      </Field>

      {listening && <p className="dz-msg" role="status">{t('meal.listening')}</p>}
      {error && <p className="dz-msg dz-msg--error" role="alert">{error}</p>}

      <button type="button" className="fx-btn fx-btn--primary fx-btn--block" onClick={analyzeText} disabled={busy || !text.trim()}>
        {busy && <Loader2 size={18} className="dz-spin" aria-hidden="true" />}
        {busy ? t('meal.analyzing') : t('meal.calcBtn')}
      </button>
      <div className="dz-btnRow">
        <button type="button" className="fx-btn fx-btn--ghost" onClick={toggleVoiceInput} disabled={busy} aria-pressed={listening}>
          {listening ? <Square size={16} aria-hidden="true" /> : <Mic size={18} aria-hidden="true" />}
          {listening ? t('meal.stopVoice') : t('meal.voiceBtn')}
        </button>
        <button type="button" className="fx-btn fx-btn--ghost" onClick={() => fileRef.current?.click()} disabled={busy}>
          <Camera size={18} aria-hidden="true" /> {t('meal.photoBtn')}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          capture="environment"
          aria-label="Yemek fotoğrafı"
          hidden
          onChange={(e) => analyzePhoto(e.target.files?.[0])}
        />
      </div>
    </Card>
  );
}
