/** Fotoğraf yüklemek istemeyenler için düz renkli avatarlar; üzerinde adın baş harfi görünür. */
export const PRESET_AVATARS = [
  { id: 'solar', name: 'Turuncu', bg: '#c2410c' },
  { id: 'hydro', name: 'Mavi', bg: '#0369a1' },
  { id: 'spartan', name: 'Yeşil', bg: '#15803d' },
  { id: 'royal', name: 'Kahverengi', bg: '#854d0e' },
  { id: 'titanium', name: 'Gri', bg: '#475569' },
  { id: 'stealth', name: 'Siyah', bg: '#27272a' }
];

/** 'preset:<id>' değerinden arka plan rengini bulur; bilinmeyen değerde undefined */
export function presetColor(avatarUrl) {
  if (!avatarUrl?.startsWith('preset:')) return undefined;
  return PRESET_AVATARS.find((p) => p.id === avatarUrl.slice(7))?.bg;
}
