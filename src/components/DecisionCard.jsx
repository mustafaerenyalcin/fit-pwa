import React, { useState } from 'react';
import { Compass, ChevronRight, Check, AlertTriangle, ClipboardList } from 'lucide-react';
import { sounds } from '../lib/audio.js';

const ICON = { warn: AlertTriangle, good: Check, data: ClipboardList };

function DecisionBody({ decision, onAct, level = 'h3' }) {
  const Title = level;
  return (
    <>
      <Title className="dz-decisionTitle">{decision.title}</Title>
      <p className="dz-sub">{decision.why}</p>
      {decision.proof?.length > 0 && (
        <dl className="dz-proof">
          {decision.proof.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {decision.action && (
        <button
          type="button"
          className="fx-btn fx-btn--primary fx-btn--block"
          onClick={() => {
            sounds.tap();
            onAct(decision.action);
          }}
        >
          {decision.action.label}
        </button>
      )}
    </>
  );
}

/** Bugün ekranının ana kartı: tek karar, dayandığı sayılar ve tek düğme */
export function DecisionCard({ result, onAct, onSeeAll }) {
  const { main, all } = result;
  return (
    <section className={`dz-card dz-stack dz-decision dz-decision--${main.tone}`} aria-labelledby="dz-decision-label">
      <p className="dz-eyebrow dz-decisionLabel" id="dz-decision-label">
        <Compass size={16} aria-hidden="true" /> Günün kararı
      </p>
      <DecisionBody decision={main} onAct={onAct} />
      {(all.length > 1 || main.tone !== 'data') && (
        <button type="button" className="dz-linkBtn" onClick={onSeeAll}>
          {all.length > 1 ? `Neden ilerlemiyorum? ${all.length - 1} neden daha` : 'Nasıl hesaplandı?'}
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      )}
    </section>
  );
}

/** Rapor ekranı: bulunan her neden ve henüz eksik olan kayıtlar */
export function DecisionList({ result, onAct }) {
  const { all, missing } = result;
  const [open, setOpen] = useState(0);
  return (
    <section className="dz-card dz-stack">
      <header className="dz-planHeader dz-cardTop">
        <div>
          <h3>Neden ilerlemiyorum?</h3>
          <p>Antrenman, öğün, tartı ve uyku kayıtların birlikte okunur. Hesap telefonunda yapılır.</p>
        </div>
      </header>
      {all.length > 0 ? (
        <ul className="dz-rows">
          {all.map((d, i) => {
            const Icon = ICON[d.tone];
            return (
              <li key={d.id} className="dz-decisionItem">
                <button type="button" className="dz-row dz-decisionToggle" aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)}>
                  <Icon size={18} aria-hidden="true" className={`is-${d.tone}`} />
                  <span className="dz-rowText"><b>{d.title}</b></span>
                  <ChevronRight size={18} aria-hidden="true" className="dz-decisionChevron" />
                </button>
                {open === i && (
                  <div className="dz-stack dz-decisionDetail">
                    <DecisionBody decision={{ ...d, title: 'Neden?' }} onAct={onAct} level="h4" />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="dz-sub">{missing.length ? 'Karar vermek için henüz yeterli kaydın yok.' : 'Kayıtlarında ilerlemeni durduran bir şey görünmüyor.'}</p>
      )}
      {missing.length > 0 && (
        <div>
          <h4 className="dz-h4">Daha kesin sonuç için</h4>
          <ul className="dz-bullets">
            {missing.map((m) => <li key={m.id}>{m.label}: {m.have}/{m.need}</li>)}
          </ul>
        </div>
      )}
      <p className="dz-footnote">Genel spor ve beslenme kurallarına dayanır, tıbbi tavsiye değildir.</p>
    </section>
  );
}
