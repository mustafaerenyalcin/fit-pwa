/**
 * Eski CSS dosyalarından hiçbir kaynak dosyada geçmeyen sınıflara ait kuralları siler.
 *
 * Kullanım:  node tools/css-purge.mjs            (rapor, dosyaya yazmaz)
 *            node tools/css-purge.mjs --write    (dosyaları günceller)
 *
 * Güvenli taraf: bir sınıf adı kaynakta herhangi bir kelime olarak geçiyorsa
 * ya da `onek-${...}` gibi dinamik bir önekle eşleşiyorsa "kullanılıyor" sayılır.
 * design.css taranmaz (yeni tasarım sistemi).
 */
import fs from 'node:fs';
import path from 'node:path';
import postcss from 'postcss';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const TARGETS = fs.readdirSync(path.join(ROOT, 'src/styles')).filter((f) => f.endsWith('.css')).map((f) => 'src/styles/' + f);
const WRITE = process.argv.includes('--write');

function listFiles(dir, exts) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || e.name === '__tests__') continue;
      out.push(...listFiles(p, exts));
    } else if (exts.some((x) => e.name.endsWith(x))) out.push(p);
  }
  return out;
}

// 1) Kaynaktaki tüm kelimeler + dinamik önekler
const sources = [...listFiles(path.join(ROOT, 'src'), ['.jsx', '.js']), path.join(ROOT, 'index.html')];
const tokens = new Set();
const prefixes = new Set(['lucide']); // lucide-react ikonları kendi sınıflarını ekler
for (const f of sources) {
  const s = fs.readFileSync(f, 'utf8');
  for (const m of s.matchAll(/[A-Za-z0-9_-]+/g)) tokens.add(m[0]);
  for (const m of s.matchAll(/([A-Za-z][A-Za-z0-9_-]*[-_])\$\{/g)) prefixes.add(m[1]);
}
const isUsed = (cls) => tokens.has(cls) || [...prefixes].some((p) => cls.startsWith(p));

const classesOf = (sel) => [...sel.matchAll(/\.(-?[_a-zA-Z][_a-zA-Z0-9-]*)/g)].map((m) => m[1]);

let totalBefore = 0;
let totalAfter = 0;
const report = [];

for (const rel of TARGETS) {
  const file = path.join(ROOT, rel);
  const css = fs.readFileSync(file, 'utf8');
  const root = postcss.parse(css, { from: file });
  let removedRules = 0;
  let trimmedSelectors = 0;

  root.walkRules((rule) => {
    if (rule.parent?.type === 'atrule' && /keyframes$/i.test(rule.parent.name)) return;
    const kept = rule.selectors.filter((sel) => classesOf(sel).every(isUsed));
    if (kept.length === 0) {
      rule.remove();
      removedRules++;
    } else if (kept.length !== rule.selectors.length) {
      trimmedSelectors += rule.selectors.length - kept.length;
      rule.selectors = kept;
    }
  });

  // Boş kalan @media / @supports bloklarını sil
  let changed = true;
  while (changed) {
    changed = false;
    root.walkAtRules((at) => {
      if (/keyframes$/i.test(at.name)) return;
      if (at.nodes && at.nodes.length === 0) {
        at.remove();
        changed = true;
      }
    });
  }

  const out = root.toString();
  totalBefore += css.length;
  totalAfter += out.length;
  report.push(
    `${rel}: ${css.split('\n').length} -> ${out.split('\n').length} satır, ` +
      `${removedRules} kural silindi, ${trimmedSelectors} seçici kırpıldı`
  );
  if (WRITE) fs.writeFileSync(file, out);
}

// 2) Hiçbir yerde kullanılmayan @keyframes
const allCss = [...TARGETS, 'src/design.css'].map((r) =>
  WRITE ? fs.readFileSync(path.join(ROOT, r), 'utf8') : ''
);
if (WRITE) {
  const used = new Set();
  const jsSrc = sources.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  for (const c of allCss) {
    for (const m of c.matchAll(/animation(?:-name)?\s*:\s*([^;}]+)/g)) {
      for (const w of m[1].split(/[\s,]+/)) used.add(w);
    }
  }
  let kfRemoved = 0;
  for (const rel of TARGETS) {
    const file = path.join(ROOT, rel);
    const root = postcss.parse(fs.readFileSync(file, 'utf8'), { from: file });
    root.walkAtRules(/keyframes$/i, (at) => {
      if (!used.has(at.params) && !jsSrc.includes(at.params)) {
        at.remove();
        kfRemoved++;
      }
    });
    fs.writeFileSync(file, root.toString());
  }
  report.push(`kullanılmayan @keyframes silindi: ${kfRemoved}`);
}

console.log(report.join('\n'));
console.log(`toplam: ${(totalBefore / 1024).toFixed(0)} KB -> ${(totalAfter / 1024).toFixed(0)} KB`);
