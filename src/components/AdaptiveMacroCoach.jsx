import React, { useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { Card, Tiles } from './ui.jsx';
import { estimateAdaptiveTdee } from '../lib/calculations.js';

const SHOPPING_ITEMS = [
  { id: 'yumurta', label: '30 yumurta', cat: 'Protein' },
  { id: 'tavuk', label: '1,5 kg tavuk göğsü', cat: 'Protein' },
  { id: 'suzme', label: '1 kg süzme yoğurt', cat: 'Protein' },
  { id: 'lor', label: '500 g lor peyniri', cat: 'Protein' },
  { id: 'ton', label: '3 kutu ton balığı', cat: 'Protein' },
  { id: 'kiyma', label: '500 g az yağlı dana kıyma', cat: 'Protein' },
  { id: 'yulaf', label: '500 g yulaf ezmesi', cat: 'Karbonhidrat' },
  { id: 'bulgur', label: '1 kg bulgur veya pirinç', cat: 'Karbonhidrat' },
  { id: 'bakliyat', label: 'Mercimek, nohut veya fasulye', cat: 'Karbonhidrat' },
  { id: 'muz', label: 'Muz ve mevsim meyvesi', cat: 'Karbonhidrat' },
  { id: 'kuruyemis', label: 'Çiğ badem, ceviz veya fıstık ezmesi', cat: 'Yağ ve sebze' },
  { id: 'yesillik', label: 'Yeşillik, limon, zeytinyağı', cat: 'Yağ ve sebze' }
];

export default function AdaptiveMacroCoach({ profile, entries, target, onDecision }) {
  const [checkedItems, setCheckedItems] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('fit-shopping-checked')) || [];
    } catch {
      return [];
    }
  });

  const toggleShopItem = (id) => {
    const next = checkedItems.includes(id)
      ? checkedItems.filter((x) => x !== id)
      : [...checkedItems, id];
    setCheckedItems(next);
    try {
      localStorage.setItem('fit-shopping-checked', JSON.stringify(next));
    } catch {}
  };

  const adaptive = useMemo(
    () => estimateAdaptiveTdee({ profile, meals: entries.meal, weights: entries.weight }),
    [profile, entries.meal, entries.weight]
  );

  const categories = [...new Set(SHOPPING_ITEMS.map((i) => i.cat))];

  return (
    <>
      <Card
        title="Günlük enerji ihtiyacın"
        subtitle={
          adaptive.calibrated
            ? `Son ${adaptive.spanDays} gündeki kilo değişiminden ve ${adaptive.loggedDays} günlük kalori kaydından hesaplandı.`
            : 'Şimdilik formülle hesaplandı. En az 4 gün öğün kaydı ve bir hafta arayla 2 tartı girersen kendi verinle güncellenir.'
        }
      >
        <Tiles
          items={[
            ['Yaktığın', `${adaptive.tdee} kcal`, adaptive.calibrated ? 'kendi verinle' : 'formülle'],
            ['Hedefin', `${adaptive.target} kcal`, `${target.protein} g protein`],
            ['Aldığın ortalama', adaptive.avgIntake ? `${adaptive.avgIntake} kcal` : '–', `${adaptive.loggedDays} gün kayıt`]
          ]}
        />
        {Number(profile.calorieAdjust) ? (
          <div className="dz-stack dz-stack--tight">
            <p className="dz-sub">
              Hedefin, Günün kararı ile {profile.calorieAdjust > 0 ? '+' : ''}{profile.calorieAdjust} kcal değiştirildi.
            </p>
            <button type="button" className="dz-linkBtn" onClick={() => onDecision({ type: 'calories', calorieAdjust: 0 })}>
              Formüldeki hedefe dön
            </button>
          </div>
        ) : null}
      </Card>

      <Card
        title="Alışveriş listesi"
        subtitle="Bir haftalık temel, yüksek proteinli alışveriş."
        action={
          checkedItems.length > 0 && (
            <button
              type="button"
              className="dz-linkBtn"
              onClick={() => {
                setCheckedItems([]);
                localStorage.removeItem('fit-shopping-checked');
              }}
            >
              İşaretleri temizle
            </button>
          )
        }
      >
        {categories.map((cat) => (
          <div key={cat}>
            <h4 className="dz-h4">{cat}</h4>
            <ul className="dz-rows">
              {SHOPPING_ITEMS.filter((i) => i.cat === cat).map((item) => {
                const done = checkedItems.includes(item.id);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={done}
                      className="dz-row dz-checkRow"
                      onClick={() => toggleShopItem(item.id)}
                    >
                      <span className="dz-check" aria-hidden="true">{done && <Check size={16} />}</span>
                      <span>{item.label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </Card>
    </>
  );
}
