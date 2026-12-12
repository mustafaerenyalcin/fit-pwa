import { useState, useEffect, useCallback } from 'react';
import tr from './i18n/tr.js';

const LANG_KEY = 'fit-lang-v1';

// İlk sürüm yalnızca Türkçe. en/de/es dosyaları i18n/ klasöründe duruyor; içerik çevrilince
// buraya ve LOADERS'a eklenmeleri yeterli (dil seçici birden çok dil olunca kendiliğinden görünür).
export const LANGUAGES = [
  { code: 'tr', flag: '🇹🇷', short: 'TR', name: 'Türkçe', speechLang: 'tr-TR', locale: 'tr-TR' }
];

// Türkçe her zaman yüklüdür (varsayılan ve yedek); diğer diller seçilince indirilir.
const DICT = { tr };
const LOADERS = {};

/** Dil dosyasını indirir. İndirilemezse Türkçe metinler görünmeye devam eder. */
export async function loadLang(code = getLang()) {
  if (DICT[code] || !LOADERS[code]) return;
  DICT[code] = (await LOADERS[code]()).default;
}

export function getLang() {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (LANGUAGES.some((l) => l.code === saved)) return saved;
  } catch {}
  return 'tr';
}

export async function setLang(code) {
  if (!LANGUAGES.some((l) => l.code === code)) return;
  await loadLang(code).catch(() => {});
  try {
    localStorage.setItem(LANG_KEY, code);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = code;
    }
    window.dispatchEvent(new CustomEvent('fit-lang-change', { detail: code }));
  } catch {}
}

export function getLangMeta(code = getLang()) {
  return LANGUAGES.find((l) => l.code === code) || LANGUAGES[0];
}

export function translate(key, vars = {}, lang = getLang()) {
  const table = DICT[lang] || DICT.tr;
  let str = table[key] ?? DICT.tr[key] ?? key;
  for (const [k, v] of Object.entries(vars)) {
    str = str.replace(`{${k}}`, String(v));
  }
  return str;
}

export function useI18n() {
  const [lang, setLangState] = useState(getLang);

  useEffect(() => {
    const handler = () => setLangState(getLang());
    window.addEventListener('fit-lang-change', handler);
    return () => window.removeEventListener('fit-lang-change', handler);
  }, []);

  const t = useCallback((key, vars) => translate(key, vars, lang), [lang]);
  const meta = getLangMeta(lang);

  return {
    lang,
    setLang,
    t,
    locale: meta.locale,
    speechLang: meta.speechLang,
    languages: LANGUAGES
  };
}
