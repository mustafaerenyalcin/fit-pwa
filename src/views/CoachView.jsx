import React, { useEffect, useRef, useState } from 'react';
import { ChefHat, Mic, RotateCcw, Send, Square } from 'lucide-react';
import { Pills, RichText } from '../components/ui.jsx';
import AccountNotice from '../components/AccountNotice.jsx';
import AiQuotaNote from '../components/AiQuotaNote.jsx';
import { askCoach } from '../lib/aiCoach.js';
import { aiAvailable, buildContext } from '../lib/api.js';
import { decide, decisionContext } from '../lib/decisions.js';
import { useI18n } from '../lib/i18n.js';

export default function CoachView({
  profile,
  entries,
  target,
  totals
}) {
  const { t, speechLang } = useI18n();
  const [messages, setMessages] = useState([
    {
      sender: 'coach',
      text: t('coach.welcome', { name: profile.name ? ` ${profile.name}` : '' })
    }
  ]);
  const [inputQuestion, setInputQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [showPantry, setShowPantry] = useState(false);
  const recRef = useRef(null);
  const endRef = useRef(null);
  const canListen = typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  // Yeni mesaj gelince sohbetin sonuna in
  useEffect(() => {
    if (messages.length > 1) endRef.current?.scrollIntoView({ block: 'nearest' });
  }, [messages.length, busy]);

  // Recipe Wizard state
  const [selectedIngredients, setSelectedIngredients] = useState([]);
  const commonPantry = [
    'Tavuk Göğsü',
    'Yumurta',
    'Süzme Yoğurt',
    'Yulaf',
    'Pirinç / Bulgur',
    'Lor Peyniri',
    'Ton Balığı',
    'Kırmızı Mercimek',
    'Muz',
    'Fıstık Ezmesi'
  ];

  const quickQuestions = [
    t('coach.q1'),
    t('coach.q2'),
    t('coach.q3'),
    t('coach.q4')
  ];

  const toggleVoice = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    if (listening && recRef.current) {
      recRef.current.stop();
      setListening(false);
      return;
    }

    const rec = new SpeechRecognition();
    rec.lang = speechLang || 'tr-TR';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onstart = () => setListening(true);
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    rec.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setInputQuestion((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    recRef.current = rec;
    rec.start();
  };

  const toggleIngredient = (ing) => {
    if (selectedIngredients.includes(ing)) {
      setSelectedIngredients(selectedIngredients.filter((i) => i !== ing));
    } else {
      setSelectedIngredients([...selectedIngredients, ing]);
    }
  };

  const handleAsk = async (questionText) => {
    const q = questionText || inputQuestion;
    if (!q.trim() || busy) return;

    const userMsg = { sender: 'user', text: q.trim() };
    setMessages((prev) => [...prev, userMsg]);
    setInputQuestion('');
    setBusy(true);

    try {
      const context = [buildContext({ entries, target, totals, days: 14 }), decisionContext(decide({ entries, profile }))].filter(Boolean).join('\n');
      const answer = await askCoach(profile, context, q.trim());
      setMessages((prev) => [...prev, { sender: 'coach', text: answer }]);
    } catch (err) {
      setMessages((prev) => [...prev, { sender: 'error', text: err.message || 'Yanıt alınamadı. Tekrar dene.' }]);
    } finally {
      setBusy(false);
    }
  };

  const askRecipeWithIngredients = () => {
    if (!selectedIngredients.length) return;
    const q = `Evde şu malzemelerim var: ${selectedIngredients.join(', ')}. Kas kazanımı hedefime uygun, pratik ve lezzetli bir öğün tarifi ver. Yaklaşık kalori ve protein değerini de belirt.`;
    handleAsk(q);
    setSelectedIngredients([]);
  };

  // Hesap yokken soru kutusu yanıt veremez: önce ne yapılacağı gösterilir
  if (!aiAvailable()) return <AccountNotice />;

  return (
    <section className="dz-card dz-chat">
      <header className="dz-chatHead">
        <AiQuotaNote />
        {messages.length > 1 && (
          <button
            type="button"
            className="dz-linkBtn"
            onClick={() => setMessages([{ sender: 'coach', text: t('coach.resetMsg') }])}
          >
            <RotateCcw size={16} aria-hidden="true" /> {t('coach.reset')}
          </button>
        )}
      </header>

      <div className="dz-chatLog" role="log" aria-label="Koç sohbeti">
        {messages.map((m, idx) => (
          <div key={idx} className={`dz-bubble dz-bubble--${m.sender}`}>
            {m.sender === 'coach' ? <RichText text={m.text} /> : <p>{m.text}</p>}
          </div>
        ))}
        {busy && (
          <div className="dz-bubble dz-bubble--coach" role="status">
            <p>Yanıt hazırlanıyor…</p>
          </div>
        )}
        <span ref={endRef} />
      </div>

      {messages.length === 1 && (
        <div className="dz-pills" role="group" aria-label="Örnek sorular">
          {quickQuestions.map((q) => (
            <button key={q} type="button" className="dz-pill dz-pill--text" disabled={busy} onClick={() => handleAsk(q)}>
              {q}
            </button>
          ))}
        </div>
      )}

      <button type="button" className="dz-linkBtn" aria-expanded={showPantry} onClick={() => setShowPantry((v) => !v)}>
        <ChefHat size={16} aria-hidden="true" /> {t('coach.pantryTitle')}
      </button>
      {showPantry && (
        <div className="dz-panel">
          <p className="dz-sub">{t('coach.pantrySub')}</p>
          <Pills
            label={t('coach.pantryTitle')}
            value={selectedIngredients}
            onChange={toggleIngredient}
            options={commonPantry.map((ing) => [ing, ing])}
          />
          <button
            type="button"
            className="fx-btn fx-btn--primary fx-btn--block"
            disabled={busy || !selectedIngredients.length}
            onClick={askRecipeWithIngredients}
          >
            {t('coach.pantryBtn', { count: selectedIngredients.length })}
          </button>
        </div>
      )}

      <form
        className="dz-chatForm"
        onSubmit={(e) => {
          e.preventDefault();
          handleAsk();
        }}
      >
        <input
          className="dz-input"
          type="text"
          aria-label="Koça sorun"
          placeholder={listening ? t('meal.listening') : 'Bir şey sor'}
          value={inputQuestion}
          onChange={(e) => setInputQuestion(e.target.value)}
          disabled={busy}
          enterKeyHint="send"
        />
        {canListen && (
          <button
            type="button"
            className="dz-iconBtn"
            onClick={toggleVoice}
            aria-pressed={listening}
            aria-label={listening ? 'Dinlemeyi durdur' : 'Sesle sor'}
          >
            {listening ? <Square size={18} aria-hidden="true" /> : <Mic size={20} aria-hidden="true" />}
          </button>
        )}
        <button type="submit" className="fx-btn fx-btn--primary" disabled={busy || !inputQuestion.trim()} aria-label="Gönder">
          <Send size={18} aria-hidden="true" />
        </button>
      </form>
      <p className="dz-footnote">AI yanıtları yanlış olabilir ve tıbbi tavsiye değildir.</p>
    </section>
  );
}
