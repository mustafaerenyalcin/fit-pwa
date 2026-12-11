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

  return (
    <section className="fx-yazioCard">
      {/* 1. ÜST BAŞLIK */}
      <div className="fx-yazioHead">
        <div className="fx-yazioTitleGroup">
          <span className="fx-yazioIconBadge"><Flame size={18} aria-hidden="true" /></span>
          <div>
            <h3>Günlük Beslenme & Kalori</h3>
            <small>Hedef: {targetCalories} kcal · {targetProtein}g Protein</small>
          </div>
        </div>
        <button
          type="button"
          className="fx-yazioLinkBtn"
          onClick={() => {
            sounds.tap();
            onNavigate('nutrition');
          }}
        >
          <span>Beslenmeye Git</span>
          <ChevronRight size={15} />
        </button>
      </div>

      {/* 2. YAZIO TARZI ANA HALKA + 3 YATAY MAKRO ÇUBUĞU */}
      <div className="fx-yazioMainGrid">
        <div className="fx-yazioRingCol">
          <div className="fx-yazioRingBox">
            <Ring value={totals.calories || 0} max={targetCalories} size={114} stroke={11} color="#ff5722" />
            <div className="fx-yazioRingCenter">
              <strong>{remCalories}</strong>
              <small>{t('telemetry.remaining')} kcal</small>
            </div>
          </div>
          <div className="fx-yazioRingFoot">
            <span>Alınan: <b>{totals.calories || 0}</b> kcal</span>
            <b>%{calPct}</b>
          </div>
        </div>

        <div className="fx-yazioMacroBarsCol">
          <div className="fx-yazioMacroRow">
            <div className="fx-yazioMacroLabel">
              <span>Protein</span>
              <b>{totals.protein || 0} / {targetProtein}g</b>
            </div>
            <div className="fx-yazioBarTrack">
              <span className="fx-yazioBarFill pro" style={{ width: `${proPct}%` }} />
            </div>
          </div>

          <div className="fx-yazioMacroRow">
            <div className="fx-yazioMacroLabel">
              <span>Karb.</span>
              <b>{totals.carbs || 0} / {targetCarbs}g</b>
            </div>
            <div className="fx-yazioBarTrack">
              <span className="fx-yazioBarFill carb" style={{ width: `${carbPct}%` }} />
            </div>
          </div>

          <div className="fx-yazioMacroRow">
            <div className="fx-yazioMacroLabel">
              <span>Yağ</span>
              <b>{totals.fat || 0} / {targetFat}g</b>
            </div>
            <div className="fx-yazioBarTrack">
              <span className="fx-yazioBarFill fat" style={{ width: `${fatPct}%` }} />
            </div>
          </div>
        </div>
      </div>

      {/* 3. GÜNLÜK 4 ÖĞÜN PROGRAMI LİSTESİ (KAHVALTI, ÖĞLE, ARA ÖĞÜN, AKŞAM) */}
      <div className="fx-yazioMealsSection">
        <div className="fx-yazioSubHead">
          <span>Bugünkü Öğün Programın</span>
          {planTrack ? (
            <b className="fx-yazioAdherenceTag">
              %{planTrack.adherencePct} Uyum ({planTrack.coveredSlots}/{planTrack.totalSlots})
            </b>
          ) : (
            <button
              type="button"
              className="fx-yazioMiniCreateBtn"
              onClick={handleInstantCreatePlan}
            >
              Program Çıkar
            </button>
          )}
        </div>

        {planTrack ? (
          <div className="fx-yazioMealSlotsGrid">
            {planTrack.slots.map((slot) => {
              const isDone = slot.status !== 'pending';
              const MealIcon = MEAL_ICONS[slot.category] || UtensilsCrossed;
              return (
                <div key={slot.slotId} className={`fx-yazioMealSlot ${isDone ? 'done' : ''}`}>
                  <div className="fx-yazioMealSlotLeft">
                    <span className="fx-yazioMealEmoji"><MealIcon size={18} aria-hidden="true" /></span>
                    <div className="fx-yazioMealText">
                      <small>{slot.category} · {slot.time}</small>
                      <strong>{slot.title}</strong>
                      <span>{slot.calories} kcal · {slot.protein}g Protein</span>
                    </div>
                  </div>
                  {isDone ? (
                    <span className="fx-yazioMealDonePill">✓ Yenildi</span>
                  ) : (
                    <button
                      type="button"
                      className="fx-yazioMealLogBtn"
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
                      <Check size={13} /> Yedim
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <button
            type="button"
            className="fx-homeNutPlanCta"
            onClick={() => {
              sounds.tap();
              onNavigate('nutrition');
            }}
          >
            <span>Boy ve kilona göre kişisel beslenme programı çıkar</span>
            <ChevronRight size={15} />
          </button>
        )}
      </div>

      {/* 4. İNTERAKTİF BARDAK SU TAKİBİ (WATERLAMA / YAZIO TARZI) */}
      <div className="fx-yazioWaterBox">
        <div className="fx-yazioWaterHead">
          <div>
            <strong>Su Takibi ({(water / 1000).toFixed(2)} / {(targetWater / 1000).toFixed(1)} Litre)</strong>
            <small>Bardaklara dokunarak su iç (+250ml)</small>
          </div>
          <span className="fx-yazioWaterPct">%{waterPct}</span>
        </div>

        <div className="fx-yazioGlassesRow">
          {Array.from({ length: totalGlasses }).map((_, idx) => {
            const isFilled = idx < filledGlasses;
            return (
              <button
                key={idx}
                type="button"
                className={`fx-waterGlassBtn ${isFilled ? 'filled' : ''}`}
                onClick={(e) => handleAddWater(250, e)}
                title="+250ml Su Ekle"
              >
                <GlassWater size={18} strokeWidth={isFilled ? 2.4 : 1.6} aria-hidden="true" />
              </button>
            );
          })}
        </div>

        <div className="fx-yazioQuickBar">
          <button type="button" className="fx-yazioQuickPill water" onClick={(e) => handleAddWater(250, e)}>
            +1 Bardak (250ml)
          </button>
          <button type="button" className="fx-yazioQuickPill water" onClick={(e) => handleAddWater(500, e)}>
            +1 Şişe (500ml)
          </button>
          <button type="button" className="fx-yazioQuickPill whey" onClick={handleAddWhey}>
            +26g Protein
          </button>
          <button
            type="button"
            className="fx-yazioQuickPill barcode"
            onClick={() => {
              sounds.tap();
              if (onOpenBarcode) onOpenBarcode();
            }}
          >
            <Scan size={13} /> Barkod
          </button>
          <button
            type="button"
            className="fx-yazioQuickPill meal"
            onClick={() => {
              sounds.tap();
              onNavigate('nutrition');
            }}
          >
            <Plus size={13} /> Öğün Ekle
          </button>
        </div>
      </div>
    </section>
  );
}
