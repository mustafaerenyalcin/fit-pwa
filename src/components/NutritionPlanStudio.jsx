import React, { useEffect, useMemo, useState } from 'react';
import { Sparkles, Check, RefreshCw, Loader2, SlidersHorizontal, Undo2 } from 'lucide-react';
import { Bar, Card, Field, Pills } from './ui.jsx';
import AiQuotaNote from './AiQuotaNote.jsx';
import {
  NUTRITION_STYLES,
  EXCLUSION_CHIPS,
  resolveNutritionBiometrics,
  buildLocalNutritionPlan,
  generateAiNutritionPlan,
  getNutritionProgram,
  saveNutritionProgram,
  swapProgramMealSlot,
  computeDayNutritionTracking,
  computeWeeklyNutritionTracking,
  buildNutritionBuddySnapshot
} from '../lib/nutritionPlan.js';
import { getAuthState } from '../lib/supabase.js';
import { publishFamilyNutritionSnapshot } from '../lib/familyPlan.js';
import { subscribe } from '../lib/store.js';
import { sounds } from '../lib/audio.js';
import { celebration } from '../lib/celebration.js';

export default function NutritionPlanStudio({
  day,
  profile = {},
  entries = {},
  target = {},
  totals = { calories: 0, protein: 0, carbs: 0, fat: 0 },
  onAddMeal,
  onRemoveMeal
}) {
  const [program, setProgram] = useState(getNutritionProgram);
  const [showBuilder, setShowBuilder] = useState(() => !getNutritionProgram());
  const [preferenceText, setPreferenceText] = useState(() => getNutritionProgram()?.preferences?.preferenceText || '');
  const [style, setStyle] = useState(() => getNutritionProgram()?.preferences?.style || 'turkish');
  const [mealCount, setMealCount] = useState(() => getNutritionProgram()?.preferences?.mealCount || 4);
  const [exclusions, setExclusions] = useState(() => getNutritionProgram()?.preferences?.exclusions || []);
  const [busyAi, setBusyAi] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [altIndexes, setAltIndexes] = useState({});

  useEffect(() => {
    const unsub = subscribe(() => {
      setProgram(getNutritionProgram());
    });
    return unsub;
  }, []);

  const bio = useMemo(() => resolveNutritionBiometrics(profile), [profile]);

  const dayTracking = useMemo(
    () =>
      computeDayNutritionTracking(program, entries.meal || [], day, {
        calories: bio.calories,
        protein: bio.protein,
        fat: bio.fat,
        ...target
      }),
    [program, entries.meal, day, bio, target]
  );

  const weeklyTracking = useMemo(
    () =>
      computeWeeklyNutritionTracking(program, entries.meal || [], day, {
        calories: bio.calories,
        protein: bio.protein,
        fat: bio.fat,
        ...target
      }),
    [program, entries.meal, day, bio, target]
  );

  // Beslenme programı veya öğün kaydı güncellendiğinde Gym Buddy özetini otomatik senkronize et
  useEffect(() => {
    if (!program) return;
    const authUser = getAuthState()?.user;
    if (!authUser?.id) return;
    const snapshot = buildNutritionBuddySnapshot(program, entries, profile, target, day);
    publishFamilyNutritionSnapshot(authUser, snapshot).catch(() => {});
  }, [program, entries.meal, entries.habit, profile, target, day]);

  const toggleExclusion = (chip) => {
    sounds.tap();
    setExclusions((prev) =>
      prev.includes(chip) ? prev.filter((item) => item !== chip) : [...prev, chip]
    );
  };

  const handleGenerateLocal = () => {
    sounds.success();
    setErrorMsg('');
    const plan = buildLocalNutritionPlan({
      profile,
      preferenceText,
      style,
      mealCount,
      exclusions
    });
    saveNutritionProgram(plan);
    setProgram(plan);
    setShowBuilder(false);
    setStatusMsg('Programın boyuna, kilona, hedefine ve isteklerine göre hazır.');
    celebration.sparks({ color: 'var(--dz-up)', count: 22 });
    setTimeout(() => setStatusMsg(''), 4000);
  };

  const handleGenerateAi = async () => {
    sounds.tap();
    setBusyAi(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const aiPlan = await generateAiNutritionPlan({
        profile,
        preferenceText,
        style,
        mealCount,
        exclusions
      });
      saveNutritionProgram(aiPlan);
      setProgram(aiPlan);
      setShowBuilder(false);
      sounds.success();
      celebration.confetti({ count: 55 });
      setStatusMsg('AI programın hazır.');
      setTimeout(() => setStatusMsg(''), 4500);
    } catch (err) {
      if (err?.code === 'CONSENT') {
        setErrorMsg(err.message);
        return;
      }
      // AI'a ulaşılamazsa programı cihazda hesapla
      const fallbackPlan = buildLocalNutritionPlan({
        profile,
        preferenceText,
        style,
        mealCount,
        exclusions
      });
      saveNutritionProgram(fallbackPlan);
      setProgram(fallbackPlan);
      setShowBuilder(false);
      setErrorMsg(
        `${err?.message || 'AI şu an yanıt vermiyor.'} Programın bunun yerine cihazında hesaplandı.`
      );
    } finally {
      setBusyAi(false);
    }
  };

  const handleToggleShareBuddy = () => {
    if (!program) return;
    sounds.tap();
    const updated = {
      ...program,
      shareWithBuddy: program.shareWithBuddy !== true
    };
    saveNutritionProgram(updated);
    setProgram(updated);
  };

  const handleLogPlannedMeal = (slot, e) => {
    if (!onAddMeal) return;
    sounds.xpGain();
    if (e?.currentTarget) {
      const rect = e.currentTarget.getBoundingClientRect();
      celebration.sparks({
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
        color: 'var(--dz-up)',
        count: 18
      });
    }
    onAddMeal({
      category: slot.category || 'Öğün',
      name: `${slot.title}`,
      calories: slot.calories,
      protein: slot.protein,
      carbs: slot.carbs,
      fat: slot.fat,
      source: 'nutrition-plan',
      planSlotId: slot.slotId,
      planId: program?.id || null
    });
  };

  const handleSwapSlot = (slot) => {
    if (!program || !slot.alternatives?.length) return;
    sounds.tap();
    const curIdx = altIndexes[slot.slotId] || 0;
    const updated = swapProgramMealSlot(program, slot.slotId, curIdx % slot.alternatives.length);
    setProgram(updated);
    setAltIndexes((prev) => ({ ...prev, [slot.slotId]: (curIdx + 1) % slot.alternatives.length }));
  };

  const shared = program?.shareWithBuddy === true;

  return (
    <Card
      title="Beslenme programın"
      subtitle={`${bio.weight} kg · ${bio.goalLabel} · ${bio.calories} kcal, ${bio.protein} g protein`}
      action={
        program && (
          <button type="button" className="fx-btn fx-btn--ghost" aria-expanded={showBuilder} onClick={() => setShowBuilder((v) => !v)}>
            <SlidersHorizontal size={16} aria-hidden="true" /> {showBuilder ? 'Kapat' : 'Düzenle'}
          </button>
        )
      }
    >
      {showBuilder && (
        <div className="dz-panel">
          <Field label="Programda ne olsun, ne olmasın?" hint="İsteğe bağlı. Boş bırakırsan profiline göre hazırlanır.">
            <textarea
              className="dz-input"
              rows={3}
              placeholder="Örn: Öğlen tavuk pilav olsun, sabah yumurta yemem, akşam hafif geçsin."
              value={preferenceText}
              onChange={(e) => setPreferenceText(e.target.value)}
              maxLength={280}
            />
          </Field>
          <div className="dz-stack dz-stack--tight">
            <h4 className="dz-h4">Beslenme tarzı</h4>
            <Pills label="Beslenme tarzı" value={style} onChange={setStyle} options={NUTRITION_STYLES.map((s) => [s.id, s.label])} />
            <p className="dz-footnote">{NUTRITION_STYLES.find((s) => s.id === style)?.desc}</p>
          </div>
          <div className="dz-stack dz-stack--tight">
            <h4 className="dz-h4">Günde kaç öğün?</h4>
            <Pills label="Günlük öğün sayısı" value={mealCount} onChange={setMealCount} options={[[2, '2'], [3, '3'], [4, '4'], [5, '5']]} />
          </div>
          <div className="dz-stack dz-stack--tight">
            <h4 className="dz-h4">Bunları koyma</h4>
            <Pills label="Hariç tutulacaklar" value={exclusions} onChange={toggleExclusion} options={EXCLUSION_CHIPS.map((c) => [c, c])} />
          </div>
          <div className="dz-btnRow">
            <button type="button" className="fx-btn fx-btn--primary" onClick={handleGenerateLocal} disabled={busyAi}>
              Program oluştur
            </button>
            <button type="button" className="fx-btn fx-btn--ghost" onClick={handleGenerateAi} disabled={busyAi}>
              {busyAi ? <Loader2 size={16} className="dz-spin" aria-hidden="true" /> : <Sparkles size={16} aria-hidden="true" />}
              {busyAi ? 'Hazırlanıyor…' : 'AI ile oluştur'}
            </button>
          </div>
          <div>
            <AiQuotaNote />
          </div>
        </div>
      )}

      {statusMsg && <p className="dz-msg dz-msg--up" role="status">{statusMsg}</p>}
      {errorMsg && <p className="dz-msg dz-msg--warn" role="alert">{errorMsg}</p>}

      {program && (
        <>
          <div className="dz-stack dz-stack--tight">
            <h4 className="dz-h4">{program.name}</h4>
            <p className="dz-sub">{program.summary}</p>
            <Bar value={dayTracking.adherencePct} label="Bugünkü uyum" up={dayTracking.adherencePct >= 80} />
            <p className="dz-footnote">
              Bugün {dayTracking.coveredSlots}/{dayTracking.totalSlots} öğün · hedefe uyum %{dayTracking.adherencePct}
            </p>
          </div>

          <ul className="dz-mealPlan">
            {dayTracking.slots.map((slot) => {
              const isDone = slot.status === 'done';
              return (
                <li key={slot.slotId} className={isDone ? 'is-done' : ''}>
                  <div className="dz-mealPlanTop">
                    <small>
                      {slot.category} · {slot.time}
                    </small>
                    <small className="dz-num">
                      {slot.calories} kcal · {slot.protein} g protein
                    </small>
                  </div>
                  <h4>{slot.title}</h4>
                  <p>{(slot.items || []).join(' · ')}</p>
                  {slot.prepNote && <p className="dz-footnote">{slot.prepNote}</p>}
                  {isDone ? (
                    <div className="dz-mealPlanDone">
                      <span className="dz-chip dz-chip--up">
                        <Check size={14} aria-hidden="true" /> Yendi
                      </span>
                      {onRemoveMeal && slot.matchedEntryId && (
                        <button type="button" className="dz-linkBtn" onClick={() => onRemoveMeal(slot.matchedEntryId)}>
                          <Undo2 size={16} aria-hidden="true" /> Geri al
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="dz-btnRow">
                      <button type="button" className="fx-btn fx-btn--primary" onClick={(e) => handleLogPlannedMeal(slot, e)}>
                        {slot.status === 'logged_other' ? 'Bunu da ekle' : 'Yedim'}
                      </button>
                      {slot.alternatives?.length > 0 && (
                        <button type="button" className="fx-btn fx-btn--ghost" onClick={() => handleSwapSlot(slot)}>
                          <RefreshCw size={16} aria-hidden="true" /> Değiştir
                        </button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          <div className="dz-stack dz-stack--tight">
            <h4 className="dz-h4">Son 7 gün</h4>
            <ol className="dz-week7">
              {weeklyTracking.days.map((d) => (
                <li key={d.day} className={`${d.isToday ? 'is-today' : ''} ${d.hasData && d.adherencePct >= 75 ? 'is-hit' : ''}`}>
                  <small>{d.label}</small>
                  <b className="dz-num">{d.hasData ? d.adherencePct : '–'}</b>
                </li>
              ))}
            </ol>
            <p className="dz-footnote">
              Sayılar yüzde uyumu gösterir. {weeklyTracking.trackedDaysCount}/7 gün kayıt var, ortalama uyum %{weeklyTracking.avgAdherencePct}.
            </p>
          </div>

          <button type="button" role="switch" aria-checked={shared} className="dz-row" onClick={handleToggleShareBuddy}>
            <span className="dz-rowText">
              <b>Grubumla paylaş</b>
              <small>{shared ? 'Grubundakiler programını ve günlük uyumunu görür.' : 'Programını yalnızca sen görürsün.'}</small>
            </span>
            <span className="dz-switch" aria-hidden="true" />
          </button>
        </>
      )}
    </Card>
  );
}
