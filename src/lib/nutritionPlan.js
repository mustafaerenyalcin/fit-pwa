/**
 * Kişisel Öneri Beslenme Programı & Beslenme Takibi Motoru
 * Kullanıcının profil (boy, kilo, yaş, cinsiyet, hedef) bilgileri ile
 * Beslenme sekmesinde belirttiği özel istek/kısıtlamaları birleştirip
 * makro hedeflerine uygun Türk mutfağı odaklı günlük program üretir,
 * günlük/haftalık uyumu takip eder ve Gym Buddy Squad ile paylaşır.
 */

import {
  calculateBMR,
  calculateBMI,
  calculateCalories,
  calculateTDEE,
  formatDate,
  targets,
  today
} from './calculations.js';
import { callAI } from './api.js';
import { getSetting, setSetting } from './store.js';
import { scheduleSync } from './supabase.js';

export const NUTRITION_STYLES = [
  { id: 'turkish', label: 'Türk Sporcu Mutfağı', desc: 'Yumurta, tavuk, yoğurt, bulgur, bakliyat' },
  { id: 'economic', label: 'Ekonomik & Öğrenci', desc: 'Bütçe dostu yüksek protein' },
  { id: 'quick', label: 'Hızlı & Pratik (10 dk)', desc: 'Az pişirmeli, çalışan/yoğun günler' },
  { id: 'high_carb', label: 'Yüksek Enerji (Bulk)', desc: 'Antrenman performansına güçlü karb' },
  { id: 'low_carb', label: 'Düşük Karb & Ödem Atıcı', desc: 'Daha düşük karbonhidrat, tok tutan yağ/protein' },
  { id: 'vegetarian', label: 'Vejetaryen (Et Yok)', desc: 'Yumurta, süt ürünleri, bakliyat, yulaf' }
];

export const EXCLUSION_CHIPS = [
  'Yumurta yok',
  'Tavuk yok',
  'Balık yok',
  'Süt ürünü yok',
  'Yulaf yok',
  'Et yok',
  'Ekmek yok',
  'Protein tozu yok'
];

const GOAL_LABELS = {
  cut: 'Yağ Yakımı & Definasyon',
  gain: 'Temiz Kas Artışı (Lean Bulk)',
  recomp: 'Kas & Yağ Kontrolü (Recomp)',
  strength: 'Güç & Performans'
};

const GOAL_CAL_ADJUST = {
  cut: -400,
  gain: 350,
  recomp: 0,
  strength: 200
};

/**
 * Profil verisinden (boy, kilo, yaş, cinsiyet, aktivite, hedef) günlük kalori ve makro hedeflerini çözer.
 */
export function resolveNutritionBiometrics(profile = {}) {
  const height = Number(profile.height) || 178;
  const weight = Number(profile.weight) || 77;
  const age = Number(profile.age) || 26;
  const sex = profile.sex === 'female' ? 'female' : 'male';
  const goal = GOAL_LABELS[profile.goal] ? profile.goal : 'recomp';

  const normalizedProfile = { ...profile, height, weight, age, sex, goal };
  const bmr = calculateBMR(normalizedProfile) || Math.round(10 * weight + 6.25 * height - 5 * age + (sex === 'female' ? -161 : 5));
  const tdee = calculateTDEE(normalizedProfile) || Math.round(bmr * 1.55);

  const calcCals = calculateCalories(normalizedProfile);
  const calories =
    goal === 'strength'
      ? Math.max(1400, Math.round(tdee + GOAL_CAL_ADJUST.strength))
      : calcCals || Math.max(1200, Math.round(tdee + (GOAL_CAL_ADJUST[goal] || 0)));

  const baseTargets = targets(normalizedProfile);
  const proteinMultiplier = goal === 'cut' ? 2.0 : goal === 'gain' ? 1.9 : 1.8;
  const protein = Math.max(baseTargets.protein, Math.round(weight * proteinMultiplier));
  const fat = Math.max(40, baseTargets.fat);
  const carbs = Math.max(50, Math.round((calories - (protein * 4 + fat * 9)) / 4));
  const bmi = calculateBMI(weight, height);

  return {
    name: profile.name || 'Sporcu',
    height,
    weight,
    targetWeight: Number(profile.targetWeight) || null,
    age,
    sex,
    goal,
    goalLabel: GOAL_LABELS[goal],
    bmi: bmi.bmi,
    bmr,
    tdee,
    calories,
    protein,
    carbs,
    fat,
    water: baseTargets.water || Math.round(weight * 35)
  };
}

/**
 * Serbest metin isteği ve seçili kısıtlama çiplerinden beslenme kurallarını çıkarır.
 */
export function parsePreferenceConstraints(preferenceText = '', selectedExclusions = [], style = 'turkish') {
  const text = `${preferenceText || ''} ${(selectedExclusions || []).join(' ')}`.toLocaleLowerCase('tr-TR');

  const noEggs = /yumurta\s*(yok|olmasın|yemem|sevmem|hariç)|yumurtasız|no\s*egg/.test(text);
  const noChicken = /tavuk\s*(yok|olmasın|yemem|sevmem|hariç)|tavuksuz|no\s*chicken/.test(text);
  const noFish = /(balık|ton|somon)\s*(yok|olmasın|yemem|sevmem|hariç)|balıksız|no\s*fish/.test(text);
  const noDairy = /(süt|yoğurt|peynir|lor|laktoz|süt\s*ürünü)\s*(yok|olmasın|yemem|sevmem|hariç)|laktozsuz|no\s*dairy/.test(text);
  const noOats = /yulaf\s*(yok|olmasın|yemem|sevmem|hariç)|yulafsız|no\s*oat/.test(text);
  const noMeat =
    style === 'vegetarian' ||
    /(et\s*yok|etsiz|vejetaryen|vegetarian|kırmızı\s*et\s*yok|et\s*yemem)/.test(text);
  const noRice = /pirinç\s*(yok|olmasın|yemem|sevmem|hariç)|pirinçsiz/.test(text);
  const noBread = /(ekmek|tost|gluten)\s*(yok|olmasın|yemem|sevmem|hariç)|ekmeksiz|glutensiz/.test(text);
  const noSupplement = /(protein\s*tozu|whey|takviye|supplement)\s*(yok|olmasın|kullanmıyorum|sevmem|hariç)|tozsuz/.test(text);
  const noNuts = /(kuruyemiş|badem|ceviz|fıstık)\s*(yok|olmasın|yemem|sevmem|alerji|hariç)/.test(text);

  return {
    noEggs,
    noChicken,
    noFish,
    noDairy,
    noOats,
    noMeat,
    noRice,
    noBread,
    noSupplement,
    noNuts,
    wantEconomic: style === 'economic' || /ekonomik|ucuz|bütçe|öğrenci/.test(text),
    wantQuick: style === 'quick' || /hızlı|pratik|pişirme\s*yok|vaktim\s*yok|kolay/.test(text),
    wantSweet: /tatlı|canım\s*tatlı|meyve|pankek/.test(text),
    wantHomeCooked: /ev\s*yemeği|sulu|bakliyat|mercimek|fasulye|nohut|köfte|çorba/.test(text),
    wantFasting: /oruc|oruç|16:8|fasting|2\s*öğün/.test(text),
    prefersChicken: /tavuk/.test(text) && !noChicken,
    prefersFish: /(balık|somon|ton)/.test(text) && !noFish,
    prefersBeef: /(dana|kıyma|biftek|köfte|kırmızı\s*et)/.test(text) && !noMeat,
    prefersPasta: /makarna/.test(text),
    prefersMenemen: /menemen/.test(text) && !noEggs,
    prefersPancake: /pankek/.test(text) && !noEggs && !noOats,
    prefersSoup: /çorba|mercimek/.test(text),
    prefersOats: /yulaf/.test(text) && !noOats,
    prefersYogurt: /yoğurt|lor/.test(text) && !noDairy
  };
}

/**
 * Türk mutfağına uygun öğün şablon havuzu.
 * Her öğün besin alerjen/kısıtlama bayrakları ve baz makro değerleriyle tanımlıdır.
 */
const MEAL_TEMPLATES = {
  Kahvaltı: [
    {
      id: 'bf_egg_oat',
      title: 'Haşlanmış Yumurta & Sütlü Yulaf Kasesi',
      items: ['3 Haşlanmış Yumurta', '60g Yulaf Ezmesi', '1 Orta Muz', '50g Lor Peyniri'],
      calories: 560,
      protein: 37,
      carbs: 62,
      fat: 17,
      prepNote: 'Yumurtalar haşlanırken yulafı sıcak su/süt ve muzla 3 dakikada hazırla.',
      hasEggs: true,
      hasDairy: true,
      hasOats: true,
      tags: ['turkish', 'economic', 'high_carb']
    },
    {
      id: 'bf_menemen_bread',
      title: 'Menemen & Beyaz Peynirli Tam Buğday Tabağı',
      items: ['3 Yumurtalı Az Yağlı Menemen', '50g Klasik Beyaz Peynir', '2 Dilim Tam Buğday Ekmeği', 'Yeşillik & Zeytin'],
      calories: 530,
      protein: 31,
      carbs: 36,
      fat: 27,
      prepNote: 'Domates-biberi az zeytinyağında çevirip yumurtaları ekle; tok tutan klasik kahvaltı.',
      hasEggs: true,
      hasDairy: true,
      tags: ['turkish', 'home', 'low_carb', 'menemen'],
      hasBread: true
    },
    {
      id: 'bf_no_egg_yogurt',
      title: 'Süzme Yoğurt, Lor Peyniri & Yulaf Kasesi',
      items: ['200g Süzme Yoğurt', '100g Lor Peyniri', '60g Yulaf Ezmesi', '20g Çiğ Badem & Tarçın'],
      calories: 525,
      protein: 41,
      carbs: 50,
      fat: 17,
      prepNote: 'Pişirme gerektirmez; tüm malzemeleri kasede karıştırıp 2 dakikada tüket.',
      hasDairy: true,
      hasOats: true,
      hasNuts: true,
      tags: ['quick', 'economic', 'vegetarian', 'sweet']
    },
    {
      id: 'bf_no_egg_no_oats_toast',
      title: 'Kaşarlı & Lorlu Tam Buğday Tost + Ayran',
      items: ['3 Dilim Tam Buğday Ekmeği', '80g Lor + 40g Taze Kaşar', '300ml Ayran / Kefir', 'Domates & Salatalık'],
      calories: 510,
      protein: 34,
      carbs: 48,
      fat: 18,
      prepNote: 'Yumurta ve yulaf istemeyenler için 5 dakikalık pratik tost tabağı.',
      hasDairy: true,
      hasBread: true,
      tags: ['quick', 'turkish', 'vegetarian']
    },
    {
      id: 'bf_dairy_free_egg_avocado',
      title: 'Süt Ürünsüz 4 Yumurtalı Omlet & Patates/Ekmek',
      items: ['4 Yumurta (2 Tam + 2 Ak)', '2 Dilim Tam Buğday Ekmeği', '10g Zeytinyağı', '150g Söğüş Salata & 1 Muz'],
      calories: 515,
      protein: 32,
      carbs: 52,
      fat: 19,
      prepNote: 'Tamamen süt ürünsüz ve laktozsuz temiz kahvaltı.',
      hasEggs: true,
      hasBread: true,
      tags: ['turkish', 'low_carb']
    },
    {
      id: 'bf_vegan_bowl',
      title: 'Fıstık Ezmeli Yulaf & Soya/Bitkisel Protein Kasesi',
      items: ['80g Yulaf Ezmesi', '30g Fıstık Ezmesi', '1 Ölçek Bitkisel/Whey Protein', '1 Muz & 20g Ceviz'],
      calories: 575,
      protein: 36,
      carbs: 66,
      fat: 20,
      prepNote: 'Yumurta ve süt ürünü içermeyen enerji dolu kahvaltı.',
      hasOats: true,
      hasNuts: true,
      hasSupplement: true,
      tags: ['quick', 'vegetarian', 'sweet', 'high_carb']
    },
    {
      id: 'bf_pancake',
      title: 'Muzlu Yulaflı Protein Pankek',
      items: ['3 Yumurta', '60g Yulaf Ezmesi', '1 Muz', '100g Süzme Yoğurt (üzerine)'],
      calories: 560,
      protein: 34,
      carbs: 64,
      fat: 18,
      prepNote: 'Blenderdan geçirip tavada 4 dakikada pişir; tatlı krizini önler.',
      hasEggs: true,
      hasOats: true,
      hasDairy: true,
      tags: ['sweet', 'high_carb', 'vegetarian', 'pancake']
    },
    {
      id: 'bf_potato_olive_clean',
      title: 'Fırın Patates, Mercimek Köftesi & Badem Tabağı',
      items: ['250g Haşlanmış/Fırın Patates', '180g Ev Yapımı Mercimek Köftesi', '25g Çiğ Badem & Yeşillik'],
      calories: 520,
      protein: 24,
      carbs: 72,
      fat: 15,
      prepNote: 'Yumurtasız, sütsüz ve yulafsız bitkisel kahvaltı seçeneği.',
      hasNuts: true,
      tags: ['vegetarian', 'economic']
    }
  ],

  Öğle: [
    {
      id: 'lu_chicken_rice',
      title: 'Izgara Tavuk Göğsü & Bulgur/Pirinç Pilavı',
      items: ['180g Tavuk Göğsü (Izgara)', '180g Bulgur veya Pirinç Pilavı', '200g Ev Yoğurdu', 'Mevsim Salata'],
      calories: 690,
      protein: 65,
      carbs: 65,
      fat: 16,
      prepNote: 'Klasik yüksek biyoyararlanımlı sporcu öğünü; bulgur ile uzun süreli tokluk.',
      hasChicken: true,
      hasDairy: true,
      tags: ['turkish', 'economic', 'high_carb', 'chicken']
    },
    {
      id: 'lu_chicken_pasta_dairyfree',
      title: 'Süt Ürünsüz Tavuklu Makarna & Zeytinyağlı Salata',
      items: ['180g Tavuk Göğsü', '200g Pişmiş Makarna', '10g Zeytinyağı & Domates Sos', 'Bol Yeşillik'],
      calories: 695,
      protein: 64,
      carbs: 66,
      fat: 17,
      prepNote: 'Süt ürünü olmadan yüksek protein ve performans karbonhidratı.',
      hasChicken: true,
      tags: ['turkish', 'high_carb', 'pasta', 'chicken']
    },
    {
      id: 'lu_tuna_salad',
      title: 'Ton Balıklı Protein Salatası & Tam Buğday',
      items: ['160g Süzülmüş Ton Balığı', '2 Dilim Tam Buğday Ekmeği', '150g Haşlanmış Nohut/Mısır', '10g Zeytinyağı & Limon'],
      calories: 590,
      protein: 52,
      carbs: 54,
      fat: 16,
      prepNote: 'Pişirme yok! 3 dakikada hazırlanır, iş/okul çantası için ideal.',
      hasFish: true,
      hasBread: true,
      tags: ['quick', 'turkish', 'fish']
    },
    {
      id: 'lu_kofte_bulgur',
      title: 'Izgara Kasap Köfte & Bulgur Pilavı + Ayran',
      items: ['180g Izgara Dana Köfte', '150g Bulgur Pilavı', '300ml Ayran', 'Köz Biber & Salata'],
      calories: 710,
      protein: 53,
      carbs: 55,
      fat: 29,
      prepNote: 'Tavuk istemeyenler için demir ve kreatin açısından zengin kırmızı et öğünü.',
      hasMeat: true,
      hasDairy: true,
      tags: ['turkish', 'home', 'beef']
    },
    {
      id: 'lu_lentil_chickpea_yogurt',
      title: 'Nohut / Kuru Fasulye & Bulgur + Süzme Yoğurt',
      items: ['250g Nohut veya Kuru Fasulye Yemeği', '150g Bulgur Pilavı', '200g Süzme Yoğurt'],
      calories: 660,
      protein: 38,
      carbs: 92,
      fat: 14,
      prepNote: 'Tam amino asit profili için baklagil + tahıl + yoğurt üçlüsü.',
      hasDairy: true,
      tags: ['vegetarian', 'economic', 'home']
    },
    {
      id: 'lu_veg_dairyfree_beans',
      title: 'Kırmızı Mercimek Yemeği, Bulgur & Ceviz Salatası',
      items: ['300g Koyu Mercimek Yemeği', '150g Bulgur Pilavı', '25g Ceviz İçi', 'Roka & Limon Salata'],
      calories: 660,
      protein: 32,
      carbs: 88,
      fat: 20,
      prepNote: 'Et ve süt ürünü olmadan yüksek lif ve bitkisel protein.',
      tags: ['vegetarian', 'economic', 'home']
    },
    {
      id: 'lu_beef_potato_dairyfree',
      title: 'Izgara Dana Bonfile & Fırın Patates',
      items: ['180g Dana Bonfile', '250g Fırın Patates', '10g Zeytinyağı', 'Buharda Sebze'],
      calories: 660,
      protein: 55,
      carbs: 52,
      fat: 24,
      prepNote: 'Tavuk ve süt ürünü içermeyen temiz kas kütlesi öğünü.',
      hasMeat: true,
      tags: ['turkish', 'beef', 'low_carb']
    }
  ],

  Akşam: [
    {
      id: 'di_salmon_potato',
      title: 'Fırın Somon & Haşlanmış Patates + Yeşil Salata',
      items: ['170g Fırın Somon', '200g Haşlanmış/Fırın Patates', 'Bol Roka-Limon Salatası'],
      calories: 560,
      protein: 42,
      carbs: 42,
      fat: 23,
      prepNote: 'Omega-3 yağ asitleri ile gece kas toparlanmasını ve eklem sağlığını destekler.',
      hasFish: true,
      tags: ['turkish', 'low_carb', 'fish']
    },
    {
      id: 'di_chicken_soup_salad',
      title: 'Mercimek Çorbası & Izgara Tavuklu Yeşil Salata',
      items: ['1 Kase (250ml) Mercimek Çorbası', '160g Izgara Tavuk Göğsü', '10g Zeytinyağlı Yeşil Salata'],
      calories: 515,
      protein: 57,
      carbs: 28,
      fat: 18,
      prepNote: 'Akşam sindirimi hafif tutar, yüksek proteinle gece boyu kas onarımı sağlar.',
      hasChicken: true,
      tags: ['turkish', 'home', 'low_carb', 'chicken']
    },
    {
      id: 'di_minced_beef_eggplant',
      title: 'Az Yağlı Kıymalı Sebze Sote & Yoğurt',
      items: ['180g Az Yağlı Dana Kıyma', '250g Kabak/Biber/Domates Sote', '150g Ev Yoğurdu', '1 Dilim Tam Buğday Ekmeği'],
      calories: 590,
      protein: 52,
      carbs: 28,
      fat: 28,
      prepNote: 'Geleneksel ev yemeği formunda düşük karbonhidratlı doyurucu akşam öğünü.',
      hasMeat: true,
      hasDairy: true,
      tags: ['turkish', 'home', 'low_carb', 'beef']
    },
    {
      id: 'di_minced_egg_pan',
      title: 'Kıymalı Yumurta Tavası & Söğüş Salata',
      items: ['150g Dana Kıyma + 2 Yumurta', '2 Dilim Tam Buğday Ekmeği', '150g Söğüş Domates & Salatalık'],
      calories: 580,
      protein: 51,
      carbs: 32,
      fat: 27,
      prepNote: '10 dakikada tek tavada pişen pratik ve yüksek proteinli akşam.',
      hasMeat: true,
      hasEggs: true,
      tags: ['quick', 'turkish', 'economic', 'beef']
    },
    {
      id: 'di_veg_lor_salad',
      title: 'Lor Peynirli & Nohutlu Akdeniz Salatası + Mercimek Çorbası',
      items: ['150g Lor Peyniri', '150g Haşlanmış Nohut', '250ml Mercimek Çorbası', '10g Zeytinyağı & Yeşillik'],
      calories: 560,
      protein: 40,
      carbs: 55,
      fat: 18,
      prepNote: 'Et ve balık olmadan doyurucu, kazein ağırlıklı akşam öğünü.',
      hasDairy: true,
      tags: ['vegetarian', 'economic', 'quick']
    },
    {
      id: 'di_veg_lentil_tofu_salad',
      title: 'Mercimek Çorbası, Haşlanmış Fasulye & Bademli Salata',
      items: ['300ml Mercimek Çorbası', '200g Haşlanmış Kuru Fasulye/Barbunya', '25g Çiğ Badem & Zeytinyağlı Salata'],
      calories: 550,
      protein: 29,
      carbs: 62,
      fat: 18,
      prepNote: 'Tamamen süt ürünsüz ve etsiz bitkisel akşam yemeği.',
      tags: ['vegetarian', 'economic', 'home']
    }
  ],

  'Ara Öğün': [
    {
      id: 'sn_yogurt_banana_almonds',
      title: 'Süzme Yoğurt, Muz & Çiğ Badem',
      items: ['200g Süzme Yoğurt', '1 Küçük Muz', '15g Çiğ Badem'],
      calories: 365,
      protein: 23,
      carbs: 35,
      fat: 15,
      prepNote: 'Antrenman öncesi/sonrası hem enerji hem temiz protein.',
      hasDairy: true,
      hasNuts: true,
      tags: ['quick', 'turkish', 'vegetarian', 'sweet']
    },
    {
      id: 'sn_whey_apple',
      title: 'Whey Protein Shake & Elma/Muz',
      items: ['1 Ölçek (30g) Whey Protein', '1 Orta Elma veya Muz', '15g Badem'],
      calories: 290,
      protein: 27,
      carbs: 26,
      fat: 8,
      prepNote: '2 dakikada hazırlanır; düşük kalorili saf protein desteği.',
      hasDairy: true,
      hasSupplement: true,
      hasNuts: true,
      tags: ['quick', 'low_carb']
    },
    {
      id: 'sn_pb_toast',
      title: 'Fıstık Ezmeli Muz & Pirinç/Karabuğday Patlağı',
      items: ['20g Doğal Fıstık Ezmesi', '3 Adet Pirinç/Karabuğday Patlağı', '1 Muz'],
      calories: 330,
      protein: 10,
      carbs: 50,
      fat: 11,
      prepNote: 'Süt ürünü ve yumurta içermeyen antrenman öncesi hızlı yakıt.',
      hasNuts: true,
      tags: ['quick', 'vegetarian', 'sweet', 'high_carb']
    },
    {
      id: 'sn_lor_walnut',
      title: 'Lor Peyniri & Ceviz İçi',
      items: ['120g Lor Peyniri', '20g Ceviz İçi', 'Domates / Salatalık'],
      calories: 255,
      protein: 23,
      carbs: 6,
      fat: 15,
      prepNote: 'Düşük karbonhidratlı ve ekonomik gece kazein ara öğünü.',
      hasDairy: true,
      hasNuts: true,
      tags: ['economic', 'quick', 'low_carb', 'vegetarian']
    },
    {
      id: 'sn_nuts_fruit_clean',
      title: 'Kavrulmamış Badem, Ceviz & Kuru/Taze Meyve',
      items: ['30g Çiğ Badem & Ceviz', '1 Orta Muz', '1 Elma'],
      calories: 340,
      protein: 8,
      carbs: 44,
      fat: 17,
      prepNote: 'Süt ürünü veya ek takviye istemeyenler için doğal atıştırmalık.',
      hasNuts: true,
      tags: ['quick', 'vegetarian']
    },
    {
      id: 'sn_boil_egg_fruit',
      title: '2 Haşlanmış Yumurta & 1 Orta Muz',
      items: ['2 Haşlanmış Yumurta', '1 Orta Muz', 'Yeşil Çay / Sade Kahve'],
      calories: 260,
      protein: 14,
      carbs: 28,
      fat: 11,
      prepNote: 'Süt ürünü, kuruyemiş ve toz takviye içermeyen sade ara öğün.',
      hasEggs: true,
      tags: ['economic', 'quick', 'turkish']
    }
  ]
};

function matchesExclusions(meal, c) {
  if (c.noEggs && meal.hasEggs) return false;
  if (c.noChicken && meal.hasChicken) return false;
  if (c.noFish && meal.hasFish) return false;
  if (c.noDairy && meal.hasDairy) return false;
  if (c.noOats && meal.hasOats) return false;
  if (c.noMeat && (meal.hasMeat || meal.hasChicken || meal.hasFish)) return false;
  if (c.noRice && meal.hasRice) return false;
  if (c.noBread && meal.hasBread) return false;
  if (c.noSupplement && meal.hasSupplement) return false;
  if (c.noNuts && meal.hasNuts) return false;
  return true;
}

function scoreMealCandidate(meal, c, style, goal) {
  let score = 0;
  const tags = meal.tags || [];

  if (tags.includes(style)) score += 6;
  if (c.wantEconomic && tags.includes('economic')) score += 5;
  if (c.wantQuick && tags.includes('quick')) score += 5;
  if (c.wantSweet && tags.includes('sweet')) score += 5;
  if (c.wantHomeCooked && tags.includes('home')) score += 4;
  if (c.prefersChicken && tags.includes('chicken')) score += 8;
  if (c.prefersFish && tags.includes('fish')) score += 8;
  if (c.prefersBeef && tags.includes('beef')) score += 8;
  if (c.prefersPasta && tags.includes('pasta')) score += 7;
  if (c.prefersMenemen && tags.includes('menemen')) score += 9;
  if (c.prefersPancake && tags.includes('pancake')) score += 9;
  if (c.prefersOats && meal.hasOats) score += 6;
  if (c.prefersYogurt && meal.hasDairy) score += 4;
  if (c.prefersSoup && (meal.title || '').toLocaleLowerCase('tr-TR').includes('mercimek')) score += 6;

  if (goal === 'cut') {
    // Kalori başına yüksek protein yoğunluğu avantajı
    const proteinDensity = meal.protein / Math.max(100, meal.calories);
    score += proteinDensity * 40;
    if (tags.includes('low_carb')) score += 2;
  } else if (goal === 'gain' || goal === 'strength') {
    if (tags.includes('high_carb')) score += 3;
    score += meal.protein * 0.08;
  } else {
    score += meal.protein * 0.1;
  }

  return score;
}

function getSlotPlanTemplate(mealCount, wantFasting) {
  const count = wantFasting ? 2 : Number(mealCount) || 4;
  if (count <= 2) {
    return [
      { slotId: 'slot_meal_1', category: 'Öğle', time: '13:00', share: 0.52 },
      { slotId: 'slot_meal_2', category: 'Akşam', time: '19:30', share: 0.48 }
    ];
  }
  if (count === 3) {
    return [
      { slotId: 'slot_breakfast', category: 'Kahvaltı', time: '08:30', share: 0.3 },
      { slotId: 'slot_lunch', category: 'Öğle', time: '13:30', share: 0.38 },
      { slotId: 'slot_dinner', category: 'Akşam', time: '19:30', share: 0.32 }
    ];
  }
  if (count >= 5) {
    return [
      { slotId: 'slot_breakfast', category: 'Kahvaltı', time: '08:30', share: 0.24 },
      { slotId: 'slot_snack_1', category: 'Ara Öğün', time: '11:30', share: 0.11 },
      { slotId: 'slot_lunch', category: 'Öğle', time: '14:00', share: 0.28 },
      { slotId: 'slot_snack_2', category: 'Ara Öğün', time: '17:00', share: 0.12 },
      { slotId: 'slot_dinner', category: 'Akşam', time: '20:00', share: 0.25 }
    ];
  }
  return [
    { slotId: 'slot_breakfast', category: 'Kahvaltı', time: '08:30', share: 0.27 },
    { slotId: 'slot_lunch', category: 'Öğle', time: '13:00', share: 0.33 },
    { slotId: 'slot_snack', category: 'Ara Öğün', time: '16:30', share: 0.13 },
    { slotId: 'slot_dinner', category: 'Akşam', time: '20:00', share: 0.27 }
  ];
}

function scaleMealToCalories(meal, targetSlotKcal) {
  const rawScale = targetSlotKcal / Math.max(150, meal.calories);
  const scale = Math.max(0.75, Math.min(1.45, rawScale));
  const scalePct = Math.round(scale * 100);
  const portionLabel =
    scale >= 1.15 ? ' (Büyük Porsiyon)' : scale <= 0.85 ? ' (Hafif Porsiyon)' : '';

  return {
    title: `${meal.title}${portionLabel}`,
    items: [...meal.items],
    calories: Math.round(meal.calories * scale),
    protein: Math.round(meal.protein * scale),
    carbs: Math.round(meal.carbs * scale),
    fat: Math.round(meal.fat * scale),
    prepNote:
      scalePct !== 100
        ? `${meal.prepNote} (Hedefine göre ~%${scalePct} porsiyon ölçekli)`
        : meal.prepNote
  };
}

/**
 * Çevrimdışı ve anında çalışan akıllı beslenme programı üreteci.
 */
export function buildLocalNutritionPlan({
  profile = {},
  preferenceText = '',
  style = 'turkish',
  mealCount = 4,
  exclusions = []
}) {
  const bio = resolveNutritionBiometrics(profile);
  const constraints = parsePreferenceConstraints(preferenceText, exclusions, style);
  const slots = getSlotPlanTemplate(mealCount, constraints.wantFasting);

  const usedTemplateIds = new Set();
  const builtMeals = slots.map((slot) => {
    const pool = MEAL_TEMPLATES[slot.category] || MEAL_TEMPLATES['Ara Öğün'];
    let validPool = pool.filter((m) => matchesExclusions(m, constraints));
    if (!validPool.length) {
      // Tüm kategoriyi dışlayacak kadar uç kombinasyonda en az kısıtlı alternatifi koru
      validPool = pool.filter((m) => !(constraints.noMeat && (m.hasMeat || m.hasChicken || m.hasFish)));
    }
    if (!validPool.length) validPool = pool;

    const ranked = [...validPool].sort((a, b) => {
      const usedPenaltyA = usedTemplateIds.has(a.id) ? -12 : 0;
      const usedPenaltyB = usedTemplateIds.has(b.id) ? -12 : 0;
      return (
        scoreMealCandidate(b, constraints, style, bio.goal) +
        usedPenaltyB -
        (scoreMealCandidate(a, constraints, style, bio.goal) + usedPenaltyA)
      );
    });

    const primary = ranked[0];
    usedTemplateIds.add(primary.id);
    const targetSlotKcal = Math.round(bio.calories * slot.share);
    const scaled = scaleMealToCalories(primary, targetSlotKcal);

    const alternatives = ranked.slice(1, 3).map((alt) => ({
      ...scaleMealToCalories(alt, targetSlotKcal),
      templateId: alt.id
    }));

    return {
      slotId: slot.slotId,
      category: slot.category,
      time: slot.time,
      ...scaled,
      alternatives
    };
  });

  const sumCalories = builtMeals.reduce((s, m) => s + m.calories, 0);
  const sumProtein = builtMeals.reduce((s, m) => s + m.protein, 0);
  const sumCarbs = builtMeals.reduce((s, m) => s + m.carbs, 0);
  const sumFat = builtMeals.reduce((s, m) => s + m.fat, 0);

  const styleMeta = NUTRITION_STYLES.find((s) => s.id === style) || NUTRITION_STYLES[0];
  const reqSummary = preferenceText.trim()
    ? preferenceText.trim().slice(0, 90)
    : exclusions.length
      ? exclusions.join(', ')
      : styleMeta.label;

  return {
    id: `np_${Date.now()}`,
    name: `${bio.goalLabel.split('&')[0].trim()} · ${styleMeta.label}`,
    summary: `${bio.height} cm · ${bio.weight} kg · ${bio.calories} kcal / ${bio.protein}g Protein · Tercih: ${reqSummary}`,
    strategyNote:
      bio.goal === 'cut'
        ? `Günlük ${bio.tdee} kcal harcamana göre yağ yakımı için ~400 kcal açık oluşturuldu; kas kaybını önlemek için protein ${bio.protein}g seviyesinde sabitlendi.`
        : bio.goal === 'gain'
          ? `Temiz kas gelişimi için kontrollü +350 kcal enerji fazlası ve antrenman performansını besleyen kompleks karbonhidrat dağılımı kuruldu.`
          : `Vücut kompozisyonunu iyileştirmek (recomposition) için dengeli kalori ve yüksek protein (${bio.protein}g/gün) planlandı.`,
    createdAt: new Date().toISOString(),
    source: 'smart-engine',
    // Gizlilik: beslenme özeti varsayılan olarak paylaşılmaz; kullanıcı açıkça açar
    shareWithBuddy: false,
    preferences: {
      preferenceText: preferenceText.trim(),
      style,
      mealCount: builtMeals.length,
      exclusions: [...exclusions]
    },
    targets: {
      calories: sumCalories,
      protein: sumProtein,
      carbs: sumCarbs,
      fat: sumFat,
      water: bio.water,
      targetCalories: bio.calories,
      targetProtein: bio.protein
    },
    meals: builtMeals,
    tips: [
      `Günlük su hedefin: ${(bio.water / 1000).toFixed(1)} L. Her ana öğünden 20 dk önce 1 büyük bardak su içmek sindirimi ve tokluğu destekler.`,
      `Öneri programındaki öğünlere tek dokunuşla "✓ Yedim" diyerek hem makrolarını hem de Gym Buddy takip puanını anında güncelleyebilirsin.`
    ]
  };
}

/**
 * Bulut AI (Netlify fit-coach) ile kişiselleştirilmiş beslenme programı üretir.
 * Çevrimdışı veya API yapılandırması yoksa yerel akıllı motorla kesintisiz devam eder.
 */
export async function generateAiNutritionPlan({
  profile = {},
  preferenceText = '',
  style = 'turkish',
  mealCount = 4,
  exclusions = []
}) {
  const bio = resolveNutritionBiometrics(profile);
  const styleMeta = NUTRITION_STYLES.find((s) => s.id === style) || NUTRITION_STYLES[0];
  const promptText = [
    `Fiziksel özelliklerim: Boy ${bio.height} cm, Kilo ${bio.weight} kg, Yaş ${bio.age}, Cinsiyet ${bio.sex === 'female' ? 'Kadın' : 'Erkek'}.`,
    `Hedefim: ${bio.goalLabel}.`,
    `Günlük hedeflerim: ${bio.calories} kcal, ${bio.protein}g protein, ${bio.carbs}g karbonhidrat, ${bio.fat}g yağ.`,
    `Beslenme tarzı: ${styleMeta.label}. Öğün sayısı: ${mealCount}.`,
    exclusions.length ? `Kesinlikle olmayacaklar: ${exclusions.join(', ')}.` : '',
    preferenceText.trim() ? `Özel isteğim: "${preferenceText.trim()}".` : ''
  ]
    .filter(Boolean)
    .join('\n');

  const res = await callAI('meal_plan', { profile, question: promptText });
  const data = res?.data;
  if (!data || !Array.isArray(data.meals) || !data.meals.length) {
    throw new Error('AI beslenme programı çözümlenemedi.');
  }

  const localFallback = buildLocalNutritionPlan({
    profile,
    preferenceText,
    style,
    mealCount,
    exclusions
  });

  const normalizedMeals = data.meals.slice(0, 6).map((m, idx) => {
    const fallbackSlot = localFallback.meals[idx] || localFallback.meals[0];
    return {
      slotId: m.slotId || `slot_ai_${idx + 1}`,
      category: ['Kahvaltı', 'Öğle', 'Akşam', 'Ara Öğün'].includes(m.category)
        ? m.category
        : fallbackSlot?.category || 'Öğün',
      time: String(m.time || fallbackSlot?.time || '12:00'),
      title: String(m.title || `Öğün ${idx + 1}`),
      items: Array.isArray(m.items) && m.items.length ? m.items.map(String) : fallbackSlot?.items || [],
      calories: Math.max(0, Math.round(Number(m.calories) || 0)),
      protein: Math.max(0, Math.round(Number(m.protein) || 0)),
      carbs: Math.max(0, Math.round(Number(m.carbs) || 0)),
      fat: Math.max(0, Math.round(Number(m.fat) || 0)),
      prepNote: String(m.prepNote || ''),
      alternatives: fallbackSlot?.alternatives || []
    };
  });

  const sumCalories = normalizedMeals.reduce((s, m) => s + m.calories, 0) || bio.calories;
  const sumProtein = normalizedMeals.reduce((s, m) => s + m.protein, 0) || bio.protein;
  const sumCarbs = normalizedMeals.reduce((s, m) => s + m.carbs, 0) || bio.carbs;
  const sumFat = normalizedMeals.reduce((s, m) => s + m.fat, 0) || bio.fat;

  return {
    ...localFallback,
    id: `np_ai_${Date.now()}`,
    name: String(data.name || localFallback.name),
    summary: String(data.summary || localFallback.summary),
    strategyNote: String(data.strategyNote || localFallback.strategyNote),
    source: 'ai',
    targets: {
      ...localFallback.targets,
      calories: sumCalories,
      protein: sumProtein,
      carbs: sumCarbs,
      fat: sumFat
    },
    meals: normalizedMeals,
    tips: Array.isArray(data.tips) && data.tips.length ? data.tips.map(String) : localFallback.tips
  };
}

export function getNutritionProgram() {
  try {
    const raw = getSetting('nutritionProgram');
    if (!raw) return null;
    return typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    return null;
  }
}

export function saveNutritionProgram(plan) {
  setSetting('nutritionProgram', plan);
  scheduleSync();
  return plan;
}

export function swapProgramMealSlot(program, slotId, altIndex = 0) {
  if (!program || !Array.isArray(program.meals)) return program;
  const nextMeals = program.meals.map((slot) => {
    if (slot.slotId !== slotId || !Array.isArray(slot.alternatives) || !slot.alternatives[altIndex]) {
      return slot;
    }
    const chosen = slot.alternatives[altIndex];
    const currentAsAlt = {
      title: slot.title,
      items: slot.items,
      calories: slot.calories,
      protein: slot.protein,
      carbs: slot.carbs,
      fat: slot.fat,
      prepNote: slot.prepNote
    };
    const nextAlts = slot.alternatives.map((a, i) => (i === altIndex ? currentAsAlt : a));
    return {
      ...slot,
      title: chosen.title,
      items: chosen.items,
      calories: chosen.calories,
      protein: chosen.protein,
      carbs: chosen.carbs,
      fat: chosen.fat,
      prepNote: chosen.prepNote,
      alternatives: nextAlts
    };
  });

  const nextPlan = {
    ...program,
    meals: nextMeals,
    targets: {
      ...program.targets,
      calories: nextMeals.reduce((s, m) => s + Number(m.calories || 0), 0),
      protein: nextMeals.reduce((s, m) => s + Number(m.protein || 0), 0),
      carbs: nextMeals.reduce((s, m) => s + Number(m.carbs || 0), 0),
      fat: nextMeals.reduce((s, m) => s + Number(m.fat || 0), 0)
    }
  };
  return saveNutritionProgram(nextPlan);
}

/**
 * Belirli bir gün için beslenme programı takibini ve makro uyumunu hesaplar.
 */
export function computeDayNutritionTracking(program, mealEntries = [], dayIso = today(), fallbackTarget = {}) {
  const dayMeals = (mealEntries || []).filter((e) => e.day === dayIso);

  const consumed = dayMeals.reduce(
    (acc, m) => ({
      calories: acc.calories + Number(m.payload?.calories || 0),
      protein: acc.protein + Number(m.payload?.protein || 0),
      carbs: acc.carbs + Number(m.payload?.carbs || 0),
      fat: acc.fat + Number(m.payload?.fat || 0)
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  );

  const targetCalories = Number(program?.targets?.calories || fallbackTarget.calories || 2200);
  const targetProtein = Number(program?.targets?.protein || fallbackTarget.protein || 140);
  const targetCarbs = Number(program?.targets?.carbs || 220);
  const targetFat = Number(program?.targets?.fat || fallbackTarget.fat || 65);

  const slots = (program?.meals || []).map((slot) => {
    const exactMatch = dayMeals.find((m) => m.payload?.planSlotId === slot.slotId);
    const categoryMatch = !exactMatch
      ? dayMeals.find((m) => m.payload?.category === slot.category)
      : null;

    return {
      ...slot,
      status: exactMatch ? 'done' : categoryMatch ? 'logged_other' : 'pending',
      matchedEntryId: exactMatch?.id || null
    };
  });

  const totalSlots = slots.length;
  const doneSlots = slots.filter((s) => s.status === 'done').length;
  const coveredSlots = slots.filter((s) => s.status !== 'pending').length;

  const slotPct = totalSlots > 0 ? Math.round((coveredSlots / totalSlots) * 100) : 0;
  const proteinPct = Math.min(100, Math.round((consumed.protein / Math.max(1, targetProtein)) * 100));
  const caloriePct = Math.min(120, Math.round((consumed.calories / Math.max(1, targetCalories)) * 100));

  // Kalori hedefe yakınsa tam puan, çok aşım varsa dengeli puan
  const calorieAccuracy =
    consumed.calories === 0
      ? 0
      : Math.max(0, Math.min(100, Math.round(100 - Math.abs(100 - caloriePct) * 0.8)));

  const adherencePct =
    totalSlots > 0
      ? Math.min(100, Math.round(slotPct * 0.55 + proteinPct * 0.3 + calorieAccuracy * 0.15))
      : Math.min(100, Math.round(proteinPct * 0.65 + calorieAccuracy * 0.35));

  return {
    day: dayIso,
    consumed,
    targets: {
      calories: targetCalories,
      protein: targetProtein,
      carbs: targetCarbs,
      fat: targetFat
    },
    slots,
    totalSlots,
    doneSlots,
    coveredSlots,
    mealCount: dayMeals.length,
    slotPct,
    proteinPct,
    caloriePct,
    adherencePct
  };
}

/**
 * Son 7 gün için beslenme takip özetini çıkarır.
 */
export function computeWeeklyNutritionTracking(
  program,
  mealEntries = [],
  referenceDay = today(),
  fallbackTarget = {}
) {
  const ref = new Date(referenceDay + 'T12:00:00');
  const days = [];

  for (let i = 6; i >= 0; i--) {
    const d = new Date(ref);
    d.setDate(ref.getDate() - i);
    const iso = formatDate(d);
    const label = d.toLocaleDateString('tr-TR', { weekday: 'narrow' });
    const summary = computeDayNutritionTracking(program, mealEntries, iso, fallbackTarget);

    days.push({
      day: iso,
      label,
      isToday: iso === referenceDay,
      calories: summary.consumed.calories,
      protein: summary.consumed.protein,
      coveredSlots: summary.coveredSlots,
      totalSlots: summary.totalSlots,
      adherencePct: summary.adherencePct,
      hasData: summary.mealCount > 0
    });
  }

  const loggedDays = days.filter((d) => d.hasData);
  const avgAdherencePct = loggedDays.length
    ? Math.round(loggedDays.reduce((s, d) => s + d.adherencePct, 0) / loggedDays.length)
    : 0;
  const avgCalories = loggedDays.length
    ? Math.round(loggedDays.reduce((s, d) => s + d.calories, 0) / loggedDays.length)
    : 0;
  const avgProtein = loggedDays.length
    ? Math.round(loggedDays.reduce((s, d) => s + d.protein, 0) / loggedDays.length)
    : 0;
  const hitDaysCount = loggedDays.filter((d) => d.adherencePct >= 75).length;

  return {
    days,
    trackedDaysCount: loggedDays.length,
    hitDaysCount,
    avgAdherencePct,
    avgCalories,
    avgProtein
  };
}

/**
 * Gym Buddy & Aile Squad ekranında gösterilecek senkronize beslenme özetini oluşturur.
 */
export function buildNutritionBuddySnapshot(
  program,
  entries = {},
  profile = {},
  fallbackTarget = {},
  dayIso = today()
) {
  const bio = resolveNutritionBiometrics(profile);
  const mealEntries = entries?.meal || [];
  const habitToday = (entries?.habit || []).find((e) => e.day === dayIso)?.payload || {};
  const dayTrack = computeDayNutritionTracking(program, mealEntries, dayIso, {
    calories: bio.calories,
    protein: bio.protein,
    fat: bio.fat,
    ...fallbackTarget
  });
  const weekly = computeWeeklyNutritionTracking(program, mealEntries, dayIso, {
    calories: bio.calories,
    protein: bio.protein,
    fat: bio.fat,
    ...fallbackTarget
  });

  return {
    hasProgram: Boolean(program && Array.isArray(program.meals) && program.meals.length > 0),
    shareWithBuddy: program ? program.shareWithBuddy === true : false,
    userName: profile?.name || 'Sporcu',
    goalLabel: bio.goalLabel,
    programName: program?.name || 'Standart Makro Hedefi',
    userRequest: program?.preferences?.preferenceText || '',
    targets: {
      calories: dayTrack.targets.calories,
      protein: dayTrack.targets.protein,
      carbs: dayTrack.targets.carbs,
      fat: dayTrack.targets.fat,
      water: Number(program?.targets?.water || bio.water || 2500)
    },
    today: {
      day: dayIso,
      calories: dayTrack.consumed.calories,
      protein: dayTrack.consumed.protein,
      carbs: dayTrack.consumed.carbs,
      fat: dayTrack.consumed.fat,
      water: Number(habitToday.water || 0),
      doneSlots: dayTrack.doneSlots,
      coveredSlots: dayTrack.coveredSlots,
      totalSlots: dayTrack.totalSlots,
      adherencePct: dayTrack.adherencePct
    },
    weeklyAvgAdherence: weekly.avgAdherencePct,
    weeklyHitDays: weekly.hitDaysCount,
    meals: dayTrack.slots.map((s) => ({
      slotId: s.slotId,
      category: s.category,
      time: s.time,
      title: s.title,
      items: s.items,
      calories: s.calories,
      protein: s.protein,
      status: s.status
    })),
    updatedAt: new Date().toISOString()
  };
}

const PENDING_BUDDY_NUT_KEY = 'fit-pending-buddy-nutrition-v1';

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(b64u) {
  const padLen = (4 - (b64u.length % 4)) % 4;
  const b64 = b64u.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLen);
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * Kaptanın beslenme programını ve günlük takip özetini kompakt,
 * veritabanı gerektirmeden paylaşılabilir bir Squad koduna dönüştürür (`FIT-NUT:...`).
 */
export function encodeNutritionShareCode(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return '';
  const compact = {
    v: 1,
    n: String(snapshot.userName || 'Gym Buddy').slice(0, 40),
    p: String(snapshot.programName || 'Beslenme Programı').slice(0, 70),
    g: String(snapshot.goalLabel || '').slice(0, 50),
    r: String(snapshot.userRequest || '').slice(0, 90),
    tc: Math.round(Number(snapshot.targets?.calories) || 2200),
    tp: Math.round(Number(snapshot.targets?.protein) || 140),
    cc: Math.round(Number(snapshot.today?.calories) || 0),
    cp: Math.round(Number(snapshot.today?.protein) || 0),
    ds: Math.round(Number(snapshot.today?.coveredSlots) || 0),
    ts: Math.round(Number(snapshot.today?.totalSlots) || 0),
    ad: Math.round(Number(snapshot.today?.adherencePct) || 0),
    wa: Math.round(Number(snapshot.weeklyAvgAdherence) || 0),
    m: Array.isArray(snapshot.meals)
      ? snapshot.meals.slice(0, 6).map((m) => ({
          c: String(m.category || 'Öğün').slice(0, 16),
          t: String(m.time || '').slice(0, 8),
          h: String(m.title || '').slice(0, 60),
          k: Math.round(Number(m.calories) || 0),
          p: Math.round(Number(m.protein) || 0),
          s: m.status && m.status !== 'pending' ? 1 : 0
        }))
      : [],
    u: snapshot.updatedAt || new Date().toISOString()
  };
  return `FIT-NUT:${toBase64Url(JSON.stringify(compact))}`;
}

/**
 * `FIT-NUT:...` kodunu veya `?squad_nut=...` linkini çözer.
 */
export function decodeNutritionShareCode(rawInput) {
  if (!rawInput || typeof rawInput !== 'string') return null;
  let token = rawInput.trim();
  if (!token) return null;

  if (token.includes('squad_nut=')) {
    try {
      const url = new URL(token.startsWith('http') ? token : `https://fit.local/${token.replace(/^\/+/, '')}`);
      token = url.searchParams.get('squad_nut') || '';
    } catch {
      const m = token.match(/squad_nut=([A-Za-z0-9_.:-]+)/);
      token = m ? m[1] : '';
    }
  }

  if (token.startsWith('FIT-NUT:')) {
    token = token.slice(8);
  }
  token = token.trim();
  if (!token || token.length > 6000) return null;

  try {
    const parsed = JSON.parse(fromBase64Url(token));
    if (!parsed || parsed.v !== 1 || typeof parsed.n !== 'string') return null;

    return {
      userName: parsed.n.slice(0, 40),
      programName: String(parsed.p || 'Beslenme Programı').slice(0, 80),
      goalLabel: String(parsed.g || '').slice(0, 80),
      userRequest: String(parsed.r || '').slice(0, 500),
      targets: {
        calories: Number(parsed.tc) || 2200,
        protein: Number(parsed.tp) || 140
      },
      today: {
        calories: Number(parsed.cc) || 0,
        protein: Number(parsed.cp) || 0,
        coveredSlots: Number(parsed.ds) || 0,
        totalSlots: Number(parsed.ts) || 0,
        adherencePct: Number(parsed.ad) || 0
      },
      weeklyAvgAdherence: Number(parsed.wa) || 0,
      meals: Array.isArray(parsed.m)
        ? parsed.m.filter((it) => it && typeof it === 'object').slice(0, 10).map((it, idx) => ({
            slotId: `imp_${idx}`,
            category: String(it.c || 'Öğün'),
            time: String(it.t || ''),
            title: String(it.h || 'Öğün'),
            calories: Number(it.k) || 0,
            protein: Number(it.p) || 0,
            status: it.s ? 'done' : 'pending'
          }))
        : [],
      updatedAt: Number.isNaN(Date.parse(parsed.u)) ? new Date().toISOString() : String(parsed.u)
    };
  } catch {
    return null;
  }
}

export function buildNutritionShareUrl(snapshot, origin = null) {
  const code = encodeNutritionShareCode(snapshot);
  if (!code) return '';
  const payload = code.slice(8);
  const base =
    origin ||
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://fit-atelier.app');
  return `${base}/?squad_nut=${encodeURIComponent(payload)}#tools`;
}

export function capturePendingBuddyNutritionFromUrl() {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search || '');
    const raw = params.get('squad_nut');
    if (!raw) return null;
    const decoded = decodeNutritionShareCode(`FIT-NUT:${raw}`);
    if (decoded) {
      localStorage.setItem(PENDING_BUDDY_NUT_KEY, JSON.stringify(decoded));
      return decoded;
    }
  } catch {}
  return null;
}

export function getPendingBuddyNutrition() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(PENDING_BUDDY_NUT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearPendingBuddyNutrition() {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(PENDING_BUDDY_NUT_KEY);
  } catch {}
}
