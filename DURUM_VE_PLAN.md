# FIT. ATELIER — Durum Raporu ve Yol Planı (26 Aralık 2026)

## Ölçülen durum
| Kontrol | Sonuç |
|---|---|
| `npm test` | 124/124 test geçti |
| `npm run build` | Başarılı. Ana paket 400 KB (gzip 133 KB), CSS 150 KB |
| İnternetsiz açılış | Derlenmiş uygulama sunucu kapalıyken altı sekmede açılıyor |
| iOS derlemesi | GitHub Actions (macOS 26) üzerinde imzasız arşiv başarılı |
| Android derlemesi | APK ve AAB yerelde ve GitHub Actions'ta başarılı; emülatörde misafir akışı ve antrenman kaydı denendi |
| Mağaza görselleri | `store/` klasöründe, App Store ve Play boyutlarında |
| Denetim | Bağımsız güvenlik ve erişilebilirlik incelemesi yapıldı, önemli bulgular düzeltildi |

## Öne çıkan özellik: Günün kararı
`src/lib/decisions.js` antrenman, öğün, tartı ve uyku kayıtlarını birlikte okur, bugün için tek karar ve dayandığı rakamları verir. Telefonda çalışır; hesap, internet ve AI gerekmez. Kalori hedefi en fazla ±400 kcal oynar, bazalın altına inmez. 18 yaş altına ve zayıf kişiye kalori azaltma önermez; hızlı kilo kaybında uyarır.

Son paketler: TestFlight 1.0 (4) yüklendi. Android 4 numaralı paket `_teslim/fit-atelier-4-imzasiz.aab`, imzayı bekliyor (`tools/android-imzala.ps1`).

## Kodla çözülmeyen, yayından önce yapılması gerekenler
Adım adım: `YAYIN_ADIMLARI.md`. En önemlisi: **yeni sunucu kodu yayına çıkmadan önce SQL dosyaları çalıştırılmalı, yoksa AI özellikleri kapalı kalır** (kota okunamazsa istek artık reddediliyor).

## Bilinen eksikler
- İlk sürüm yalnızca Türkçe. Diğer dillerin dosyaları duruyor, içerik çevrilince açılır.
- Kayıt, şifre sıfırlama, Google/Apple girişi ve bulut eşitlemesi gerçek Supabase üzerinde denenmedi; yalnızca birim testleri var.
- Yeni SQL dosyası (`release_hardening.sql`) bir veritabanında çalıştırılıp denenmedi.
- Misafir AI hakkı yeni anonim kimlik açılarak yenilenebilir. CAPTCHA kodu hazır; Supabase'de açılmalı, AI sağlayıcısında harcama sınırı konmalı.
- E-postası onaylanmamış hesap uygulamadan silinince kaydı Supabase'de kalır; panelden silinmeli.
- CSP script için `'unsafe-inline'` içeriyor.

## Plan
**Faz 1 — Güvence ve sunucu sağlamlığı ✅ tamamlandı (branch `faz1-saglamlastirma`)**
- [x] Mevcut iş anlamlı commit'lere bölündü.
- [x] Kota atomik: `consume_ai_credit` RPC'si (`supabase/ai_quota_v2.sql`) hakkı AI çağrısından önce, kullanıcı başına kilitli tek işlemde sayıp tüketiyor. Kota okunamazsa istek reddediliyor (eski sayım yolu kaldırıldı, atlatılabiliyordu).
- [x] Pro durumu sunucuda: `entitlements` tablosu (istemci yazamaz). Limitler: misafir 10, ücretsiz 40, Pro 200/gün.
- [x] CORS izinli origin listesine kısıtlandı (site, önizleme, native, localhost, `ALLOWED_ORIGINS`).
- [x] Ölü Supabase Edge Function ve kullanılmayan `aiAsk` yardımcısı kaldırıldı.
- [x] AI fonksiyonu için kota ve CORS testleri eklendi.
- [x] OAuth deep link'i sağlamlaştırıldı: Supabase istemcisi PKCE akışında, URL'deki token'lar kabul edilmiyor. Yalnızca `auth-callback` yolu ve bu cihazda başlatılmış giriş akışı oturum açabiliyor (`src/lib/authDeepLink.js`).
- [x] Aile daveti artık otomatik katılmıyor: kullanıcı grup sahibinin adını görüp onaylıyor (`confirmAndJoinFamily`). Üye e-postaları saklanmıyor ve gösterilmiyor, beslenme paylaşımı varsayılan olarak kapalı (`supabase/family_privacy.sql`).

**Faz 2 — Ücretsiz beta ✅**
- [x] v1.0 ücretsiz beta; fiyat, Pro ve abonelik dili arayüzden kalktı.
- Sonraki sürüm: ücret alınacaksa RevenueCat ile IAP. `entitlements` tablosu hazır.

**Faz 3 — Kalite ✅**
- [x] Tüm ekranlar tek tasarım sistemine geçti, kullanılmayan stiller silindi.
- [x] Hata kaydı cihazda tutuluyor; `VITE_ERROR_ENDPOINT` verilirse oraya da gönderilir.
- [x] Antrenman, eşitleme, yedek, kota ve hesap ayrımı için testler.
- [x] Erişilebilirlik ve güvenlik denetimi.

**Faz 4 — Yayın (senin hesaplarınla)**
- Alan adı → Netlify → Supabase yönlendirme URL'leri.
- Supabase SQL Editor'de sırayla: `schema.sql`, `family_migration.sql`, `security_hardening.sql`, `family_privacy.sql`, `ai_quota_v2.sql`, `release_hardening.sql`. Eski davet kodları yenilenir.
- Supabase → Authentication: yönlendirme adreslerine site adresini ve `com.fitatelier.app://auth-callback` ekle; anonim giriş için CAPTCHA aç.
- AI sağlayıcısının panelinde aylık harcama sınırı koy.
- Android'de `com.fitatelier.app://` özel şeması doğrulanmamış; başka bir uygulama aynı şemayı kaydedebilir (PKCE sayesinde ele geçirilen kod tek başına işe yaramaz). Kalıcı alan adı alınınca OAuth dönüşünü doğrulanmış App Link'e taşı: `https://<alan-adı>/auth-callback`, manifest'te `android:autoVerify="true"`, `assetlinks.json`'a SHA-256; iOS'ta Associated Domains (Universal Link).
- Netlify ortam değişkenleri (opsiyonel): `AI_PRO_DAILY_LIMIT` (varsayılan 200), `ALLOWED_ORIGINS` (kendi alan adın, virgülle ayrılmış).
- Hukuki metinler + **AI API anahtarı** (`GEMINI_API_KEY` fotoğraf analizi için zorunlu; `DEEPSEEK_API_KEY` yerel `.env`'de var, Netlify'a da girilmeli).
- Play/Apple hesapları → SHA-256 ve TEAMID → imzalı derleme → mağaza girişleri (`fit. yapılacaklar.txt` adım adım anlatıyor).
