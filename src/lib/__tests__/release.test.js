import { describe, it, expect, beforeEach } from 'vitest';
import { FOOD_DATABASE, searchFoods, normalizeTr, calculateFoodNutrition } from '../foodDatabase.js';

describe('Besin veritabanı & akıllı arama', () => {
  it('250+ benzersiz besin içerir ve her kayıt geçerli makrolara sahiptir', () => {
    expect(FOOD_DATABASE.length).toBeGreaterThanOrEqual(250);
    const ids = new Set();
    for (const f of FOOD_DATABASE) {
      expect(ids.has(f.id)).toBe(false);
      ids.add(f.id);
      const { calories, protein, carbs, fat } = f.per100g;
      for (const v of [calories, protein, carbs, fat]) {
        expect(Number.isFinite(v)).toBe(true);
        expect(v).toBeGreaterThanOrEqual(0);
      }
      // Atwater kontrolü: makrolardan hesaplanan kalori beyan edilenle makul ölçüde uyumlu
      const atwater = protein * 4 + carbs * 4 + fat * 9;
      const hasAlcohol = ['bira', 'sarap'].includes(f.id); // alkol 7 kcal/g, makrolarda yok
      if (calories > 40 && !hasAlcohol) {
        expect(Math.abs(atwater - calories) / calories).toBeLessThan(0.35);
      }
      expect(f.defaultGram).toBeGreaterThan(0);
    }
  });

  it('Türkçe karakterlerden bağımsız arar', () => {
    expect(normalizeTr('Çiğ Köfte Şiş Ğ İı')).toBe('cig kofte sis g ii');
    expect(searchFoods('cig kofte')[0].name).toMatch(/Çiğ Köfte/);
    expect(searchFoods('KÖFTE').length).toBeGreaterThan(2);
  });

  it('tam kelime eşleşmelerini öne çıkarır', () => {
    expect(searchFoods('süt')[0].name).toMatch(/^Süt/);
    expect(searchFoods('tavuk göğsü')[0].name).toMatch(/Tavuk Göğsü/);
  });

  it('gramaja göre makro hesaplar', () => {
    const chicken = FOOD_DATABASE.find((f) => f.id === 'tavuk-gogus');
    expect(calculateFoodNutrition(chicken, 200)).toEqual({ calories: 330, protein: 62, carbs: 0, fat: 7.2 });
  });
});

describe('AI sunucu fonksiyonu güvenliği', () => {
  beforeEach(() => {
    delete process.env.ALLOW_LOCAL_AI;
    process.env.GEMINI_API_KEY = 'test-key';
  });

  it("doğrulanamayan 'local:' belirtecini reddeder (sınırsız AI kullanımını engeller)", async () => {
    const { handler } = await import('../../../netlify/functions/fit-coach.js');
    const res = await handler({
      httpMethod: 'POST',
      headers: { authorization: 'Bearer local:saldirgan' },
      body: JSON.stringify({ mode: 'chat', question: 'merhaba' })
    });
    expect(res.statusCode).toBe(401);
  });

  it('belirteçsiz isteği reddeder ve büyük gövdeyi sınırlar', async () => {
    const { handler } = await import('../../../netlify/functions/fit-coach.js');
    const noAuth = await handler({ httpMethod: 'POST', headers: {}, body: '{}' });
    expect(noAuth.statusCode).toBe(401);
    const huge = await handler({ httpMethod: 'POST', headers: {}, body: 'x'.repeat(4_600_000) });
    expect(huge.statusCode).toBe(413);
  });
});

describe('Mağaza uyumluluğu', () => {
  it('uygulama içinde ödeme altyapısı olmadan fiyatlı abonelik metni göstermez (App Store 3.1.1)', async () => {
    const fs = await import('fs');
    const path = await import('path');
    const root = process.cwd();
    const walk = (dir) =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
        const p = path.join(dir, d.name);
        if (d.isDirectory()) return d.name === '__tests__' ? [] : walk(p);
        return /\.(jsx?|css)$/.test(d.name) ? [p] : [];
      });
    const offenders = walk(path.join(root, 'src')).filter((file) =>
      /₺\s?\d|\d+\s?₺|\$\d+\s?\/\s?(ay|mo)|€\d+/.test(fs.readFileSync(file, 'utf8'))
    );
    expect(offenders).toEqual([]);
  });

  it('iOS gizlilik bildirimi Xcode projesine bağlıdır', async () => {
    const fs = await import('fs');
    const path = await import('path');
    const root = process.cwd();
    const pbx = fs.readFileSync(path.join(root, 'ios/App/App.xcodeproj/project.pbxproj'), 'utf8');
    expect(pbx).toContain('PrivacyInfo.xcprivacy in Resources');
    const manifest = fs.readFileSync(path.join(root, 'android/app/src/main/AndroidManifest.xml'), 'utf8');
    expect(manifest).not.toContain('SCHEDULE_EXACT_ALARM');
  });
});
