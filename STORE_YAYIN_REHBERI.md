# FIT. ATELIER — App Store & Google Play Yayın Rehberi

Kod tarafı, ikon boyutları, yasal metinler, KVKK/GDPR veri silme, 4 kişilik Aile Planı ve Google/Apple OAuth altyapısı üretime hazır duruma getirildi. Yayına çıkmak için kalan dış servis ve mağaza adımları aşağıdadır:

---

## 1. API & Veritabanı Ayarları (Tek Kalan Yapılandırma)

### A. AI API Anahtarları (Netlify / Sunucu Ortam Değişkenleri)
İstemci kodunda hiçbir API anahtarı saklanmaz. Tüm AI çağrıları `netlify/functions/fit-coach.js` üzerinden geçer:
1. Netlify Dashboard → **Site configuration → Environment variables** bölümüne girin:
   - `GEMINI_API_KEY` (Yemek fotoğrafı analizi, barkod/tarif destekleri ve sohbet yedeği için)
   - `DEEPSEEK_API_KEY` *(opsiyonel)* (Metin koçluk yanıtları için birincil hızlı model)
2. Yerelde test etmek isterseniz proje kökündeki `.env` içine ekleyebilirsiniz (`vite.config.js` içindeki dev middleware otomatik proxy yapar).

### B. Supabase SQL & OAuth Sağlayıcıları
1. **Temel Şema:** Supabase Dashboard → SQL Editor içinde `supabase/schema.sql` dosyasını çalıştırın (`fit_data`, `ai_usage`, `delete_my_account()`).
2. **Aile Planı (4 Kişilik Çoklu Hesap) Şeması:** Yine SQL Editor içinde `supabase/family_migration.sql` dosyasını çalıştırın (`family_groups`, `family_members`, RPC fonksiyonları).
3. **Google & Apple SSO:**
   - Supabase Dashboard → **Authentication → Providers → Google**: Google Cloud OAuth Client ID/Secret ekleyin.
   - Supabase Dashboard → **Authentication → Providers → Apple**: Apple Developer Service ID + Private Key (p8) ekleyin.
   - **Redirect URLs** listesine canlı domaininizi (ör. `https://siteniz.netlify.app/**`) ve native paket kullanıyorsanız `com.fitatelier.app://**` ekleyin.

---

## 2. Apple App Store Connect (iOS Yayını)

### A. Native Paketleme (`ios/` Xcode Projesi Hazır)
`@capacitor/ios`, `@capacitor/app` paketleri ve `ios/` Xcode projesi oluşturuldu; `1024×1024` alfa kanalsız uygulama ikonu (`AppIcon.appiconset`), `NSCameraUsageDescription`, `NSPhotoLibraryUsageDescription`, `ITSAppUsesNonExemptEncryption=false` ve `com.fitatelier.app://` OAuth URL şeması `ios/App/App/Info.plist` içine otomatik tanımlandı:
```bash
npm run cap:sync
npm run cap:open:ios
```
1. **Bundle Identifier:** `com.fitatelier.app` (`capacitor.config.json` ile aynı).
2. **Capabilities:** Xcode → Signing & Capabilities içinden **Team** seçilir, **Sign in with Apple** ve **Associated Domains** (`applinks:siteniz.com`) eklenir.
3. **Universal Links:** Apple Developer Team ID'nizi `public/.well-known/apple-app-site-association` dosyasındaki `TEAMID` yerine yazıp canlı sitenizi deploy edin.

### B. App Store İnceleme Kontrol Listesi
- **Guideline 5.1.1(v) Hesap Silme:** **Ayarlar → Hesap ve veriler → Hesabımı ve verilerimi sil** hem bulut hesaplarını (`delete_my_account`) hem yerel/çevrimdışı hesapları kalıcı siler (`SİL`, `SIL` veya `DELETE` onayını kabul eder).
- **Gizlilik URL:** `https://siteniz.com/gizlilik.html`
- **Tıbbi Uyarı:** Hem `gizlilik.html`, `kosullar.html` hem uygulama içi `LegalModal` üzerinde yer alır (fitness/sağlık kategorisi gerekliliği).

---

## 3. Google Play Console (Android Yayını)

### Seçenek A: Capacitor Android (`android/` Projesi Hazır — Önerilen Native AAB)
`@capacitor/android` ve `android/` klasörü oluşturuldu; kamera/bildirim izinleri (`CAMERA`, `POST_NOTIFICATIONS`, `SCHEDULE_EXACT_ALARM`), `com.fitatelier.app://` OAuth deep-linkleri, App Links filtreleri ve uygulama ikonları (`mipmap-*`) `android/app/src/main/AndroidManifest.xml` içine hazırlandı:
```bash
npm run cap:sync
npm run cap:open:android
```
Android Studio → **Build → Generate Signed Bundle / APK → Android App Bundle (.aab)**.

### Seçenek B: Trusted Web Activity (Bubblewrap / PWABuilder)
1. Canlı HTTPS PWA adresinizi [PWABuilder](https://www.pwabuilder.com) veya `@bubblewrap/cli` aracına verin (`public/manifest.webmanifest` tam Play Store uyumludur: `192×192`, `512×512 any`, `512×512 maskable`).
2. Play Console → App Signing'den aldığınız **SHA-256 parmak izini** `public/.well-known/assetlinks.json` dosyasına yapıştırıp deploy edin (URL çubuğunun kalkması için).

### Play Console Varlıkları & Veri Güvenliği (Data Safety)
- **Uygulama İkonu (512×512 PNG):** `public/icons/app-icon.png` (ve Adaptive için `public/icons/icon-maskable-512.png`).
- **Gizlilik Politikası URL:** `https://siteniz.com/gizlilik.html`
- **Hesap Silme URL:** `https://siteniz.com/#settings` veya gizlilik sayfasındaki adımlar.
- **Data Safety Beyanı:** Hesap E-postası (Hesap yönetimi + Aile koltuğu, şifreli aktarım, satılmaz), Sağlık/Fitness Aktivite Verileri (uygulama işlevselliği, kullanıcı isteğiyle silinebilir), İsteğe bağlı Fotoğraf (yalnızca yemek fotoğrafı AI analizi anlık işlenir; ilerleme fotoğrafları cihaz içi saklanır).


---

## 4. 18 Kasım 2026 — Mağaza İncelemesi Öncesi Yapılan Düzeltmeler

| Alan | Değişiklik |
|---|---|
| Güvenlik / maliyet | `fit-coach` fonksiyonu artık `local:` belirteçlerini reddediyor (önceden herkes sınırsız AI çağırabiliyordu). Misafirler ayrı bir **Supabase anonim oturumu** ile doğrulanıyor, günlük limit `AI_GUEST_DAILY_LIMIT` (varsayılan 10). |
| App Store 5.1.2(i) | İlk AI isteğinden önce, verinin **Google Gemini / DeepSeek**'e gönderildiğini açıklayan onay penceresi (`src/lib/api.js`). Hesap silmede onay ve misafir AI kimliği de silinir. |
| Native giriş | Google/Apple girişi artık **sistem tarayıcısında** açılıyor (`@capacitor/browser`); Google'ın WebView engeli (`disallowed_useragent`) aşıldı, dönüş `com.fitatelier.app://auth-callback`. |
| iOS | `PrivacyInfo.xcprivacy` eklendi (Xcode projesine bağlı), `UIRequiredDeviceCapabilities` → `arm64`, iPhone yalnızca dikey. |
| Android | `SCHEDULE_EXACT_ALARM` kaldırıldı (Play politikası; hatırlatıcılar `allowWhileIdle` ile çalışır), `keystore.properties` tabanlı release imzası eklendi. |

Kurulum: `npm install` → `npm run cap:sync` → Supabase'de **Anonymous sign-ins** açık olmalı.


---

## 5. 18 Kasım 2026 — 2. Tur: Ürün, Tasarım ve Güvenlik

| Alan | Değişiklik |
|---|---|
| Mağaza (3.1.1) | Ödeme altyapısı olmadan gösterilen fiyatlı "Atelier Black ₺129/ay" vb. tüm metinler kaldırıldı; model tutarlı: **Açık Beta, her şey ücretsiz**, adil kullanım AI limiti sunucuda. Test ile korunuyor. |
| Tasarım | Varsayılan tema **koyu** (tutarlı, premium). Açık temadaki okunmayan metinler kontrast denetimiyle düzeltildi; onboarding açık temada da koyu. Giriş ekranında form ilk ekranda. Üst bar dar ekranda taşmıyor. Araçlar (1RM, TDEE, Hidrasyon, Adonis, Genetik, Form) mobilde tek sütun. Tekrarlayan alt çubuk kaldırıldı, FAB ikonlaştı. |
| Ana Sayfa | Program kataloğu **Antrenman → Programlar** sekmesine taşındı; Ana Sayfa = bugünün antrenmanı, halkalar, görevler, toparlanma. |
| Beslenme | 37 → **283 besin** (Türk mutfağı, fast food, çorba, tatlı, içecek, takviye), Türkçe karakter duyarsız akıllı arama, **Open Food Facts paketli ürün araması**, günlük kayıt ilk ekranda. |
| Barkod | iOS WebView'de BarcodeDetector yok → **ZXing WASM yedeği** (uygulamaya gömülü, çevrimdışı). |
| Paylaşım/Dışa aktarma | WebView'ler indirme bağlantısını yok sayar → `@capacitor/filesystem` + `@capacitor/share` ile yerel paylaşım menüsü (yedek, hikaye kartı, pasaport, düello kartı). |
| Android | Donanım geri tuşu: pencereyi kapat → Ana Sayfa → uygulamayı arka plana al. |
| Gizlilik | Yazı tipleri pakette (Google Fonts isteği yok). AI onayı Ayarlar'dan geri alınabilir. Gizlilik metni Open Food Facts araması ve misafir anonim oturumunu açıklıyor. |
| Güvenlik | `supabase/security_hardening.sql`, web için CSP/HSTS/X-Frame başlıkları, misafir AI kullanımı için onay. |
| Performans | iOS'ta odakta yakınlaştırmayı önlemek için mobilde input 16px; `prefers-reduced-motion` desteği. |


---

## 6. 3. Tur — Son Kontrolde Bulunanlar

| Sorun | Çözüm |
|---|---|
| **Hiçbir açılır pencerenin (abonelik, gizlilik, barkod, seri kasası, pasaport, hikaye kartı, düello) stili yoktu**; pencereler sayfanın en altına sıradan blok olarak düşüyordu. | Ortak modal katmanı: karartılmış arka plan, telefonda alttan açılan sayfa, kapat düğmesi, açıkken alt menü gizlenir. |
| iOS'ta koyu zemin üstünde saat/pil siyah kalıp görünmeyecekti. | `@capacitor/status-bar`: tema ile senkron (koyu temada açık yazı). |
| iOS'ta `navigator.vibrate` yok, titreşimler hiç çalışmıyordu. | `@capacitor/haptics` (set, zamanlayıcı, tamamlama). |
| Telefon kilitliyken dinlenme süresi bitince haber verilmiyordu. | Yerel bildirim ile "Dinlenme bitti" uyarısı (izin verilmişse). |
| Android bildirim ikonu renkli olduğu için beyaz kare görünecekti. | Tek renk `ic_stat_fit` ikonu. |
| Çentik / Dynamic Island payı yoktu (`contentInset: always` ile çift boşluk riski). | `contentInset: never` + tüm üst/alt çubuklarda `safe-area` payı. |
| iPad'de ayrı düzen ve ekran görüntüsü zorunluluğu. | Uygulama yalnızca iPhone (iPad'de iPhone modunda çalışır). |
| Mağaza puanı yok. | 3., 12. ve 40. antrenmandan sonra sistem puanlama penceresi (`@capacitor-community/in-app-review`). |
| Squad davet/düello paylaşımı Android WebView'de yalnızca panoya kopyalıyordu. | Yerel paylaşım sayfası. |
