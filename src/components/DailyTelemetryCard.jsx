import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Scan,
  ChevronRight,
  Check,
  Flame,
  Sunrise,
  Sun,
  Apple,
  Moon,
  UtensilsCrossed,
  GlassWater
} from 'lucide-react';
import { Ring } from './ui.jsx';
import { sounds } from '../lib/audio.js';
import { celebration } from '../lib/celebration.js';
import { useI18n } from '../lib/i18n.js';
import { subscribe } from '../lib/store.js';
import {
  getNutritionProgram,
  buildLocalNutritionPlan,
  saveNutritionProgram,
  computeDayNutritionTracking
} from '../lib/nutritionPlan.js';

const MEAL_ICONS = {
  Kahvaltı: Sunrise,
  Öğle: Sun,
  'Ara Öğün': Apple,
  Akşam: Moon
};

export default function DailyTelemetryCard({
  day,
  entries = {},
  profile = {},
  target = {},
  totals = { calories: 0, protein: 0, carbs: 0, fat: 0 },
  targetCalories = 2200,
  targetProtein = 140,
  water = 0,
  targetWater = 2500,
  onQuickWaterAdd,
  onQuickMealAdd,
  onOpenBarcode,
  onNavigate
}) {
  const { t } = useI18n();
  const [nutritionProgram, setNutritionProgram] = useState(getNutritionProgram);

  useEffect(() => {
    const unsub = subscribe(() => setNutritionProgram(getNutritionProgram()));
    return unsub;
  }, []);

  const planTrack = useMemo(() => {
    if (!nutritionProgram || !Array.isArray(nutritionProgram.meals) || !nutritionProgram.meals.length) {
      return null;
    }
    return computeDayNutritionTracking(nutritionProgram, entries.meal || [], day, {
      calories: targetCalories,
      protein: targetProtein,
      ...target
    });
  }, [nutritionProgram, entries.meal, day, targetCalories, targetProtein, target]);

  const remCalories = Math.max(0, targetCalories - (totals.calories || 0));
  const targetCarbs = Number(target.carbs) || Math.max(120, Math.round((targetCalories * 0.45) / 4));
  const targetFat = Number(target.fat) || Math.max(50, Math.round((targetCalories * 0.25) / 9));

  const calPct = Math.min(100, Math.round(((totals.calories || 0) / targetCalories) * 100) || 0);
  const proPct = Math.min(100, Math.round(((totals.protein || 0) / targetProtein) * 100) || 0);
  const carbPct = Math.min(100, Math.round(((totals.carbs || 0) / targetCarbs) * 100) || 0);
  const fatPct = Math.min(100, Math.round(((totals.fat || 0) / targetFat) * 100) || 0);
  const waterPct = Math.min(100, Math.round((water / targetWater) * 100) || 0);

  // 8 bardaklık görsel su takibi
  const totalGlasses = 8;
  const filledGlasses = Math.min(totalGlasses, Math.round((water / targetWater) * totalGlasses));

  const handleAddWater = (amount, event = null) => {
    let x = typeof window !== 'undefined' ? window.innerWidth / 2 : 200;
    let y = typeof window !== 'undefined' ? window.innerHeight / 2 : 200;
    if (event && event.currentTarget) {
      const rect = event.currentTarget.getBoundingClientRect();
      x = rect.left + rect.width / 2;
      y = rect.top;
    }
    celebration.waterSplash({ x, y });
    celebration.floatingBadge({
      text: `+${amount} ml`,
      x,
      y: y - 20,
      icon: '💧',
      color: '#38bdf8'
    });
    if (onQuickWaterAdd) onQuickWaterAdd(amount);
  };

  const handleAddWhey = () => {
    sounds.xpGain();
    if (onQuickMealAdd) {
      onQuickMealAdd({
        name: '1 Ölçek Whey Protein',
        calories: 120,
        protein: 26,
        carbs: 2,
        fat: 1.5,
        category: 'Ara Öğün'
      });
    }
  };

  const handleInstantCreatePlan = () => {
    sounds.success();
    const newPlan = buildLocalNutritionPlan({
      profile,
      preferenceText: '',
      mealCount: 4
    });
    saveNutritionProgram(newPlan);
    setNutritionProgram(newPlan);
  };

  const macros = [
    ['Protein', totals.protein || 0, targetProtein, proPct],
    ['Karbonhidrat', totals.carbs || 0, targetCarbs, carbPct],
    ['Yağ', totals.fat || 0, targetFat, fatPct]
  ];

  return (
    <section className="dz-card dz-fuel">
      <header className="dz-cardHead">
        <span className="dz-eyebrow">
          <Flame size={14} aria-hidden="true" /> Beslenme
        </span>
        <button
          type="button"
          className="dz-linkBtn"
          onClick={() => {
            sounds.tap();
            onNavigate('nutrition');
          }}
        >
          Detay <ChevronRight size={15} aria-hidden="true" />
        </button>
      </header>

      <div className="dz-fuelMain">
        <div className="dz-fuelRing">
          <Ring value={totals.calories || 0} max={targetCalories} size={112} stroke={10} color="var(--dz-accent)">
            <strong className="dz-num">{remCalories}</strong>
            <small>{t('telemetry.remaining')} kcal</small>
          </Ring>
          <p className="dz-fuelRingFoot">
            <b>{totals.calories || 0}</b> / {targetCalories} kcal
          </p>
        </div>
        <ul className="dz-macros">
          {macros.map(([label, val, goal, pct]) => (
            <li key={label}>
              <span className="dz-macroLabel">
                <span>{label}</span>
                <b>
                  {val} <small>/ {goal} g</small>
                </b>
              </span>
              <span className="dz-bar" aria-hidden="true">
                <span style={{ width: `${pct}%` }} />
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="dz-fuelSection">
        <div className="dz-sectionHead">
          <h3>Bugünkü öğünler</h3>
          {planTrack ? (
            <span className="dz-chip">
              %{planTrack.adherencePct} uyum · {planTrack.coveredSlots}/{planTrack.totalSlots}
            </span>
          ) : (
            <button type="button" className="dz-linkBtn" onClick={handleInstantCreatePlan}>
              Program çıkar
            </button>
          )}
        </div>
        {planTrack ? (
          <ul className="dz-meals">
            {planTrack.slots.map((slot) => {
              const isDone = slot.status !== 'pending';
              const MealIcon = MEAL_ICONS[slot.category] || UtensilsCrossed;
              return (
                <li key={slot.slotId} className={`dz-meal ${isDone ? 'is-done' : ''}`}>
                  <span className="dz-mealIcon" aria-hidden="true">
                    <MealIcon size={18} />
                  </span>
                  <span className="dz-mealText">
                    <small>
                      {slot.category} · {slot.time}
                    </small>
                    <b>{slot.title}</b>
                    <small>
                      {slot.calories} kcal · {slot.protein} g protein
                    </small>
                  </span>
                  {isDone ? (
                    <span className="dz-mealDone">
                      <Check size={14} aria-hidden="true" /> Yenildi
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="dz-mealLog"
                      onClick={() => {
                        sounds.xpGain();
                        if (onQuickMealAdd) {
                          onQuickMealAdd({
                            category: slot.category || 'Öğün',
                            name: slot.title,
                            calories: slot.calories,
                            protein: slot.protein,
                            carbs: slot.carbs,
                            fat: slot.fat,
                            source: 'nutrition-plan',
                            planSlotId: slot.slotId,
                            planId: nutritionProgram?.id || null
                          });
                        }
                      }}
                    >
                      <Check size={14} aria-hidden="true" /> Yedim
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <button
            type="button"
            className="dz-rowLink"
            onClick={() => {
              sounds.tap();
              onNavigate('nutrition');
            }}
          >
            <span>Boy ve kilona göre beslenme programı çıkar</span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="dz-fuelSection">
        <div className="dz-sectionHead">
          <h3>Su</h3>
          <span className="dz-waterAmount">
            <b className="dz-num">{(water / 1000).toFixed(2)}</b> / {(targetWater / 1000).toFixed(1)} L
          </span>
        </div>
        <div className="dz-glasses">
          {Array.from({ length: totalGlasses }).map((_, idx) => {
            const isFilled = idx < filledGlasses;
            return (
              <button
                key={idx}
                type="button"
                className={`dz-glass ${isFilled ? 'is-filled' : ''}`}
                onClick={(e) => handleAddWater(250, e)}
                aria-label="250 ml su ekle"
              >
                <GlassWater size={18} strokeWidth={isFilled ? 2.4 : 1.6} aria-hidden="true" />
              </button>
            );
          })}
        </div>
        <div className="dz-pills">
          <button type="button" className="dz-pill" onClick={(e) => handleAddWater(500, e)}>
            +500 ml
          </button>
          <button type="button" className="dz-pill" onClick={handleAddWhey}>
            +26 g protein
          </button>
          <button
            type="button"
            className="dz-pill"
            onClick={() => {
              sounds.tap();
              if (onOpenBarcode) onOpenBarcode();
            }}
          >
            <Scan size={14} aria-hidden="true" /> Barkod
          </button>
          <button
            type="button"
            className="dz-pill"
            onClick={() => {
              sounds.tap();
              onNavigate('nutrition');
            }}
          >
            <Plus size={14} aria-hidden="true" /> Öğün ekle
          </button>
        </div>
      </div>
    </section>
  );
}
