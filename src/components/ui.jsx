import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

/**
 * Fit UI kiti: tüm yeni ekranlarda kullanılan küçük, tutarlı yapı taşları.
 */

/** iOS tarzı bölümlü seçici */
export function Segmented({ value, onChange, options, className = '' }) {
  return (
    <div className={`fx-segmented ${className}`} role="group">
      {options.map(([id, label]) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          className={value === id ? 'active' : ''}
          onClick={() => onChange(id)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** Seçilebilir kart/çip */
export function Choice({ active, onClick, icon, title, desc, compact = false }) {
  return (
    <button
      type="button"
      className={`fx-choice ${active ? 'active' : ''} ${compact ? 'compact' : ''}`}
      onClick={onClick}
      aria-pressed={!!active}
    >
      {icon && <span className="fx-choiceIcon">{icon}</span>}
      <span className="fx-choiceText">
        <b>{title}</b>
        {desc && <small>{desc}</small>}
      </span>
    </button>
  );
}

/** Başlıklı kart */
export function Card({ title, subtitle, action, children, className = '', tone }) {
  return (
    <section className={`dz-card dz-stack ${tone === 'accent' ? 'dz-card--accent' : ''} ${className}`}>
      {(title || action) && (
        <header className="dz-planHeader dz-cardTop">
          <div>
            {title && <h3>{title}</h3>}
            {subtitle && <p>{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

/** Ekran başlığı */
export function PageHead({ title, children }) {
  return (
    <header className="dz-pageHead">
      <h2>{title}</h2>
      {children && <p>{children}</p>}
    </header>
  );
}

/** Seçenek hapları: [[değer, etiket], ...]. Birden çok seçim için value dizi olabilir. */
export function Pills({ label, value, onChange, options, scroll = false }) {
  const isOn = (v) => (Array.isArray(value) ? value.includes(v) : value === v);
  return (
    <div className={scroll ? 'dz-pills dz-pills--scroll' : 'dz-pills'} role="group" aria-label={label}>
      {options.map(([id, text]) => (
        <button
          key={id}
          type="button"
          className={`dz-pill ${isOn(id) ? 'is-active' : ''}`}
          aria-pressed={isOn(id)}
          onClick={() => onChange(id)}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

/** Etiketli form alanı; children tek bir input/select/textarea olmalı */
export function Field({ label, hint, wide = false, children }) {
  return (
    <label className={`dz-field ${wide ? 'dz-field--wide' : ''}`}>
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

/** Sayı alanı. Değer metin olarak tutulur ki kullanıcı alanı silebilsin; hesapta Number() kullan. */
export function NumberField({ label, hint, wide, value, onChange, ...rest }) {
  return (
    <Field label={label} hint={hint} wide={wide}>
      <input
        className="dz-input"
        type="number"
        inputMode="decimal"
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
        {...rest}
      />
    </Field>
  );
}

/** Açılır bilgi kutusu: uzun açıklamalar varsayılan olarak kapalı durur */
export function Facts({ title, items }) {
  return (
    <details className="dz-facts">
      <summary>{title}</summary>
      <dl>
        {items.map(([q, a]) => (
          <div key={q}>
            <dt>{q}</dt>
            <dd>{a}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

/** Hesap sonucu kutucukları: [[etiket, değer, altYazı], ...] */
export function Tiles({ items }) {
  return (
    <dl className="dz-tiles">
      {items.map(([label, value, sub, tone]) => (
        <div key={label} className={tone ? `dz-tile dz-tile--${tone}` : 'dz-tile'}>
          <dt>{label}</dt>
          <dd className="dz-num">{value}</dd>
          {sub && <dd className="dz-tileSub">{sub}</dd>}
        </div>
      ))}
    </dl>
  );
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

/**
 * Pencere davranışı: odağı içeride tutar, Esc ile kapatır, kapanınca odağı geri verir.
 * Dönen ref ve onKeyDown, role="dialog" olan kutuya bağlanır.
 */
export function useDialog(onClose, open = true) {
  const boxRef = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    const before = document.activeElement;
    // autoFocus verilmiş bir alan varsa odağı ondan alma
    if (!boxRef.current?.contains(before)) boxRef.current?.focus();
    return () => before?.focus?.();
  }, [open]);

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      closeRef.current();
      return;
    }
    if (e.key !== 'Tab') return;
    e.stopPropagation();
    const nodes = [...boxRef.current.querySelectorAll(FOCUSABLE)].filter((n) => n.offsetParent !== null);
    if (!nodes.length) return;
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    const current = document.activeElement;
    if (e.shiftKey && (current === first || current === boxRef.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && current === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return { ref: boxRef, onKeyDown, tabIndex: -1 };
}

/**
 * Pencere: mobilde alttan açılır, masaüstünde ortada durur; dışarı tıklayınca da kapanır.
 * (.fx-modalBackdrop / .fx-modalClose sınıfları Android geri tuşu tarafından da kullanılır.)
 */
export function Modal({ title, subtitle, onClose, children, footer }) {
  const titleId = useId();
  const dialog = useDialog(onClose);

  return (
    <div className="fx-modalBackdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        {...dialog}
        className="fx-modal dz-modal"
        role="dialog"
        aria-modal="true"
        lang="tr"
        aria-labelledby={titleId}
      >
        <header className="dz-modalHead">
          <div>
            <h3 id={titleId}>{title}</h3>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button type="button" className="dz-iconBtn dz-modalClose fx-modalClose" onClick={onClose} aria-label="Kapat">
            <X size={20} aria-hidden="true" />
          </button>
        </header>
        <div className="dz-modalBody dz-stack">{children}</div>
        {footer && <footer className="dz-modalFoot dz-btnRow">{footer}</footer>}
      </div>
    </div>
  );
}

/** İlerleme çubuğu; ekran okuyucuya yüzdeyi söyler */
export function Bar({ value = 0, max = 100, label, up = false, thin = false }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, Math.round((value / max) * 100))) : 0;
  return (
    <span
      className={`dz-bar ${up ? 'dz-bar--up' : ''} ${thin ? 'dz-bar--thin' : ''}`}
      role="progressbar"
      aria-label={label}
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <span style={{ width: `${pct}%` }} />
    </span>
  );
}

/** Dairesel ilerleme göstergesi */
export function Ring({ value = 0, max = 100, size = 64, stroke = 7, color = 'var(--fx-accent)', children }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(1, max ? value / max : 0));
  return (
    <div className="fx-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--fx-track)" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - pct * c}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dashoffset .6s ease' }}
        />
      </svg>
      <div className="fx-ringLabel">{children}</div>
    </div>
  );
}

/** Yükleniyor iskeleti */
export function Skeleton({ lines = 3 }) {
  return (
    <div className="fx-skeleton" aria-busy="true" aria-label="Yükleniyor">
      {Array.from({ length: lines }).map((_, i) => (
        <span key={i} style={{ width: `${90 - i * 15}%` }} />
      ))}
    </div>
  );
}

/** Basit metin biçimlendirme: **kalın**, # başlık, - madde */
export function RichText({ text = '' }) {
  const lines = String(text).split('\n');
  return (
    <div className="fx-rich">
      {lines.map((line, i) => {
        const t = line.trim();
        if (!t) return <div key={i} className="fx-richGap" />;
        const html = t
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
        if (/^#{1,4}\s/.test(t)) {
          return <h4 key={i} dangerouslySetInnerHTML={{ __html: html.replace(/^#{1,4}\s/, '') }} />;
        }
        if (/^[-*•]\s/.test(t)) {
          return <p key={i} className="fx-richLi" dangerouslySetInnerHTML={{ __html: html.replace(/^[-*•]\s/, '') }} />;
        }
        return <p key={i} dangerouslySetInnerHTML={{ __html: html }} />;
      })}
    </div>
  );
}
