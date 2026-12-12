import React, { useEffect, useState } from 'react';
import { Play, Square } from 'lucide-react';
import { Card, Facts, Pills, Ring } from './ui.jsx';
import { scopedKey } from '../lib/store.js';
import { useI18n } from '../lib/i18n.js';

const STORAGE_KEY = 'fit-fasting-state-v1';
const PROTOCOLS = [14, 16, 18, 20];

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(scopedKey(STORAGE_KEY)));
    if (saved && typeof saved === 'object') {
      return { active: Boolean(saved.active && saved.startTime), targetHours: saved.targetHours || 16, startTime: saved.startTime || null };
    }
  } catch {}
  return { active: false, targetHours: 16, startTime: null };
}

export default function FastingTimer() {
  const { speechLang } = useI18n();
  const [state, setState] = useState(loadState);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    try {
      localStorage.setItem(scopedKey(STORAGE_KEY), JSON.stringify(state));
    } catch {}
  }, [state]);

  useEffect(() => {
    if (!state.active) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [state.active]);

  const elapsed = state.active ? Math.max(0, Math.floor((now - state.startTime) / 1000)) : 0;
  const goal = state.targetHours * 3600;
  const done = state.active && elapsed >= goal;
  const pad = (n) => String(n).padStart(2, '0');
  const clock = `${pad(Math.floor(elapsed / 3600))}:${pad(Math.floor((elapsed % 3600) / 60))}:${pad(elapsed % 60)}`;
  const time = (ms) => new Date(ms).toLocaleString(speechLang, { weekday: 'short', hour: '2-digit', minute: '2-digit' });

  const start = (hoursAgo) => {
    const at = Date.now();
    setNow(at);
    setState((s) => ({ ...s, active: true, startTime: at - hoursAgo * 3600000 }));
  };
  const stop = () => {
    if (done || window.confirm('Süre dolmadı. Orucu bitirmek istiyor musun?')) {
      setState((s) => ({ ...s, active: false, startTime: null }));
    }
  };

  return (
    <div className="dz-stack">
      <Card title="Oruç süresi">
        <Pills
          label="Oruç süresi"
          value={state.targetHours}
          onChange={(h) => setState((s) => ({ ...s, targetHours: h }))}
          options={PROTOCOLS.map((h) => [h, `${h}:${24 - h}`])}
        />
        <div className="dz-timer">
          <Ring value={elapsed} max={goal} size={208} stroke={12} color={done ? 'var(--dz-up)' : 'var(--dz-accent)'}>
            <b className="dz-num">{state.active ? clock : `${state.targetHours} sa`}</b>
            <small>{done ? 'Hedef tamam' : state.active ? `%${Math.round((elapsed / goal) * 100)}` : `${24 - state.targetHours} saat yemek aralığı`}</small>
          </Ring>
          {state.active && (
            <p className="dz-sub">
              Başlangıç {time(state.startTime)} · Bitiş {time(state.startTime + goal * 1000)}
            </p>
          )}
        </div>
        <div className="dz-btnRow">
          {state.active ? (
            <>
              <button
                type="button"
                className="fx-btn fx-btn--ghost"
                onClick={() => setState((s) => ({ ...s, startTime: s.startTime - 3600000 }))}
              >
                1 saat önce başladım
              </button>
              <button type="button" className="fx-btn fx-btn--primary" onClick={stop}>
                <Square size={16} aria-hidden="true" /> Orucu bitir
              </button>
            </>
          ) : (
            <>
              <button type="button" className="fx-btn fx-btn--ghost" onClick={() => start(2)}>
                2 saat önce yedim
              </button>
              <button type="button" className="fx-btn fx-btn--primary" onClick={() => start(0)}>
                <Play size={16} aria-hidden="true" /> Başlat
              </button>
            </>
          )}
        </div>
      </Card>

      <p className="dz-msg dz-msg--warn">
        Hamileysen, emziriyorsan, diyabet ilacı kullanıyorsan, 18 yaşından küçüksen veya yeme bozukluğu geçmişin varsa doktoruna danışmadan uzun oruç tutma.
      </p>

      <Facts
        title="Aralıklı oruç ne işe yarar?"
        items={[
          ['Kilo', 'Çoğu kişide işe yaramasının nedeni toplam kalorinin azalması. Aynı kaloriyle diğer diyetlere belirgin bir üstünlüğü gösterilmemiştir.'],
          ['Kas', 'Yemek aralığında yeterli protein almak ve antrenmana devam etmek kas kaybını azaltır.'],
          ['Oruçtayken', 'Su, sade çay ve sade kahve içilebilir. Baş dönmesi veya halsizlik olursa orucu bitir.']
        ]}
      />
    </div>
  );
}
