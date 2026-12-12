import React, { useEffect, useMemo, useState } from 'react';
import { Modal } from './ui.jsx';
import { useI18n } from '../lib/i18n.js';

const TABS = ['today', 'training', 'nutrition', 'coach', 'tools', 'settings'];
const TOOLS = [
  ['fasting', 't_fasting_title'],
  ['buddy', 't_buddy_title'],
  ['1rm', 't_1rm_title'],
  ['tabata', 't_tabata_title'],
  ['hydration', 't_hydration_title'],
  ['adonis', 't_adonis_title'],
  ['metabolic', 't_metabolic_title'],
  ['recovery', 't_recovery_title'],
  ['body', 't_body_title'],
  ['form_check', 't_form_title'],
  ['genetic', 't_genetic_title']
];

/** Klavyeyle hızlı geçiş (Ctrl+K) */
export default function CommandSpotlight(props) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'k') return;
      e.preventDefault();
      setOpen((v) => !v);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return open ? <Palette {...props} onClose={() => setOpen(false)} /> : null;
}

function Palette({ onNavigate, onQuickWater, onStartWorkout, onOpenBarcode, onClose }) {
  const { t, lang } = useI18n();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);

  const items = useMemo(
    () => [
      [t('cmd.actWater'), () => onQuickWater?.(250)],
      [t('cmd.actWorkout'), () => onStartWorkout?.()],
      [t('cmd.actBarcode'), () => onOpenBarcode?.()],
      ...TABS.map((id) => [t(`nav.${id}`), () => onNavigate(id)]),
      [t('sub.report'), () => onNavigate('coach', 'report')],
      [t('sub.body'), () => onNavigate('coach', 'body')],
      [t('sub.habits'), () => onNavigate('coach', 'habits')],
      ...TOOLS.map(([id, key]) => [t(`tools.${key}`), () => onNavigate('tools', id)])
    ],
    [t]
  );
  const needle = query.trim().toLocaleLowerCase(lang);
  const found = items.filter(([label]) => label.toLocaleLowerCase(lang).includes(needle));

  const run = (item) => {
    if (!item) return;
    onClose();
    item[1]();
  };
  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((i) => (found.length ? (i + step + found.length) % found.length : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      run(found[active]);
    }
  };

  return (
    <Modal title="Ara" subtitle={t('cmd.hint')} onClose={onClose}>
      <input
        className="dz-input"
        autoFocus
        role="combobox"
        aria-expanded="true"
        aria-controls="dz-cmd-list"
        aria-activedescendant={found.length ? `dz-cmd-${active}` : undefined}
        aria-label={t('cmd.placeholder')}
        placeholder={t('cmd.placeholder')}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
        }}
        onKeyDown={onKeyDown}
      />
      <ul id="dz-cmd-list" role="listbox" aria-label="Sonuçlar" className="dz-cmdList">
        {found.map((item, i) => (
          <li
            key={item[0]}
            id={`dz-cmd-${i}`}
            role="option"
            aria-selected={i === active}
            ref={(el) => i === active && el?.scrollIntoView({ block: 'nearest' })}
            onPointerMove={() => setActive(i)}
            onClick={() => run(item)}
          >
            {item[0]}
          </li>
        ))}
      </ul>
      {!found.length && <p className="dz-sub">{t('cmd.noResults')}</p>}
    </Modal>
  );
}
