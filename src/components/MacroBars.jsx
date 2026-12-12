import React from 'react';
import { Bar } from './ui.jsx';

/** Makro satırları: alınan / hedef ve çubuk. items: [[etiket, alınan, hedef, birim], ...] */
export default function MacroBars({ items }) {
  return (
    <ul className="dz-macros">
      {items.map(([label, value, goal, unit]) => (
        <li key={label}>
          <span className="dz-macroTop">
            <b>{label}</b>
            <span className="dz-num">
              {Math.round(value || 0)}
              {goal ? ` / ${Math.round(goal)}` : ''} {unit}
            </span>
          </span>
          {goal ? <Bar value={value} max={goal} label={label} up={value >= goal} /> : null}
        </li>
      ))}
    </ul>
  );
}
