# Yayın adımları: App Store ve Google Play (Mac gerekmez)

Sırayı bozma: her adım bir sonrakinin ihtiyacını karşılar. Gizli anahtarları sohbete veya dosyaya yazma, yalnızca belirtilen ekranlara gir.

## 1. Supabase (12 Aralık 2026'da proje adresi yanıt vermiyordu)
1. supabase.com panelinde projeyi aç, durdurulmuşsa **Resume project** de. Proje yoksa yenisini oluştur.
2. SQL Editor'de `supabase/` dosyalarını sırayla çalıştır: `schema.sql`, `family_migration.sql`, `security_hardening.sql`, `family_privacy.sql`, `ai_quota_v2.sql`, `release_hardening.sql`.
3. Authentication → Providers: **Email** ve **Anonymous sign-ins** açık olsun.
4. Authentication → URL Configuration: Site URL olarak canlı siteyi, Redirect URLs'e `https://SITE/**` ve `com.fitatelier.app://auth-callback` ekle.
5. Authentication → SMTP: kendi e-posta sunucunu gir. Supabase'in hazır e-postası yalnızca proje ekibine gönderir; bu adım olmadan kimse kayıt onayı alamaz.

Ücretsiz proje 7 gün az kullanılırsa durdurulur. Yayından önce ücretli plana geçmeyi düşün.

## 2. CAPTCHA (Cloudflare Turnstile, ücretsiz)
1. dash.cloudflare.com → Turnstile → Add widget. Hostname: canlı sitenin alan adı. Mod: Managed.
2. **Site key** 3. ve 4. adımda kullanılacak.
3. **Secret key** Supabase → Authentication → Attack Protection → Enable CAPTCHA → Turnstile alanına girilir. Bunu 3. adım yayına çıktıktan sonra aç.

## 3. Netlify
Siteyi GitHub deposuna bağla (dosya sürükleyerek yüklemede AI ve CAPTCHA fonksiyonları çalışmaz). Environment variables:
`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_TURNSTILE_SITE_KEY`, `GEMINI_API_KEY`, `DEEPSEEK_API_KEY`.
AI sağlayıcı panellerinde aylık harcama sınırı koy.

Kontrol: `https://SITE/.netlify/functions/captcha` boş sayfa açmalı; 404 veya 503 ise ayar eksik.

## 4. Apple ve GitHub
1. Apple Developer üyeliği (yıllık 99 USD). Identifiers'a `com.fitatelier.app` ekle.
2. App Store Connect → Apps → yeni uygulama: dil Türkçe, bundle ID `com.fitatelier.app`.
3. App Store Connect → Users and Access → Integrations → App Store Connect API: **Admin** yetkili anahtar oluştur, `.p8` dosyasını indir.
4. GitHub deposu → Settings → Secrets and variables → Actions:
   - **Secrets:** `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8` (dosyanın tüm içeriği)
   - **Variables:** `APPLE_TEAM_ID`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_TURNSTILE_SITE_KEY`; site adresi değişirse `VITE_API_BASE`

## 5. Build ve test
1. Kodu `main` dalına al. GitHub → Actions → iOS → Run workflow → **testflight**.
2. App Store Connect → TestFlight'ta build işlenince kendini iç test kullanıcısı yap, iPhone'a TestFlight uygulamasından kur.
3. Dene: misafir başla; kayıt ol ve e-postayı onayla; çıkış ve giriş; şifre sıfırla; AI koça soru sor (CAPTCHA); barkod; antrenman sırasında ekranı kilitle; uçak modunda aç; ikinci cihazda eşitleme; hesabı sil.

## 6. Google Play
1. Play Console hesabı (tek sefer 25 USD) ve yeni uygulama: dil Türkçe, ücretsiz.
2. İmza anahtarını bir kez oluştur ve **iki ayrı yerde yedekle**:
   `keytool -genkeypair -v -keystore fit-release.jks -alias fit -keyalg RSA -keysize 2048 -validity 10000`
   (Android Studio içindeki `jbr\bin\keytool.exe`). Anahtar ve şifre aynı olsun.
3. GitHub Secrets: `ANDROID_KEYSTORE_B64` (dosyanın base64 hali), `ANDROID_KEYSTORE_PASSWORD`.
4. Actions → Android → Run workflow. Çıkan `fit-android-N` paketindeki `.aab` dosyasını Play Console → Internal testing'e yükle. Play App Signing'i aç.
5. Görseller `store/android/`, metinler `MAGAZA_METINLERI.md`. Data Safety ve Health apps beyanı oradaki tabloda.

## 7. Yayın
Test temizse App Store Connect'te `MAGAZA_METINLERI.md` metinlerini, ekran görüntülerini, gizlilik adresini (`/gizlilik.html`) ve inceleme hesabını gir, build'i seçip incelemeye gönder. Gizlilik sayfasına önce veri sorumlusunun adını ve iletişim e-postasını ekle. App Store görselleri `store/ios/` klasöründe.

Google/Apple ile giriş ilk sürümde gizli. Supabase'de ikisini de kurunca `VITE_OAUTH_PROVIDERS=google,apple` ile açılır.
