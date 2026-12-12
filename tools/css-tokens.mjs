/**
 * Eski CSS'teki sabit renkleri --dz-* token'larına çevirir (bir kez çalıştırıldı, yeniden çalıştırmak zararsızdır).
 *   node tools/css-tokens.mjs          rapor
 *   node tools/css-tokens.mjs --write  dosyaları günceller
 * - Doygun renkler ton bazında vurgu / olumlu / uyarı token'ına, griler yüzey-metin-çizgi token'larına gider.
 * - Gradyan ve parıltılar düzleşir; token'lar temayı kendisi değiştirdiği için açık tema kopyaları silinir.
 */
import fs from 'node:fs';
import postcss from 'postcss';

const WRITE = process.argv.includes('--write');
const dir = new URL('../src/styles/', import.meta.url);
const COLOR = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/g;

export function parse(c) {
  let r, g, b, a = 1;
  if (c[0] === '#') {
    let h = c.slice(1);
    if (h.length <= 4) h = [...h].map((x) => x + x).join('');
    [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
    if (h.length === 8) a = parseInt(h.slice(6), 16) / 255;
  } else {
    const n = c.match(/[\d.]+%?/g).map((x) => (x.endsWith('%') ? parseFloat(x) / 100 : +x));
    [r, g, b, a = 1] = n;
  }
  const [x, y, z] = [r / 255, g / 255, b / 255];
  const max = Math.max(x, y, z), min = Math.min(x, y, z), l = (max + min) / 2, d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) h = max === x ? ((y - z) / d) % 6 : max === y ? (z - x) / d + 2 : (x - y) / d + 4;
  h = (h * 60 + 360) % 360;
  let kind = 'neutral';
  if (d > 0.09 && s > 0.18) {
    if (h >= 340 || h < 32) kind = 'accent';
    else if (h < 62) kind = 'warn';
    else if (h < 170) kind = 'up';
    else if (d > 0.45) kind = 'cool';
  }
  return { a, l, kind };
}

export function token(c, prop) {
  const { a, l, kind } = parse(c);
  if (a === 0) return 'transparent';
  if (/^background/.test(prop)) {
    if (kind === 'cool') return a >= 0.7 ? 'var(--dz-text-2)' : 'var(--dz-surface-2)';
    if (kind !== 'neutral') return a >= 0.6 && l > 0.3 ? `var(--dz-${kind})` : `var(--dz-${kind}-soft)`;
    if (a < 1 && l < 0.2) return a >= 0.75 ? 'var(--dz-surface)' : a >= 0.4 ? c : 'var(--dz-surface-2)';
    if (a < 1) return a > 0.5 ? 'var(--dz-surface)' : a > 0.12 ? 'var(--dz-line)' : 'var(--dz-surface-2)';
    if (l > 0.85) return 'var(--dz-text)';
    if (l > 0.3) return 'var(--dz-line-strong)';
    return l < 0.06 ? 'var(--dz-bg)' : l < 0.11 ? 'var(--dz-surface)' : 'var(--dz-surface-2)';
  }
  if (/^(border|outline)/.test(prop)) {
    if (kind === 'neutral' || kind === 'cool') return a > 0.14 && kind === 'cool' ? 'var(--dz-line-strong)' : 'var(--dz-line)';
    return a >= 0.3 && l > 0.3 ? `var(--dz-${kind})` : 'var(--dz-line)';
  }
  if (kind === 'cool') return 'var(--dz-text-2)';
  if (kind !== 'neutral') return l > 0.2 ? `var(--dz-${kind})` : 'var(--dz-text)';
  if (l > 0.8) return 'var(--dz-text)';
  return l > 0.5 ? 'var(--dz-text-2)' : l > 0.22 ? 'var(--dz-text-3)' : 'var(--dz-bg)';
}

if (process.argv[1]?.endsWith('css-tokens.mjs')) for (const f of fs.readdirSync(dir)) {
  const url = new URL(f, dir);
  const src = fs.readFileSync(url, 'utf8');
  const root = postcss.parse(src);
  root.walkRules((rule) => {
    if (rule.parent?.type === 'atrule' && /keyframes$/.test(rule.parent.name)) return;
    const keep = rule.selectors.filter((s) => !/data-theme=['"]?light/.test(s));
    if (!keep.length) return rule.remove();
    if (keep.length !== rule.selectors.length) rule.selectors = keep;
  });
  root.walkDecls((d) => {
    const p = d.prop;
    if (p === 'text-shadow' || (p === 'box-shadow' && !/^(inset )?0 0 0 \d/.test(d.value))) { d.value = 'none'; return; }
    if (p === 'filter' && /drop-shadow/.test(d.value)) { d.value = 'none'; return; }
    if (/background-clip$/.test(p) && d.value === 'text') {
      const rule = d.parent;
      rule.walkDecls(/^(background|background-image|-webkit-text-fill-color|color|-webkit-background-clip|background-clip)$/, (x) => { if (x !== d) x.remove(); });
      d.prop = 'color'; d.value = 'var(--dz-text)';
      return;
    }
    if (/gradient/.test(d.value) && /^background/.test(p)) {
      const cs = d.value.match(COLOR) || [];
      if (!cs.length) return;
      const strong = cs.map((c) => ({ c, ...parse(c) })).sort((x, y) => (y.kind !== 'neutral') - (x.kind !== 'neutral') || y.a - x.a)[0];
      d.prop = 'background'; d.value = token(strong.c, 'background');
      return;
    }
    if (COLOR.test(d.value)) { COLOR.lastIndex = 0; d.value = d.value.replace(COLOR, (c) => token(c, p)); }
    COLOR.lastIndex = 0;
    if (p === 'font-size') d.value = d.value.replace(/^(\d+(?:\.\d+)?)px/, (m, n) => (+n < 12 ? '12px' : m));
  });
  // dolu zemin üzerindeki metin her iki temada da okunur kalsın
  root.walkRules((rule) => {
    let bg, color;
    rule.each((d) => { if (/^background(-color)?$/.test(d.prop)) bg = d; if (d.prop === 'color') color = d; });
    if (!bg) return;
    const v = bg.value.trim();
    if (/^var\(--dz-(accent|up|warn)\)$/.test(v) && color) color.value = 'var(--dz-on-accent)';
    if (v === 'var(--dz-text)' && color) color.value = 'var(--dz-bg)';
    if (color && color.value === 'var(--dz-bg)' && !/^var\(--dz-(text|accent|up|warn|text-2)\)$/.test(v)) color.value = 'var(--dz-text)';
  });
  const out = root.toString();
  console.log(f, src.split('\n').length, '->', out.split('\n').length, 'kalan sabit renk:', (out.match(COLOR) || []).length);
  if (WRITE) fs.writeFileSync(url, out);
}
