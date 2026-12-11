import React, { useEffect, useMemo, useState } from 'react';
import {
  Sparkles,
  Utensils,
  Check,
  RefreshCw,
  Users,
  Lock,
  Flame,
  Calendar,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Loader2,
  SlidersHorizontal
} from 'lucide-react';
import Panel from './Panel.jsx';
import SubscriptionModal from './SubscriptionModal.jsx';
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
import { consumeAiCredit, getAiQuota } from '../lib/aiQuota.js';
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
  const [showSubModal, setShowSubModal] = useState(false);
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
    setStatusMsg('Öneri beslenme programın boy, kilo, hedefin ve isteklerine göre hazırlandı!');
    celebration.sparks({ color: 'var(--dz-up)', count: 22 });
    setTimeout(() => setStatusMsg(''), 4000);
  };

  const handleGenerateAi = async () => {
    const quota = getAiQuota();
    if (!quota.isPro && quota.remaining <= 0) {
      setShowSubModal(true);
      return;
    }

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
      consumeAiCredit();
      saveNutritionProgram(aiPlan);
      setProgram(aiPlan);
      setShowBuilder(false);
      sounds.success();
      celebration.confetti({ count: 55 });
      setStatusMsg('AI Şef isteğine özel beslenme programını oluşturdu!');
      setTimeout(() => setStatusMsg(''), 4500);
    } catch (err) {
      // Çevrimdışıysa veya AI sunucusuna ulaşılamıyorsa yerel motorla kesintisiz devam et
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
        `AI bağlantısı şu an kullanılamadı (${err?.message || 'çevrimdışı'}); yerel akıllı motorla programın anında oluşturuldu.`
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

  return (
    <div id="nutrition-plan-studio" className="fx-stack fx-nutPlanStudio">
      <Panel
        title="Kişisel Beslenme Programı & Takip"
        sub={`${bio.height} cm · ${bio.weight} kg · ${bio.goalLabel} · Hedef ${bio.calories} kcal / ${bio.protein}g P`}
        action={
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            {program && (
              <button
                type="button"
                className={`fx-btn fx-btn--sm ${program.shareWithBuddy === true ? 'fx-btn--ghost' : 'fx-btn--ghost'}`}
                onClick={handleToggleShareBuddy}
                title="Gym Buddy Squad ekranında beslenme programın ve takibin görünsün mü?"
                style={{
                  borderColor: program.shareWithBuddy === true ? 'rgba(16, 185, 129, 0.45)' : undefined,
                  color: program.shareWithBuddy === true ? '#10b981' : undefined
                }}
              >
                {program.shareWithBuddy === true ? <Users size={14} /> : <Lock size={14} />}
                <span>{program.shareWithBuddy === true ? 'Gym Buddy Görüyor' : 'Sadece Ben'}</span>
              </button>
            )}
            <button
              type="button"
              className="fx-btn fx-btn--ghost fx-btn--sm"
              onClick={() => {
                sounds.tap();
                setShowBuilder((v) => !v);
              }}
            >
              <SlidersHorizontal size={14} />
              <span>{program ? (showBuilder ? 'Formu Gizle' : 'İsteğini Düzenle') : 'Ayarla'}</span>
              {showBuilder ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
          </div>
        }
      >
        {/* 1. BİYOMETRİK ÖZET ŞERİDİ (GİRİŞTE ALINAN BOY/KİLO/HEDEF BİLGİLERİ) */}
        <div className="fx-nutBioBanner">
          <div className="fx-nutBioItem">
            <small>BOY / KİLO</small>
            <b>{bio.height} cm · {bio.weight} kg</b>
          </div>
          <div className="fx-nutBioItem">
            <small>HEDEF</small>
            <b>{bio.goalLabel}</b>
          </div>
          <div className="fx-nutBioItem">
            <small>KALORİ HEDEFİ</small>
            <b style={{ color: 'var(--dz-accent)' }}>{bio.calories} kcal</b>
          </div>
          <div className="fx-nutBioItem">
            <small>MAKRO HEDEFİ</small>
            <b style={{ color: 'var(--dz-text)' }}>
              {bio.protein}g P · {bio.carbs}g K · {bio.fat}g Y
            </b>
          </div>
        </div>

        {/* 2. KULLANICIDAN NE İSTEDİĞİNİ ALAN PROGRAM OLUŞTURUCU */}
        {showBuilder && (
          <div className="fx-nutBuilderBox animate-fade-in">
            <label className="fx-field" style={{ margin: 0 }}>
              <span style={{ fontWeight: 700, fontSize: 13 }}>
                Beslenme programında özellikle ne istersin?
              </span>
              <textarea
                rows={2}
                placeholder="Örn: Öğlen tavuk pilav olsun, sabah yumurta yemem, ekonomik ve pratik hazırlansın, akşam hafif geçsin..."
                value={preferenceText}
                onChange={(e) => setPreferenceText(e.target.value)}
                maxLength={280}
              />
            </label>

            <div className="fx-nutFormRow">
              <div>
                <small className="fx-subLabel">BESLENME TARZI</small>
                <div className="fx-choiceRow wrap" style={{ marginTop: 6 }}>
                  {NUTRITION_STYLES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className={`fx-chip ${style === s.id ? 'active' : ''}`}
                      onClick={() => {
                        sounds.tap();
                        setStyle(s.id);
                      }}
                      title={s.desc}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <small className="fx-subLabel">GÜNLÜK ÖĞÜN SAYISI</small>
                <div className="fx-choiceRow wrap" style={{ marginTop: 6 }}>
                  {[
                    [2, '2 Öğün (16:8)'],
                    [3, '3 Öğün'],
                    [4, '4 Öğün'],
                    [5, '5 Öğün']
                  ].map(([cnt, lbl]) => (
                    <button
                      key={cnt}
                      type="button"
                      className={`fx-chip ${mealCount === cnt ? 'active' : ''}`}
                      onClick={() => {
                        sounds.tap();
                        setMealCount(cnt);
                      }}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <small className="fx-subLabel">İSTEMEDİĞİN / HARİÇ TUTULACAKLAR</small>
              <div className="fx-choiceRow wrap" style={{ marginTop: 6 }}>
                {EXCLUSION_CHIPS.map((chip) => {
                  const active = exclusions.includes(chip);
                  return (
                    <button
                      key={chip}
                      type="button"
                      className={`fx-chip ${active ? 'active' : ''}`}
                      onClick={() => toggleExclusion(chip)}
                    >
                      {active ? '✕ ' : '+ '}{chip}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="fx-nutBuilderActions">
              <button
                type="button"
                className="fx-btn fx-solarBtn fx-grow"
                onClick={handleGenerateLocal}
                disabled={busyAi}
                style={{ fontWeight: 800 }}
              >
                <Utensils size={16} /> Öneri Beslenme Programı Oluştur
              </button>
              <button
                type="button"
                className="fx-btn fx-btn--ghost"
                onClick={handleGenerateAi}
                disabled={busyAi}
                title="Bulut Yapay Zeka ile özelleştirilmiş program üretir"
              >
                {busyAi ? <Loader2 size={15} className="fx-spin" /> : <Sparkles size={15} color="#00f0ff" />}
                <span>{busyAi ? 'AI Hazırlıyor…' : 'AI Şef ile Üret'}</span>
              </button>
            </div>
          </div>
        )}

        {statusMsg && (
          <div className="fx-alert fx-alert--ok" style={{ marginTop: 10 }}>
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="fx-alert fx-alert--info" style={{ marginTop: 10 }}>
            {errorMsg}
          </div>
        )}

        {/* 3. AKTİF ÖNERİ BESLENME PROGRAMI & GÜNLÜK TAKİP */}
        {program && (
          <div className="fx-stack" style={{ marginTop: 14 }}>
            {/* Program Özeti & Günlük Uyum Barı */}
            <div className="fx-nutTrackerSummary">
              <div className="fx-nutTrackerTop">
                <div>
                  <span className="fx-eyebrow">
                    {program.source === 'ai' ? 'AI BESLENME PROGRAMI' : 'ÖNERİ BESLENME PROGRAMIN'}
                  </span>
                  <h4 style={{ margin: '4px 0 2px' }}>{program.name}</h4>
                  <small className="fx-muted">{program.summary}</small>
                </div>

                <div className="fx-nutAdherenceBadge">
                  <b>%{dayTracking.adherencePct}</b>
                  <small>
                    {dayTracking.coveredSlots}/{dayTracking.totalSlots} öğün takibi
                  </small>
                </div>
              </div>

              <div className="fx-nutProgressTrack" aria-label={`Beslenme uyumu %${dayTracking.adherencePct}`}>
                <span
                  className="fx-nutProgressFill"
                  style={{
                    width: `${dayTracking.adherencePct}%`,
                    background:
                      dayTracking.adherencePct >= 80
                        ? '#10b981'
                        : dayTracking.adherencePct >= 45
                          ? '#f59e0b'
                          : '#ff4d1c'
                  }}
                />
              </div>

              <div className="fx-nutMacroStatusRow">
                <span>
                  <Flame size={13} color="#ff4d1c" /> Alınan: <b>{totals.calories}</b> / {dayTracking.targets.calories} kcal
                </span>
                <span>
                  Protein: <b>{totals.protein}g</b> / {dayTracking.targets.protein}g (%{dayTracking.proteinPct})
                </span>
                <span>
                  Karb: <b>{totals.carbs}g</b> / {dayTracking.targets.carbs}g
                </span>
                <span>
                  Yağ: <b>{totals.fat}g</b> / {dayTracking.targets.fat}g
                </span>
              </div>
              {program.strategyNote && (
                <p className="fx-muted fx-small" style={{ margin: '6px 0 0' }}>
                  {program.strategyNote}
                </p>
              )}
            </div>

            {/* Öğün Programı Kartları */}
            <div className="fx-nutSlotsGrid">
              {dayTracking.slots.map((slot) => {
                const isDone = slot.status === 'done';
                const isOther = slot.status === 'logged_other';
                return (
                  <div
                    key={slot.slotId}
                    className={`fx-nutSlotCard ${isDone ? 'done' : isOther ? 'partial' : ''}`}
                  >
                    <div className="fx-nutSlotHead">
                      <div className="fx-nutSlotTimeTag">
                        <span className="mealCatBadge">{slot.category}</span>
                        <small>{slot.time}</small>
                      </div>
                      <span className="fx-nutSlotMacros">
                        <b>{slot.calories} kcal</b> · {slot.protein}g P · {slot.carbs}g K · {slot.fat}g Y
                      </span>
                    </div>

                    <h4 className="fx-nutSlotTitle">{slot.title}</h4>

                    <ul className="fx-nutItemsList">
                      {(slot.items || []).map((it, idx) => (
                        <li key={idx}>{it}</li>
                      ))}
                    </ul>

                    {slot.prepNote && (
                      <small className="fx-muted" style={{ display: 'block', marginBottom: 10 }}>
                        {slot.prepNote}
                      </small>
                    )}

                    <div className="fx-nutSlotActions">
                      {isDone ? (
                        <>
                          <span className="fx-nutDonePill">
                            <Check size={14} /> Bugün Uygulandı
                          </span>
                          {onRemoveMeal && slot.matchedEntryId && (
                            <button
                              type="button"
                              className="fx-btn fx-btn--text fx-btn--sm"
                              onClick={() => onRemoveMeal(slot.matchedEntryId)}
                            >
                              <RotateCcw size={13} /> Geri Al
                            </button>
                          )}
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="fx-btn fx-btn--primary fx-btn--sm fx-grow"
                            onClick={(e) => handleLogPlannedMeal(slot, e)}
                          >
                            <Check size={14} />{' '}
                            {isOther ? 'Programdakini de Ekle' : 'Yedim & Kaydet'}
                          </button>
                          {slot.alternatives?.length > 0 && (
                            <button
                              type="button"
                              className="fx-btn fx-btn--ghost fx-btn--sm"
                              onClick={() => handleSwapSlot(slot)}
                              title="Bu öğünü alternatif başka bir seçenekle değiştir"
                            >
                              <RefreshCw size={13} /> Alternatif
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 7 Günlük Beslenme Takibi Şeridi */}
            <div className="fx-nutWeeklyStrip">
              <div className="fx-nutWeeklyHead">
                <div>
                  <b style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                    <Calendar size={14} color="#00f0ff" /> Son 7 Günlük Beslenme Takibi
                  </b>
                  <small className="fx-muted">
                    {weeklyTracking.trackedDaysCount}/7 gün kayıt · {weeklyTracking.hitDaysCount} gün hedef uyum (%75+) · Ort.{' '}
                    {weeklyTracking.avgCalories || 0} kcal / {weeklyTracking.avgProtein || 0}g protein
                  </small>
                </div>
                <span className="fx-tag" style={{ color: 'var(--dz-up)' }}>
                  Ort. Uyum: %{weeklyTracking.avgAdherencePct}
                </span>
              </div>

              <div className="fx-nutWeekDaysRow">
                {weeklyTracking.days.map((d) => {
                  const tone =
                    !d.hasData
                      ? 'empty'
                      : d.adherencePct >= 75
                        ? 'hit'
                        : 'partial';
                  return (
                    <div
                      key={d.day}
                      className={`fx-nutWeekDayPill ${tone} ${d.isToday ? 'today' : ''}`}
                      title={`${d.day}: ${d.calories} kcal, ${d.protein}g protein (%${d.adherencePct} uyum)`}
                    >
                      <small>{d.label}</small>
                      <b>{d.hasData ? `%${d.adherencePct}` : '—'}</b>
                      <span>{d.hasData ? `${d.protein}g P` : 'Kayıt yok'}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </Panel>

      {showSubModal && <SubscriptionModal onClose={() => setShowSubModal(false)} />}
    </div>
  );
}
