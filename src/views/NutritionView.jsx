import React, { useState } from 'react';
import {
  Utensils,
  Plus,
  Trash2,
  Flame,
  Search,
  Star,
  Bookmark,
  Check,
  Info,
  Droplets,
  Sparkles,
  Pill,
  Copy,
  ChevronDown,
  Layers,
  Scan
} from 'lucide-react';
import Metric from '../components/Metric.jsx';
import Panel from '../components/Panel.jsx';
import ProgressBar from '../components/ProgressBar.jsx';
import EmptyState from '../components/EmptyState.jsx';
import BarcodeScannerModal from '../components/BarcodeScannerModal.jsx';
import NutritionPlanStudio from '../components/NutritionPlanStudio.jsx';
import { calculateFoodNutrition, searchFoods, searchOpenFoodFacts } from '../lib/foodDatabase.js';
import { FOOD_EXAMPLES, SUPPLEMENT_LIST } from '../lib/constants.js';
import { useI18n } from '../lib/i18n.js';

export default function NutritionView({
  day,
  profile,
  entries,
  target,
  totals,
  onAddMeal,
  onRemoveMeal,
  onAddSupplement,
  onRemoveSupplement
}) {
  const { t } = useI18n();
  const [mealCategory, setMealCategory] = useState('Öğle');
  const [mealName, setMealName] = useState('');
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');

  // Food database search
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFood, setSelectedFood] = useState(null);
  const [customGram, setCustomGram] = useState(150);

  // Barcode Scanner Modal State
  const [showBarcodeScanner, setShowBarcodeScanner] = useState(false);
  const [showManualForm, setShowManualForm] = useState(false);

  // Supplements state
  const [selectedSupplement, setSelectedSupplement] = useState('Kreatin');
  const [supplementDose, setSupplementDose] = useState('5');

  // Favorites
  const [favorites, setFavorites] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('fit-fav-meals')) || [
        { name: '3 Haşlanmış Yumurta & Yulaf', calories: 420, protein: 27, carbs: 42, fat: 16 },
        { name: '150g Tavuk Göğsü & Pirinç Pilavı', calories: 480, protein: 50, carbs: 48, fat: 6 },
        { name: '200g Süzme Yoğurt & Muz', calories: 320, protein: 20, carbs: 35, fat: 12 },
        { name: '150g Somon & Fırın Patates', calories: 510, protein: 36, carbs: 42, fat: 18 }
      ];
    } catch {
      return [];
    }
  });

  const saveFavorite = (item) => {
    const next = [...favorites, item];
    setFavorites(next);
    try {
      localStorage.setItem('fit-fav-meals', JSON.stringify(next));
    } catch {}
  };

  const removeFavorite = (idx) => {
    const next = favorites.filter((_, i) => i !== idx);
    setFavorites(next);
    try {
      localStorage.setItem('fit-fav-meals', JSON.stringify(next));
    } catch {}
  };

  // Find yesterday's date
  const yDate = new Date(day + 'T12:00:00');
  yDate.setDate(yDate.getDate() - 1);
  const yesterdayIso = `${yDate.getFullYear()}-${String(yDate.getMonth() + 1).padStart(2, '0')}-${String(yDate.getDate()).padStart(2, '0')}`;
  const yesterdayMeals = entries.meal.filter((e) => e.day === yesterdayIso);

  const copyYesterdayMeals = () => {
    if (!yesterdayMeals.length) return;
    yesterdayMeals.forEach((m) => {
      onAddMeal({
        category: m.payload?.category || 'Öğün',
        name: m.payload?.name,
        calories: m.payload?.calories || 0,
        protein: m.payload?.protein || 0,
        carbs: m.payload?.carbs || 0,
        fat: m.payload?.fat || 0
      });
    });
  };

  const todayMeals = entries.meal.filter((e) => e.day === day);
  const todaySupplements = entries.supplement.filter((e) => e.day === day);

  // Search filtered foods
  const localFoods = React.useMemo(() => searchFoods(searchQuery, 10), [searchQuery]);
  const [onlineFoods, setOnlineFoods] = React.useState([]);
  const [onlineLoading, setOnlineLoading] = React.useState(false);
  React.useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 3 || localFoods.length >= 6) {
      setOnlineFoods([]);
      setOnlineLoading(false);
      return undefined;
    }
    const ctrl = new AbortController();
    setOnlineLoading(true);
    const timer = setTimeout(async () => {
      const res = await searchOpenFoodFacts(q, { signal: ctrl.signal });
      if (!ctrl.signal.aborted) {
        setOnlineFoods(res.slice(0, 8));
        setOnlineLoading(false);
      }
    }, 450);
    return () => {
      ctrl.abort();
      clearTimeout(timer);
    };
  }, [searchQuery, localFoods.length]);
  const filteredFoods = [...localFoods, ...onlineFoods];

  const handleSelectFoodFromDb = (food) => {
    setSelectedFood(food);
    setCustomGram(food.defaultGram);
    const nut = calculateFoodNutrition(food, food.defaultGram);
    setMealName(`${food.name} (${food.defaultGram}g)`);
    setCalories(nut.calories);
    setProtein(nut.protein);
    setCarbs(nut.carbs);
    setFat(nut.fat);
  };

  const handleGramsChange = (g) => {
    setCustomGram(g);
    if (selectedFood) {
      const nut = calculateFoodNutrition(selectedFood, g);
      setMealName(`${selectedFood.name} (${g}g)`);
      setCalories(nut.calories);
      setProtein(nut.protein);
      setCarbs(nut.carbs);
      setFat(nut.fat);
    }
  };

  const handleSubmitMeal = () => {
    if (!mealName.trim()) return;
    onAddMeal({
      category: mealCategory,
      name: mealName.trim(),
      calories: Number(calories) || 0,
      protein: Number(protein) || 0,
      carbs: Number(carbs) || 0,
      fat: Number(fat) || 0
    });
    setMealName('');
    setCalories('');
    setProtein('');
    setCarbs('');
    setFat('');
    setSelectedFood(null);
    setSearchQuery('');
  };

  const addFavoriteToToday = (fav) => {
    onAddMeal({
      category: mealCategory,
      name: fav.name,
      calories: fav.calories,
      protein: fav.protein,
      carbs: fav.carbs,
      fat: fav.fat
    });
  };

  const handleBarcodeMealAdd = (foodItem) => {
    onAddMeal({
      category: mealCategory,
      name: foodItem.name,
      calories: foodItem.calories,
      protein: foodItem.protein,
      carbs: foodItem.carbs,
      fat: foodItem.fat
    });
  };

  // Macro Calorie Distribution percentages (% Pro, % Carb, % Fat)
  const totalCalFromMacros = totals.protein * 4 + totals.carbs * 4 + totals.fat * 9;
  const proPct = totalCalFromMacros > 0 ? Math.round(((totals.protein * 4) / totalCalFromMacros) * 100) : 0;
  const carbPct = totalCalFromMacros > 0 ? Math.round(((totals.carbs * 4) / totalCalFromMacros) * 100) : 0;
  const fatPct = totalCalFromMacros > 0 ? Math.round(((totals.fat * 9) / totalCalFromMacros) * 100) : 0;

  return (
    <div className="nutritionView">
      <div className="intro">
        <h2>{t('nut.title')}</h2>
        <p>{t('nut.sub')}</p>
      </div>

      {/* Copy Yesterday's Meals Button */}
      {yesterdayMeals.length > 0 && todayMeals.length === 0 && (
        <div className="copyYesterdayBanner">
          <Copy size={16} />
          <span>{yesterdayIso} ({yesterdayMeals.length})</span>
          <button type="button" className="pillBtn primaryPill" onClick={copyYesterdayMeals}>
            {t('nut.copyYest')}
          </button>
        </div>
      )}

      {/* Macro Metrics */}
      <div className="metrics four">
        <Metric
          label={t('nut.proteinGoal')}
          value={`${target.protein} g`}
          extra={`${totals.protein} g · ${Math.max(0, target.protein - totals.protein)} g`}
          icon={Utensils}
        />
        <Metric
          label={t('nut.caloriesIn')}
          value={`${totals.calories} kcal`}
          extra={`${target.calories || 2200} kcal`}
          icon={Flame}
        />
        <Metric
          label={t('nut.carbs')}
          value={`${totals.carbs} g`}
          extra="kcal / 4"
          icon={Utensils}
        />
        <Metric
          label={t('nut.fat')}
          value={`${totals.fat} g`}
          extra={`~${target.fat} g`}
          icon={Flame}
        />
      </div>

      {/* 1. KİŞİSEL ÖNERİ BESLENME PROGRAMI & GÜNLÜK/HAFTALIK TAKİP (EN ÜSTTE) */}
      <NutritionPlanStudio
        day={day}
        profile={profile}
        entries={entries}
        target={target}
        totals={totals}
        onAddMeal={onAddMeal}
        onRemoveMeal={onRemoveMeal}
      />

      <div className="twoCols">
        {/* 2. HIZLI ÖĞÜN, FAVORİLER & BESİN VERİTABANI PANELİ */}
        <Panel title="⚡ Hızlı Öğün, Favori & Barkod Ekle" sub="250+ besinde ara, barkod okut veya favorilerine tek dokunuşla bas">
          {/* Meal Category Selector */}
          <div className="mealCategoryTabs">
            {[
              ['Kahvaltı', '🌅 ' + t('nut.catBreakfast')],
              ['Öğle', '☀️ ' + t('nut.catLunch')],
              ['Akşam', '🌙 ' + t('nut.catDinner')],
              ['Ara Öğün', '🍎 ' + t('nut.catSnack')]
            ].map(([catVal, catLabel]) => (
              <button
                key={catVal}
                type="button"
                className={`categoryPill ${mealCategory === catVal ? 'active' : ''}`}
                onClick={() => setMealCategory(catVal)}
              >
                {catLabel}
              </button>
            ))}
          </div>

          {/* Barkod & Arama Yan Yana */}
          <div className="searchFoodBox" style={{ marginTop: 10 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <div className="searchInputWrapper" style={{ flex: 1 }}>
                <Search size={16} />
                <input
                  type="text"
                  placeholder={t('nut.searchPlaceholder')}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
              <button
                type="button"
                className="fx-btn fx-solarBtn fx-btn--sm"
                style={{ whiteSpace: 'nowrap', height: 42, borderRadius: 12 }}
                onClick={() => setShowBarcodeScanner(true)}
              >
                <Scan size={16} /> Barkod
              </button>
            </div>

            {(filteredFoods.length > 0 || onlineLoading || searchQuery.trim().length >= 2) && searchQuery.trim() && !selectedFood && (
              <div className="searchResultsDropdown" role="listbox">
                {filteredFoods.slice(0, 14).map((food) => (
                  <button
                    key={food.id}
                    type="button"
                    role="option"
                    className="searchResultItem"
                    onClick={() => handleSelectFoodFromDb(food)}
                  >
                    <div>
                      <b>{food.name}</b>
                      <small>
                        {food.portionDesc} · P {food.per100g.protein} · K {food.per100g.carbs} · Y {food.per100g.fat}
                        {food.source ? ` · ${food.source}` : ''}
                      </small>
                    </div>
                    <span className="calBadge">
                      {food.per100g.calories} kcal / 100g
                    </span>
                  </button>
                ))}
                {onlineLoading && (
                  <div className="searchResultItem" aria-live="polite">
                    <small>Paketli ürünlerde aranıyor (Open Food Facts)…</small>
                  </div>
                )}
                {!onlineLoading && filteredFoods.length === 0 && (
                  <div className="searchResultItem">
                    <small>Sonuç bulunamadı. Aşağıdan değerleri elle girebilir veya barkod tarayabilirsin.</small>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Selected Food Grams Adjuster */}
          {selectedFood && (
            <div className="selectedFoodAdjuster">
              <div className="adjusterRow">
                <span>Porsiyon Gramajı:</span>
                <div className="gramButtons">
                  {[...new Set([Number(selectedFood.defaultGram) || 100, 50, 100, 150, 200, 250])].map((g) => (
                    <button
                      key={g}
                      type="button"
                      className={`gramBtn ${customGram === g ? 'active' : ''}`}
                      onClick={() => handleGramsChange(g)}
                    >
                      {g}g
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min="10"
                  max="1000"
                  value={customGram}
                  onChange={(e) => handleGramsChange(Number(e.target.value) || 0)}
                  className="gramInput"
                />
              </div>
              <button
                type="button"
                className="primary"
                style={{ width: '100%', marginTop: 10 }}
                onClick={handleSubmitMeal}
              >
                <Plus size={16} /> {mealName} Ekle ({calories} kcal · {protein}g P)
              </button>
            </div>
          )}

          {/* Tek Tıkla Favori Öğünler */}
          <div className="favoritesSection" style={{ marginTop: 12 }}>
            <div className="favHeader">
              <Star size={14} className="favStar" />
              <b>⭐ Sık Yenen Favoriler (Tek Dokunuşla Ekle)</b>
            </div>
            <div className="favList">
              {favorites.map((fav, i) => (
                <div key={i} className="favItemRow">
                  <div className="favItemMeta">
                    <b>{fav.name}</b>
                    <small>
                      {fav.calories} kcal · {fav.protein}g P · {fav.carbs}g K
                    </small>
                  </div>
                  <div className="favItemBtns">
                    <button
                      type="button"
                      className="pillBtn primaryPill"
                      onClick={() => addFavoriteToToday(fav)}
                    >
                      <Plus size={13} /> Ekle
                    </button>
                    <button
                      type="button"
                      className="dangerIconBtn"
                      onClick={() => removeFavorite(i)}
                      title="Favorilerden kaldır"
                    >
                      ×
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Tek Dokunuşla Hızlı Takviye (Kreatin / Whey / BCAA) */}
          <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--fx-border)' }}>
            <small className="fx-muted" style={{ display: 'block', marginBottom: 8, fontWeight: 700 }}>
              💊 HIZLI TAKVİYE EKLE:
            </small>
            <div className="fx-quickSuppRow">
              {[
                ['⚡ +5g Kreatin', 'Kreatin', 5],
                ['🥤 +30g Whey', 'Protein tozu', 30],
                ['💪 +5g BCAA', 'BCAA', 5]
              ].map(([label, name, grams]) => (
                <button
                  key={name}
                  type="button"
                  className="fx-btn fx-btn--ghost fx-btn--sm"
                  onClick={() => onAddSupplement({ name, grams })}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* İsteğe Bağlı Manuel Besin / Kalori Giriş Formu */}
          <div style={{ marginTop: 12 }}>
            <button
              type="button"
              className="fx-btn fx-btn--ghost fx-btn--sm"
              style={{ width: '100%', justifyContent: 'center' }}
              onClick={() => setShowManualForm((v) => !v)}
            >
              <Plus size={14} />{' '}
              {showManualForm ? '▲ Manuel Giriş Formunu Gizle' : '✍️ Özel Yemek / Kalori Elle Gir'}
            </button>

            {showManualForm && (
              <div className="animate-fade-in" style={{ marginTop: 12 }}>
                <div className="formGrid">
                  <label className="wide">
                    {t('nut.mealName')}
                    <input
                      value={mealName}
                      onChange={(e) => setMealName(e.target.value)}
                      placeholder="Örn: Izgara Tavuk & Pilav..."
                    />
                  </label>
                  <label>
                    {t('nut.calories')}
                    <input
                      type="number"
                      min="0"
                      value={calories}
                      onChange={(e) => setCalories(e.target.value)}
                      placeholder="450"
                    />
                  </label>
                  <label>
                    {t('nut.protein')}
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      value={protein}
                      onChange={(e) => setProtein(e.target.value)}
                      placeholder="40"
                    />
                  </label>
                  <label>
                    {t('nut.carbsG')}
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      value={carbs}
                      onChange={(e) => setCarbs(e.target.value)}
                      placeholder="45"
                    />
                  </label>
                  <label>
                    {t('nut.fatG')}
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      value={fat}
                      onChange={(e) => setFat(e.target.value)}
                      placeholder="8"
                    />
                  </label>
                </div>

                <div className="formActionButtons">
                  <button
                    type="button"
                    className="primary"
                    disabled={!mealName.trim()}
                    onClick={handleSubmitMeal}
                  >
                    <Plus size={16} /> {t('nut.saveMeal')}
                  </button>

                  {mealName.trim() && calories && protein && (
                    <button
                      type="button"
                      className="secondary"
                      onClick={() =>
                        saveFavorite({
                          name: mealName.trim(),
                          calories: Number(calories) || 0,
                          protein: Number(protein) || 0,
                          carbs: Number(carbs) || 0,
                          fat: Number(fat) || 0
                        })
                      }
                    >
                      <Bookmark size={15} /> {t('nut.addFav')}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </Panel>

        {/* 3. BUGÜN YEDİKLERİM & TAKVİYELERİM (TEK TEMİZ GÜNLÜK) */}
        <Panel title={`🍽️ Bugün Yediklerim (${todayMeals.length} Öğün)`} sub={`${totals.calories} kcal · ${totals.protein}g Protein alındı`}>
          {totalCalFromMacros > 0 && (
            <div className="macroSegmentContainer" style={{ marginBottom: 14 }}>
              <div className="macroSegmentBar">
                <span className="segPro" style={{ width: `${proPct}%` }} title={`Protein ${proPct}%`} />
                <span className="segCarb" style={{ width: `${carbPct}%` }} title={`Carbs ${carbPct}%`} />
                <span className="segFat" style={{ width: `${fatPct}%` }} title={`Fat ${fatPct}%`} />
              </div>
              <div className="macroSegmentLegend">
                <span><i style={{ background: '#7ee787' }} /> %{proPct} Protein</span>
                <span><i style={{ background: '#f0883e' }} /> %{carbPct} Karb</span>
                <span><i style={{ background: '#e3b341' }} /> %{fatPct} Yağ</span>
              </div>
            </div>
          )}

          <div className="history">
            {todayMeals.length ? (
              todayMeals.map((m) => (
                <div className="historyRow" key={m.id}>
                  <div>
                    <span className="mealCatBadge">{m.payload?.category || 'Öğün'}</span>
                    <b>{m.payload?.name}</b>
                    <small>
                      {m.payload?.calories} kcal · {m.payload?.protein}g P · {m.payload?.carbs || 0}g K · {m.payload?.fat || 0}g Y
                    </small>
                  </div>
                  <button
                    type="button"
                    className="danger"
                    onClick={() => onRemoveMeal(m.id)}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))
            ) : (
              <EmptyState
                icon={Utensils}
                title={t('nut.noMeals')}
                description={t('nut.noMealsDesc')}
              />
            )}

            {todaySupplements.map((s) => (
              <div className="historyRow" key={s.id}>
                <span>
                  <Pill size={14} style={{ marginRight: 6, verticalAlign: 'middle', color: '#10b981' }} />
                  <b>{s.payload?.name}: </b>
                  <span>{s.payload?.grams} g alındı</span>
                </span>
                <button
                  type="button"
                  className="danger"
                  onClick={() => onRemoveSupplement(s.id)}
                  title="Sil"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      {/* Ücretsiz Barkod Tarayıcı Modalı */}
      {showBarcodeScanner && (
        <BarcodeScannerModal
          onAddMeal={handleBarcodeMealAdd}
          onClose={() => setShowBarcodeScanner(false)}
        />
      )}
    </div>
  );
}
