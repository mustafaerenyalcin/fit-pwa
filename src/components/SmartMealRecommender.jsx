import React, { useMemo } from 'react';
import { Card } from './ui.jsx';

const TURKISH_COMBOS = [
  {
    name: '150g Tavuk Göğsü + 1 Kase Süzme Yoğurt',
    desc: 'yüksek protein, düşük kalori',
    calories: 380,
    protein: 58,
    carbs: 10,
    fat: 9,
    category: 'Akşam'
  },
  {
    name: '3 Yumurta Menemen + 100g Lor Peyniri',
    desc: 'hızlı ve ekonomik',
    calories: 390,
    protein: 36,
    carbs: 8,
    fat: 22,
    category: 'Kahvaltı'
  },
  {
    name: '1 Kase Mercimek Çorbası + 150g Izgara Köfte',
    desc: 'doyurucu',
    calories: 520,
    protein: 44,
    carbs: 32,
    fat: 22,
    category: 'Akşam'
  },
  {
    name: '160g Ton Balıklı Salata + 2 Dilim Tam Buğday',
    desc: 'pişirmeden hazır',
    calories: 410,
    protein: 42,
    carbs: 30,
    fat: 11,
    category: 'Öğle'
  },
  {
    name: '200g Süzme Yoğurt + 1 Ölçek Whey / 30g Yulaf',
    desc: 'antrenman sonrası için pratik',
    calories: 310,
    protein: 38,
    carbs: 26,
    fat: 5,
    category: 'Ara Öğün'
  },
  {
    name: '100g Lor Peyniri + 1 Avuç Çiğ Badem',
    desc: 'hafif gece atıştırması',
    calories: 240,
    protein: 22,
    carbs: 5,
    fat: 14,
    category: 'Ara Öğün'
  }
];

/**
 * Kullanıcının kalan protein ve kalori hedefine göre en uygun 3 Türk mutfağı kombinasyonunu
 * sıralar ve tek dokunuşla öğün olarak kaydeder.
 */
export default function SmartMealRecommender({ totals, target, targetCalories = 2200, onAddMeal }) {
  const remProtein = Math.max(0, (target?.protein || 130) - (totals?.protein || 0));
  const remCalories = Math.max(0, targetCalories - (totals?.calories || 0));

  const suggestions = useMemo(() => {
    if (remProtein <= 5) return [];
    return [...TURKISH_COMBOS]
      .sort((a, b) => {
        const diffA = Math.abs(remProtein - a.protein) + Math.max(0, a.calories - remCalories) * 0.2;
        const diffB = Math.abs(remProtein - b.protein) + Math.max(0, b.calories - remCalories) * 0.2;
        return diffA - diffB;
      })
      .slice(0, 3);
  }, [remProtein, remCalories]);

  if (remProtein <= 5) {
    return (
      <p className="dz-msg dz-msg--up">
        Protein hedefin tamam: bugün {totals.protein} g aldın.
      </p>
    );
  }

  return (
    <Card title="Kalan proteini tamamla" subtitle={`Hedefine ${remProtein} g protein ve ${remCalories} kcal kaldı.`}>
      <ul className="dz-rows">
        {suggestions.map((item) => (
          <li key={item.name} className="dz-row">
            <span className="dz-rowText">
              <b>{item.name}</b>
              <small>
                {item.protein} g protein · {item.calories} kcal · {item.desc}
              </small>
            </span>
            <button
              type="button"
              className="fx-btn fx-btn--ghost"
              aria-label={`${item.name} ekle`}
              onClick={() =>
                onAddMeal({
                  category: item.category,
                  name: item.name,
                  calories: item.calories,
                  protein: item.protein,
                  carbs: item.carbs,
                  fat: item.fat,
                  source: 'smart-combo'
                })
              }
            >
              Ekle
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
