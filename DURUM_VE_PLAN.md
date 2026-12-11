# FIT. ATELIER — Durum Raporu ve Yol Planı (11 Aralık 2026)

## Ölçülen durum
| Kontrol | Sonuç |
|---|---|
| `npm test` | 42/42 test geçti (2 test dosyası) |
| `npm run build` | Başarılı, ana paket 432 KB (gzip 137 KB) |
| `npm audit --omit=dev` | 0 açık |
| AI mimarisi | Anahtarlar sadece sunucuda (Netlify function), Supabase token doğrulaması + günlük kota var |
| Supabase | RLS politikaları, hesap silme RPC'si, aile planı tabloları hazır |
| Mağaza | `android/` ve `ios/` projeleri, ikonlar, izin metinleri, PrivacyInfo, deep link ayarları hazır |

## Yayına engel olanlar
1. **Commit edilmemiş iş.** 52 dosyada değişiklik ve `android/`, `ios/`, `NutritionPlanStudio.jsx`, `nutritionPlan.js`, `security_hardening.sql` gibi yeni dosyalar git'te yok. Disk bozulursa kaybolur.
2. **Ödeme sistemi yok.** "Pro" üyelik sadece `localStorage`'da tutuluyor. "Beta" butonu herkese ücretsiz Pro veriyor. Ücretli abonelik satılacaksa Apple ve Google kendi uygulama içi satın alma sistemlerini (IAP) zorunlu tutuyor. Aksi halde uygulama reddedilir.
3. **Sunucu kotası Pro'yu tanımıyor.** Sunucu herkese günde 40 hak veriyor. İstemci ise ücretsiz kullanıcıyı 5 ile sınırlıyor ama bu sınır tarayıcıda tutulduğu için kolayca aşılabiliyor. Ayrıca sunucu önce sayıyor, sonra kaydediyor. Aynı anda gönderilen istekler limiti aşabilir ve AI faturası beklenenden yüksek çıkar.
4. **Geçici adres.** Üretim adresi `lighthearted-gaufre-61028a.netlify.app`. Gizlilik URL'si, deep link'ler ve OAuth yönlendirmeleri buna bağlı. Mağazaya göndermeden önce kalıcı bir alan adı seçilmeli.
5. **Yer tutucular.** `assetlinks.json` içinde SHA-256, `apple-app-site-association` içinde TEAMID bekleniyor. Bunlar geliştirici hesapları açılınca doldurulacak.
6. **Supabase SQL'leri.** `schema.sql`, `family_migration.sql` ve `security_hardening.sql` canlı veritabanında çalıştırılmış mı, doğrulanmadı.

## Geliştirilmesi gerekenler (önem sırasıyla)
- **Hata takibi yok.** Canlıda bir çökme olursa haberin olmaz. Sentry ya da benzeri bir araç eklenmeli.
- **İki AI backend'i var.** `netlify/functions/fit-coach.js` kullanılıyor, `supabase/functions/fit-coach/index.ts` ölü kod.
- **CORS `*`.** AI fonksiyonu her siteden çağrılabiliyor. Kendi alan adına ve Capacitor kaynaklarına kısıtlanmalı.
- **CSP `'unsafe-inline'` script'e izin veriyor.**
- **Paket boyutu.** 4 dilin tamamı (95 KB) birlikte yükleniyor. Diller ayrı ayrı yüklenebilir, ana paket de küçültülebilir.
- **Test kapsamı dar.** Sadece hesaplama motorları test ediliyor. Onboarding, antrenman kaydı, senkronizasyon ve AI hata durumları için test yok.
- **Erişilebilirlik.** 59 bileşenden sadece 23'ünde `aria-label` var. Kontrast, odak sırası ve ekran okuyucu denetimi yapılmalı.
- **Dev bileşenler.** `GymBuddyStudio.jsx` (1698 satır) ve `ActiveWorkoutModal.jsx` (1303 satır) bakımı zorlaştırıyor.
- **Klasör düzeni.** 13 MB zip, `.bat` ve `.vbs` dosyaları proje kökünde duruyor. Projenin bir kopyası da `Desktop\Fit_PWA_v0.6.0 (1)` içinde var. Hangisinin güncel olduğu netleştirilmeli.

## Plan
**Faz 1 — Güvence ve sunucu sağlamlığı ✅ tamamlandı (branch `faz1-saglamlastirma`)**
- [x] Mevcut iş anlamlı commit'lere bölündü.
- [x] Kota atomik: `consume_ai_credit` RPC'si (`supabase/ai_quota_v2.sql`) hakkı AI çağrısından önce, kullanıcı başına kilitli tek işlemde sayıp tüketiyor. RPC kurulmamışsa fonksiyon eski sayım yoluna düşüyor.
- [x] Pro durumu sunucuda: `entitlements` tablosu (istemci yazamaz). Limitler: misafir 10, ücretsiz 40, Pro 200/gün.
- [x] CORS izinli origin listesine kısıtlandı (site, önizleme, native, localhost, `ALLOWED_ORIGINS`).
- [x] Ölü Supabase Edge Function ve kullanılmayan `aiAsk` yardımcısı kaldırıldı.
- [x] AI fonksiyonu için kota ve CORS testleri eklendi.
- [x] OAuth deep link'i sağlamlaştırıldı: Supabase istemcisi PKCE akışında, URL'deki token'lar kabul edilmiyor. Yalnızca `auth-callback` yolu ve bu cihazda başlatılmış giriş akışı oturum açabiliyor (`src/lib/authDeepLink.js`).
- [x] Aile daveti artık otomatik katılmıyor: kullanıcı grup sahibinin adını görüp onaylıyor (`confirmAndJoinFamily`). Üye e-postaları saklanmıyor ve gösterilmiyor, beslenme paylaşımı varsayılan olarak kapalı (`supabase/family_privacy.sql`).

**Faz 2 — Monetizasyon kararı**
- Öneri: v1.0'ı ücretsiz yayınla ve Pro'yu "Beta — ücretsiz" diye sun. Abonelik dili (fiyat, "aboneliği yönet") arayüzden kalksın.
- v1.1'de RevenueCat ile IAP ekle. Aynı yetki tablosunu kullanır, iOS ve Android tek yerden yönetilir.

**Faz 3 — Kalite**
- Sentry ekle.
- Kritik akışlar için test yaz.
- Dil dosyalarını ayrı yükle.
- `ui-ux-pro-max` ile erişilebilirlik denetimi yap.
- Bağımsız güvenlik incelemesi yap.

**Faz 4 — Yayın (senin hesaplarınla)**
- Alan adı → Netlify → Supabase yönlendirme URL'leri.
- Supabase SQL Editor'de `supabase/ai_quota_v2.sql` ve `supabase/family_privacy.sql` dosyalarını çalıştır (`security_hardening.sql`'den sonra).
- Android'de `com.fitatelier.app://` özel şeması doğrulanmamış; başka bir uygulama aynı şemayı kaydedebilir (PKCE sayesinde ele geçirilen kod tek başına işe yaramaz). Kalıcı alan adı alınınca OAuth dönüşünü doğrulanmış App Link'e taşı: `https://<alan-adı>/auth-callback`, manifest'te `android:autoVerify="true"`, `assetlinks.json`'a SHA-256; iOS'ta Associated Domains (Universal Link).
- Netlify ortam değişkenleri (opsiyonel): `AI_PRO_DAILY_LIMIT` (varsayılan 200), `ALLOWED_ORIGINS` (kendi alan adın, virgülle ayrılmış).
- Hukuki metinler + **AI API anahtarı** (`GEMINI_API_KEY` fotoğraf analizi için zorunlu; `DEEPSEEK_API_KEY` yerel `.env`'de var, Netlify'a da girilmeli).
- Play/Apple hesapları → SHA-256 ve TEAMID → imzalı derleme → mağaza girişleri (`fit. yapılacaklar.txt` adım adım anlatıyor).
