/**
 * Bir ekrana ait eski CSS kurallarını kendi dosyasına taşır ve ezilmiş (hiç
 * kazanamayan) bildirimleri atar.
 *
 * Kullanım:
 *   node tools/css-move.mjs <ad> <bileşen.jsx> [bileşen.jsx ...] [--write]
 *   ör. node tools/css-move.mjs home src/views/TodayView.jsx src/components/HeroWorkoutCard.jsx --write
 *
 * - "Sahip olunan" sınıflar: verilen dosyalarda geçen ve src içindeki başka hiçbir
 *   .js/.jsx dosyasında geçmeyen sınıflar.
 * - Seçici listesindeki HER seçici en az bir sahip olunan sınıf içeriyorsa kural
 *   yalnızca o ekranı etkiler; kural (varsa @media sarmalıyla) taşınır.
 * - Çıktı dosyası varsa yeni kurallar sonuna eklenir.
 * - Kaynak sırası korunur: styles/base.css -> design.css. Çıktı src/styles/<ad>.css, design.css'ten sonra yüklenir.
 * - Ezilen bildirim: aynı bağlamda (aynı @media ya da üst düzey) daha sonra gelen,
 *   aynı seçiciye ya da "html body .fx-modernAppShell " önekli hâline sahip ve aynı
 *   özelliği eşit ya da daha güçlü önemle yazan bir bildirim varsa öncekisi silinir.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(path.join(process.cwd(), 'package.json'));
const postcss = require('postcss');

const args = process.argv.slice(2);
const WRITE = args.includes('--write');
const [name, ...files] = args.filter((a) => a !== '--write');
if (!name || files.length === 0) {
  console.error('kullanım: node tools/css-move.mjs <ad> <dosya...> [--write]');
  process.exit(1);
}

const SOURCES = ['src/styles/base.css', 'src/design.css'];
const OUT = `src/styles/${name}.css`;
const PREFIX = 'html body .fx-modernAppShell ';
const norm = (p) => p.replace(/\\/g, '/');

// --- 1) sahip olunan sınıflar
const own = new Set();
for (const f of files) {
  const s = fs.readFileSync(f, 'utf8');
  for (const m of s.matchAll(/[A-Za-z][\w-]*/g)) if (/^(fx|dz)-/.test(m[0])) own.add(m[0]);
}
const others = [];
const walk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = norm(path.join(d, e.name));
    if (e.isDirectory()) walk(p);
    else if (/\.(jsx?|mjs)$/.test(e.name) && !files.map(norm).includes(p)) others.push(fs.readFileSync(p, 'utf8'));
  }
};
walk('src');
const otherText = others.join('\n');
for (const c of [...own]) if (new RegExp(`(?<![\\w-])${c}(?![\\w-])`).test(otherText)) own.delete(c);

const classesOf = (sel) => [...sel.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map((m) => m[1]);
const belongs = (rule) => rule.selectors.every((sel) => classesOf(sel).some((c) => own.has(c)));

// --- 2) taşı
const existing = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8').replace(/^\/\*[^*]*\*\/\n/, '') : '';
const out = postcss.parse(existing);
const roots = {};
let moved = 0;
for (const src of SOURCES) {
  const root = postcss.parse(fs.readFileSync(src, 'utf8'), { from: src });
  roots[src] = root;
  root.walkRules((rule) => {
    const parent = rule.parent;
    if (parent.type === 'atrule' && /keyframes$/i.test(parent.name)) return;
    if (!belongs(rule)) return;
    const clone = rule.clone();
    clone.raws.before = '\n';
    if (parent.type === 'root') {
      out.append(clone);
    } else if (parent.type === 'atrule' && parent.parent.type === 'root') {
      const last = out.last;
      if (last && last.type === 'atrule' && last.name === parent.name && last.params === parent.params) last.append(clone);
      else out.append(parent.clone({ nodes: [] }).append(clone));
    } else {
      return; // iç içe at-rule: dokunma
    }
    rule.remove();
    moved++;
  });
  root.walkAtRules((at) => {
    if (!/keyframes$/i.test(at.name) && at.nodes && at.nodes.length === 0) at.remove();
  });
}

// --- 3) ezilen bildirimleri at
const ctxOf = (rule) => (rule.parent.type === 'root' ? '' : `@${rule.parent.name} ${rule.parent.params}`);
const items = [];
out.walkRules((rule) => items.push(rule));
let killed = 0;
items.forEach((rule, i) => {
  rule.walkDecls((decl) => {
    if (decl.prop.startsWith('--')) return;
    const ctx = ctxOf(rule);
    const winsAll = rule.selectors.every((sel) =>
      items.slice(i + 1).some((later) => {
        const lctx = ctxOf(later);
        if (lctx !== ctx && lctx !== '') return false;
        if (!later.selectors.some((ls) => ls === sel || ls === PREFIX + sel)) return false;
        return later.nodes.some((ld) => ld.type === 'decl' && ld.prop === decl.prop && (ld.important || !decl.important));
      })
    );
    if (winsAll) {
      decl.remove();
      killed++;
    }
  });
});
out.walkRules((rule) => {
  if (!rule.nodes.length) rule.remove();
});
out.walkAtRules((at) => {
  if (at.nodes && !at.nodes.length) at.remove();
});

const header = `/* ${name} ekranına ait stiller. tools/css-move.mjs ile eski dosyalardan taşındı. */\n`;
const css = header + out.toString().trim() + '\n';
console.log(`sahip olunan sınıf: ${own.size}, taşınan kural: ${moved}, atılan ezilmiş bildirim: ${killed}`);
console.log(`${OUT}: ${css.split('\n').length} satır, ${(css.length / 1024).toFixed(1)} KB`);
if (WRITE) {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, css);
  for (const src of SOURCES) fs.writeFileSync(src, roots[src].toString());
}
