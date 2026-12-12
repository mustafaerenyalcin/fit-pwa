import React, { useState } from 'react';
import { Utensils, Plus, Trash2, Search, Star, Bookmark, Copy, Scan } from 'lucide-react';
import { Card, Field, PageHead, Pills } from '../components/ui.jsx';
import MacroBars from '../components/MacroBars.jsx';
import EmptyState from '../components/EmptyState.jsx';
import BarcodeScannerModal from '../components/BarcodeScannerModal.jsx';
import NutritionPlanStudio from '../components/NutritionPlanStudio.jsx';
import { calculateFoodNutrition, searchFoods, searchOpenFoodFacts } from '../lib/foodDatabase.js';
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
  onRemoveSupplement,
  openBarcode = false,
  onBarcodeOpened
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

  // Kısayoldan "Barkod tara" ile gelindiyse tarayıcıyı hemen aç
  React.useEffect(() => {
    if (!openBarcode) return;
    setShowBarcodeScanner(true);
    onBarcodeOpened?.();
  }, [openBarcode, onBarcodeOpened]);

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

  const isSearching = searchQuery.trim().length >= 2 && !selectedFood;

  return (
    <div className="dz-stack">
      <PageHead title={t('nut.title')}>{t('nut.sub')}</PageHead>

      {yesterdayMeals.length > 0 && todayMeals.length === 0 && (
        <button type="button" className="dz-rowLink" onClick={copyYesterdayMeals}>
          <span>Dünkü {yesterdayMeals.length} öğünü bugüne kopyala</span>
          <Copy size={18} aria-hidden="true" />
        </button>
      )}

      <Card title="Bugün" subtitle={`${totals.calories} / ${target.calories || 2200} kcal`}>
        <MacroBars
          items={[
            ['Kalori', totals.calories, target.calories || 2200, 'kcal'],
            ['Protein', totals.protein, target.protein, 'g'],
            ['Karbonhidrat', totals.carbs, target.carbs, 'g'],
            ['Yağ', totals.fat, target.fat, 'g']
          ]}
        />
      </Card>

      <NutritionPlanStudio
        day={day}
        profile={profile}
        entries={entries}
        target={target}
        totals={totals}
        onAddMeal={onAddMeal}
        onRemoveMeal={onRemoveMeal}
      />

      <div className="dz-cols">
        <Card title="Öğün ekle" subtitle="Besin ara, barkod tara veya favorilerinden seç.">
          <Pills
            label="Öğün"
            value={mealCategory}
            onChange={setMealCategory}
            options={[
              ['Kahvaltı', t('nut.catBreakfast')],
              ['Öğle', t('nut.catLunch')],
              ['Akşam', t('nut.catDinner')],
              ['Ara Öğün', t('nut.catSnack')]
            ]}
          />

          <div className="dz-searchRow">
            <label className="dz-searchBox">
              <Search size={18} aria-hidden="true" />
              <input
                className="dz-input"
                type="search"
                placeholder={t('nut.searchPlaceholder')}
                aria-label="Besin ara"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSelectedFood(null);
                }}
              />
            </label>
            <button type="button" className="fx-btn fx-btn--ghost" onClick={() => setShowBarcodeScanner(true)}>
              <Scan size={18} aria-hidden="true" /> Barkod
            </button>
          </div>

          {isSearching && (
            <div aria-live="polite">
              <ul className="dz-rows dz-searchResults">
                {filteredFoods.slice(0, 14).map((food) => (
                  <li key={food.id}>
                    <button type="button" className="dz-row" onClick={() => handleSelectFoodFromDb(food)}>
                      <span className="dz-rowText">
                        <b>{food.name}</b>
                        <small>
                          {food.portionDesc} · 100 g: {food.per100g.calories} kcal, {food.per100g.protein} g protein
                          {food.source ? ` · ${food.source}` : ''}
                        </small>
                      </span>
                      <Plus size={18} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
              {onlineLoading && <p className="dz-footnote">Paketli ürünlerde aranıyor (Open Food Facts)…</p>}
              {!onlineLoading && filteredFoods.length === 0 && (
                <p className="dz-footnote">Sonuç yok. Değerleri elle girebilir veya barkodu tarayabilirsin.</p>
              )}
            </div>
          )}

          {selectedFood && (
            <div className="dz-panel">
              <b className="dz-h4">{selectedFood.name}</b>
              <Pills
                label="Porsiyon"
                value={customGram}
                onChange={handleGramsChange}
                options={[...new Set([Number(selectedFood.defaultGram) || 100, 50, 100, 150, 200, 250])].map((g) => [g, `${g} g`])}
              />
              <Field label="Gram">
                <input
                  className="dz-input"
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max="2000"
                  value={customGram || ''}
                  onChange={(e) => handleGramsChange(Number(e.target.value) || 0)}
                />
              </Field>
              <button type="button" className="fx-btn fx-btn--primary fx-btn--block" disabled={!customGram} onClick={handleSubmitMeal}>
                Ekle · {calories} kcal, {protein} g protein
              </button>
            </div>
          )}

          {favorites.length > 0 && (
            <div>
              <h4 className="dz-h4">Favoriler</h4>
              <ul className="dz-rows">
                {favorites.map((fav, i) => (
                  <li key={`${fav.name}-${i}`} className="dz-row">
                    <span className="dz-rowText">
                      <b>{fav.name}</b>
                      <small>
                        {fav.calories} kcal · {fav.protein} g protein
                      </small>
                    </span>
                    <button
                      type="button"
                      className="dz-iconBtn"
                      onClick={() => removeFavorite(i)}
                      aria-label={`${fav.name} favorisini kaldır`}
                    >
                      <Star size={18} fill="currentColor" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="fx-btn fx-btn--ghost"
                      onClick={() => addFavoriteToToday(fav)}
                      aria-label={`${fav.name} ekle`}
                    >
                      Ekle
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="dz-stack dz-stack--tight">
            <h4 className="dz-h4">Takviye</h4>
            <div className="dz-pills">
              {[
                ['Kreatin 5 g', 'Kreatin', 5],
                ['Whey 30 g', 'Protein tozu', 30],
                ['BCAA 5 g', 'BCAA', 5]
              ].map(([label, name, grams]) => (
                <button key={name} type="button" className="dz-pill" onClick={() => onAddSupplement({ name, grams })}>
                  <Plus size={16} aria-hidden="true" /> {label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            className="dz-rowLink"
            aria-expanded={showManualForm}
            onClick={() => setShowManualForm((v) => !v)}
          >
            <span>Değerleri elle gir</span>
            <Plus size={18} aria-hidden="true" />
          </button>

          {showManualForm && (
            <form
              className="dz-formGrid"
              onSubmit={(e) => {
                e.preventDefault();
                handleSubmitMeal();
              }}
            >
              <Field label={t('nut.mealName')} wide>
                <input
                  className="dz-input"
                  value={mealName}
                  onChange={(e) => setMealName(e.target.value)}
                  placeholder="Örn: Izgara tavuk ve pilav"
                />
              </Field>
              {[
                [t('nut.calories'), calories, setCalories, '450'],
                [t('nut.protein'), protein, setProtein, '40'],
                [t('nut.carbsG'), carbs, setCarbs, '45'],
                [t('nut.fatG'), fat, setFat, '8']
              ].map(([label, value, setValue, placeholder]) => (
                <Field key={label} label={label}>
                  <input
                    className="dz-input"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                    placeholder={placeholder}
                  />
                </Field>
              ))}
              <div className="dz-btnRow dz-field--wide">
                <button
                  type="button"
                  className="fx-btn fx-btn--ghost"
                  disabled={!mealName.trim() || !calories}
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
                  <Bookmark size={16} aria-hidden="true" /> {t('nut.addFav')}
                </button>
                <button type="submit" className="fx-btn fx-btn--primary" disabled={!mealName.trim()}>
                  {t('nut.saveMeal')}
                </button>
              </div>
            </form>
          )}
        </Card>

        <Card title="Bugün yediklerim" subtitle={todayMeals.length ? `${todayMeals.length} kayıt · ${totals.calories} kcal` : undefined}>
          {todayMeals.length === 0 && (
            <EmptyState icon={Utensils} title={t('nut.noMeals')} description={t('nut.noMealsDesc')} />
          )}
          {(todayMeals.length > 0 || todaySupplements.length > 0) && (
            <ul className="dz-rows">
              {todayMeals.map((m) => (
                <li className="dz-row" key={m.id}>
                  <span className="dz-rowText">
                    <b>{m.payload?.name}</b>
                    <small>
                      {m.payload?.category || 'Öğün'} · {m.payload?.calories} kcal · {m.payload?.protein} g protein ·{' '}
                      {m.payload?.carbs || 0} g karb · {m.payload?.fat || 0} g yağ
                    </small>
                  </span>
                  <button
                    type="button"
                    className="dz-iconBtn"
                    onClick={() => onRemoveMeal(m.id)}
                    aria-label={`${m.payload?.name || 'Öğün'} kaydını sil`}
                  >
                    <Trash2 size={18} aria-hidden="true" />
                  </button>
                </li>
              ))}
              {todaySupplements.map((s) => (
                <li className="dz-row" key={s.id}>
                  <span className="dz-rowText">
                    <b>{s.payload?.name}</b>
                    <small>Takviye · {s.payload?.grams} g</small>
                  </span>
                  <button
                    type="button"
                    className="dz-iconBtn"
                    onClick={() => onRemoveSupplement(s.id)}
                    aria-label={`${s.payload?.name || 'Takviye'} kaydını sil`}
                  >
                    <Trash2 size={18} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {showBarcodeScanner && (
        <BarcodeScannerModal onAddMeal={handleBarcodeMealAdd} onClose={() => setShowBarcodeScanner(false)} />
      )}
    </div>
  );
}
