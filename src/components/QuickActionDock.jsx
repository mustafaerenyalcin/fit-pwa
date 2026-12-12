import React, { useEffect, useRef, useState } from 'react';
import { Droplets, Dumbbell, Plus, Sparkles, Utensils, X } from 'lucide-react';
import { useI18n } from '../lib/i18n.js';

/** Ana Sayfa'daki hızlı ekleme düğmesi ve açılan listesi */
export default function QuickActionDock({ onQuickWaterAdd, onStartWorkout, onOpenCheckin, onOpenBarcode, todayPlan }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);
  const fabRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    boxRef.current?.querySelector('.dz-quickList button')?.focus();
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      fabRef.current?.focus();
    };
    const onOutside = (e) => !boxRef.current?.contains(e.target) && setOpen(false);
    window.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onOutside);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onOutside);
    };
  }, [open]);

  const items = [
    [Droplets, t('quick.waterTitle'), () => onQuickWaterAdd?.(250)],
    [Dumbbell, t('quick.workoutStart'), () => onStartWorkout?.(todayPlan)],
    [Utensils, t('quick.mealTitle'), onOpenBarcode],
    [Sparkles, t('quick.checkinTitle'), onOpenCheckin]
  ];

  return (
    <div className="dz-quick" ref={boxRef}>
      {open && (
        <div className="dz-quickList" role="group" aria-label={t('quick.label')}>
          {items.map(([Icon, label, run]) => (
            <button
              key={label}
              type="button"
              onClick={() => {
                setOpen(false);
                run?.();
              }}
            >
              <Icon size={18} aria-hidden="true" /> {label}
            </button>
          ))}
        </div>
      )}
      <button
        ref={fabRef}
        type="button"
        className="dz-fab"
        aria-expanded={open}
        aria-label={t('quick.label')}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? <X size={24} aria-hidden="true" /> : <Plus size={24} aria-hidden="true" />}
      </button>
    </div>
  );
}
