import React, { useState, useMemo } from 'react';
import {
  Mail,
  Lock,
  User,
  ArrowRight,
  Eye,
  EyeOff,
  ShieldCheck,
  CheckCircle2,
  Building2,
  Activity,
  Database,
  Check,
  Globe,
  Smartphone
} from 'lucide-react';
import { signin, signup, signinWithGoogle, signinWithApple, resetPassword, continueAsLocalUser } from '../lib/supabase.js';
import { getPendingFamilyInvite, capturePendingFamilyInviteFromUrl } from '../lib/familyPlan.js';
import { hasUnclaimedLegacyData } from '../lib/store.js';
import { useI18n } from '../lib/i18n.js';
import LegalModal from './LegalModal.jsx';

const translateError = (msg = '') => {
  const m = msg.toLowerCase();
  if (m.includes('invalid login'))
    return 'Girdiğiniz e-posta adresi veya şifre hatalı. Lütfen bilgilerinizi kontrol edin.';
  if (m.includes('email not confirmed'))
    return 'E-posta adresiniz henüz doğrulanmamış. Lütfen gelen kutunuzu kontrol edin.';
  if (m.includes('already registered') || m.includes('already been registered'))
    return 'Bu e-posta adresiyle kayıtlı bir hesap zaten mevcut. "Oturum Aç" sekmesinden giriş yapabilirsiniz.';
  if (m.includes('password should be'))
    return 'Şifreniz güvenlik standartları gereği en az 6 karakter olmalıdır.';
  if (m.includes('rate limit'))
    return 'Çok fazla deneme yapıldı. Güvenliğiniz için lütfen 1 dakika bekleyin.';
  if (m.includes('provider is not enabled'))
    return 'Seçilen sosyal giriş sağlayıcısı (Google / Apple) henüz Supabase üzerinde aktif edilmemiş. E-posta ile giriş yapabilir veya yerel modda devam edebilirsiniz.';
  if (m.includes('fetch'))
    return 'Sunucu bağlantısı kurulamadı. Lütfen internet bağlantınızı kontrol edin.';
  return msg || 'İşlem sırasında beklenmeyen bir hata oluştu.';
};

const CORP_COPY = {
  tr: {
    brandSub: 'KİŞİSEL SPOR, BESLENME & GYM BUDDY KULÜBÜ',
    sslBadge: 'Ücretsiz · Reklamsız · Çevrimdışı Çalışır',
    heroTitle: 'Antrenmanını Seç, Beslenmeni Kur, Arkadaşınla Yarış! 🔥',
    heroLead:
      'Boy ve kilona göre kişisel beslenme programını saniyeler içinde çıkar, 133+ resimli egzersizle antrenmanını yap, su ve protein hedefini tutturup her gün seviye atla!',
    pillar1Title: '🏋️ Evde veya Salonda Hazır Antrenmanlar',
    pillar1Desc: 'Adım adım hareket çizimleri, otomatik dinlenme sayacı ve ağırlık rekoru (PR) takibi.',
    pillar2Title: '🥗 Boy-Kilona Göre Beslenme Programı',
    pillar2Desc: 'Sevdiğin yemekleri söyle, sana özel 4 öğünlük Türk mutfağı beslenme programın hazır olsun.',
    pillar3Title: '🤝 Gym Buddy ile Canlı Takip & İddia',
    pillar3Desc: 'Arkadaşınla birbirinizin antrenman serisini ve günlük beslenme uyumunu canlı görün.',
    tabSignin: 'Giriş Yap',
    tabSignup: 'Yeni Hesap Aç',
    signinTitle: 'Tekrar Hoş Geldin Şampiyon! 👋',
    signinSub: 'Bulut hesabınla giriş yap veya tek dokunuşla hemen spora başla.',
    signupTitle: 'Yeni Sporcu Hesabı Aç 🚀',
    signupSub: 'Verilerini bulutta yedeklemek ve arkadaşlarınla eşleşmek için ücretsiz kayıt ol.',
    resetTitle: 'Şifreni Sıfırla',
    resetSub: 'E-posta adresini yaz, şifre sıfırlama bağlantısını hemen gönderelim.',
    firstName: 'Adın',
    lastName: 'Soyadın (İsteğe bağlı)',
    firstNamePh: 'Örn: Eren',
    lastNamePh: 'Örn: Yalçın',
    emailLabel: 'E-posta Adresin',
    emailPh: 'sporcu@gmail.com',
    passwordLabel: 'Şifre',
    passwordConfirmLabel: 'Şifre Tekrar',
    passwordPh: '••••••••',
    forgotBtn: 'Şifremi Unuttum',
    ruleLength: 'En az 6 karakter',
    ruleAlphaNum: 'Harf ve rakam içerir',
    ruleMatch: 'Şifreler eşleşiyor',
    termsPrefix: '',
    termsPrivacy: 'Gizlilik Politikası (KVKK)',
    termsMid: ' ve ',
    termsService: 'Kullanım Koşulları',
    termsSuffix: ' metinlerini okudum, onaylıyorum.',
    termsError: 'Kayıt olmak için lütfen Kullanım Koşulları ve Gizlilik kutucuğunu işaretle.',
    pwMismatchError: 'Girdiğin şifreler birbiriyle eşleşmiyor.',
    nameError: 'Lütfen adını gir.',
    emailError: 'Lütfen geçerli bir e-posta adresi gir.',
    pwShortError: 'Şifren en az 6 karakter olmalıdır.',
    submitSignin: 'Giriş Yap ve Antrenmana Dön',
    submitSignup: 'Hesabımı Aç ve Başla',
    submitReset: 'Sıfırlama Bağlantısı Gönder',
    orDivider: 'VEYA SOSYAL HESAP İLE GİRİŞ',
    googleBtn: 'Google ile Giriş',
    appleBtn: 'Apple ile Giriş',
    localBtnSaved: '🚀 Kayıtlı Sporcu Profilimle Hemen Gir',
    localBtnNew: '⚡ Üyeliksiz Hemen Başla (Tek Dokunuş)',
    backToSignin: '← Giriş ekranına dön'
  },
  en: {
    brandSub: 'PERSONAL WORKOUT, NUTRITION & GYM BUDDY CLUB',
    sslBadge: 'Free · Ad-Free · Works Offline',
    heroTitle: 'Train Smart, Eat Right & Compete with Your Gym Buddy! 🔥',
    heroLead:
      'Generate your custom meal plan from your height & weight, follow 133+ illustrated exercises, hit your protein & water goals, and level up every day!',
    pillar1Title: '🏋️ Home & Gym Workout Programs',
    pillar1Desc: 'Step-by-step exercise illustrations, auto rest timer, and personal record (PR) tracking.',
    pillar2Title: '🥗 Custom Meal Plans & Macro Tracker',
    pillar2Desc: 'Tell us what you like to eat and get a personalized daily meal plan & tracker.',
    pillar3Title: '🤝 Live Gym Buddy Squad & Wagers',
    pillar3Desc: 'Share your workout streak and daily meal plan adherence live with your friends.',
    tabSignin: 'Sign In',
    tabSignup: 'Create Account',
    signinTitle: 'Welcome Back, Champ! 👋',
    signinSub: 'Sign in to sync your workouts or jump straight in with 1 tap.',
    signupTitle: 'Create Athlete Account 🚀',
    signupSub: 'Back up your progress in the cloud and connect with your Gym Buddies.',
    resetTitle: 'Reset Password',
    resetSub: 'Enter your email address to receive a password reset link.',
    firstName: 'First Name',
    lastName: 'Last Name (Optional)',
    firstNamePh: 'e.g. Alex',
    lastNamePh: 'e.g. Morgan',
    emailLabel: 'Email Address',
    emailPh: 'athlete@gmail.com',
    passwordLabel: 'Password',
    passwordConfirmLabel: 'Confirm Password',
    passwordPh: '••••••••',
    forgotBtn: 'Forgot Password?',
    ruleLength: 'At least 6 characters',
    ruleAlphaNum: 'Letters & numbers',
    ruleMatch: 'Passwords match',
    termsPrefix: 'I agree to the ',
    termsPrivacy: 'Privacy Policy',
    termsMid: ' and ',
    termsService: 'Terms of Service',
    termsSuffix: '.',
    termsError: 'Please accept the Terms and Privacy Policy to create an account.',
    pwMismatchError: 'The passwords you entered do not match.',
    nameError: 'Please enter your name.',
    emailError: 'Please enter a valid email address.',
    pwShortError: 'Your password must be at least 6 characters long.',
    submitSignin: 'Sign In & Start Training',
    submitSignup: 'Create Account & Start',
    submitReset: 'Send Reset Link',
    orDivider: 'OR CONTINUE WITH SOCIAL',
    googleBtn: 'Continue with Google',
    appleBtn: 'Continue with Apple',
    localBtnSaved: '🚀 Continue with Saved Athlete Profile',
    localBtnNew: '⚡ Start Immediately Without Account',
    backToSignin: '← Back to Sign In'
  }
};

export default function AuthScreen() {
  const { lang, setLang, languages } = useI18n();
  const c = CORP_COPY[lang] || CORP_COPY.en;

  const [mode, setMode] = useState('signin'); // 'signin' | 'signup' | 'reset'
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [legalModalType, setLegalModalType] = useState(null);
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const hasLegacy = useMemo(() => hasUnclaimedLegacyData(), []);
  const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const isPwLenOk = password.length >= 6;
  const isPwAlphaNum = /[A-Za-z]/.test(password) && /[0-9!@#$%^&*._-]/.test(password);
  const isPwMatch = password.length > 0 && password === passwordConfirm;

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError('');
    setInfo('');
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');

    const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();

    if (mode === 'signup' && firstName.trim().length < 2) {
      return setError(c.nameError);
    }
    if (!isEmailValid) {
      return setError(c.emailError);
    }
    if (mode !== 'reset' && !isPwLenOk) {
      return setError(c.pwShortError);
    }
    if (mode === 'signup' && password !== passwordConfirm) {
      return setError(c.pwMismatchError);
    }
    if (mode === 'signup' && !acceptedTerms) {
      return setError(c.termsError);
    }

    setBusy(true);
    try {
      if (mode === 'signin') {
        await signin(email.trim(), password);
      } else if (mode === 'signup') {
        const res = await signup(email.trim(), password, fullName);
        if (res?.message && !res?.loggedIn) setInfo(res.message);
      } else {
        await resetPassword(email.trim());
        setInfo('Şifre sıfırlama bağlantısı e-posta adresinize gönderildi.');
      }
    } catch (err) {
      setError(translateError(err.message));
    } finally {
      setBusy(false);
    }
  };

  const handleOAuth = async (provider) => {
    setError('');
    try {
      if (provider === 'apple') {
        await signinWithApple();
      } else {
        await signinWithGoogle();
      }
    } catch (err) {
      setError(translateError(err.message));
    }
  };

  const handleInstantLocal = () => {
    const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();
    continueAsLocalUser(fullName || 'Sporcu');
  };

  return (
    <div className="fx-corpAuth fx-atelierAuth">
      {/* Sıfır Izgara / Sıfır Klişe: Sadece Organik Işık Hüzmesi ve Dev Heykelsi Tipografi */}
      <div className="fx-atelierBackdrop" aria-hidden="true">
        <div className="fx-atelierBeam" />
        <span className="fx-atelierWatermark">ATELIER</span>
      </div>

      {/* Üst Kinetik Editoryal Şerit (Kinetic Ticker) */}
      <div className="fx-kineticTicker" aria-hidden="true">
        <div className="fx-kineticTrack">
          <span>FIT. ATELIER // PRIVATE ATHLETIC CLUB</span>
          <span>•</span>
          <span>1RM PROGRESSIVE OVERLOAD</span>
          <span>•</span>
          <span>ADAPTIVE TDEE CALIBRATION</span>
          <span>•</span>
          <span>ADONIS 1.618 SYMMETRY</span>
          <span>•</span>
          <span>INTERMITTENT FASTING & AUTOPHAGY</span>
          <span>•</span>
          <span>FIT. ATELIER // PRIVATE ATHLETIC CLUB</span>
          <span>•</span>
          <span>1RM PROGRESSIVE OVERLOAD</span>
          <span>•</span>
          <span>ADAPTIVE TDEE CALIBRATION</span>
        </div>
      </div>

      {/* Üst Kurumsal Bar */}
      <header className="fx-corpTopbar">
        <div className="fx-corpBrand">
          <div className="fx-logo fx-atelierLogo">
            FIT<span>.</span>
          </div>
          <span className="fx-corpDivider" />
          <span className="fx-corpBrandSub">{c.brandSub}</span>
        </div>

        <div className="fx-corpTopRight">
          <span className="fx-corpSslBadge">
            <ShieldCheck size={14} /> {c.sslBadge}
          </span>
          <div className="fx-authLangBar" role="group" aria-label="Language">
            {languages.map((l) => (
              <button
                key={l.code}
                type="button"
                className={`fx-authLangBtn ${lang === l.code ? 'active' : ''}`}
                onClick={() => setLang(l.code)}
              >
                <span>{l.flag}</span> <b>{l.short}</b>
              </button>
            ))}
          </div>
        </div>
      </header>

      <div className="fx-corpMainGrid">
        {/* SOL PANEL: EDİTORYAL ATLETİK MANİFESTO & HEYKELSİ VERİ BLOKLARI */}
        <section className="fx-corpInfoCol">
          <div className="fx-corpInfoInner">
            <span className="fx-atelierIssueTag">EDITION 026 // PERFORMANCE ATELIER</span>
            <h1 className="fx-corpHeadline fx-atelierHeroTitle">{c.heroTitle}</h1>
            <p className="fx-corpLead">{c.heroLead}</p>

            {/* Yüksek Kontrastlı Editoryal Stat Plakaları (Solar Corsa + Raw Ivory + Titanium) */}
            <div className="fx-atelierStatTotem">
              <div className="fx-totemBlock fx-totemBlock--solar">
                <small>[01 // RECOVERY]</small>
                <strong>94%</strong>
                <span>CNS Readiness</span>
              </div>
              <div className="fx-totemBlock fx-totemBlock--ivory">
                <small>[02 // METABOLIC]</small>
                <strong>2,480</strong>
                <span>kcal · 185g Pro</span>
              </div>
              <div className="fx-totemBlock fx-totemBlock--titanium">
                <small>[03 // PROPORTION]</small>
                <strong>1.618</strong>
                <span>Adonis Index</span>
              </div>
            </div>

            <div className="fx-corpPillars">
              <div className="fx-corpPillarItem fx-atelierPillar">
                <span className="fx-pillarNum">01</span>
                <div>
                  <h3>{c.pillar1Title}</h3>
                  <p>{c.pillar1Desc}</p>
                </div>
              </div>

              <div className="fx-corpPillarItem fx-atelierPillar">
                <span className="fx-pillarNum">02</span>
                <div>
                  <h3>{c.pillar2Title}</h3>
                  <p>{c.pillar2Desc}</p>
                </div>
              </div>

              <div className="fx-corpPillarItem fx-atelierPillar">
                <span className="fx-pillarNum">03</span>
                <div>
                  <h3>{c.pillar3Title}</h3>
                  <p>{c.pillar3Desc}</p>
                </div>
              </div>
            </div>

            <div className="fx-corpMetricsFooter">
              <div>
                <strong>ISO / RLS</strong>
                <span>Veri İzolasyonu</span>
              </div>
              <div>
                <strong>iOS & Android</strong>
                <span>Native PWA / Capacitor</span>
              </div>
              <div>
                <strong>4 Dil</strong>
                <span>TR · EN · DE · ES</span>
              </div>
            </div>
          </div>
        </section>

        {/* SAĞ PANEL: KURUMSAL GİRİŞ & KAYIT FORMU */}
        <section className="fx-corpFormCol">
          <div className="fx-corpCard">
            {mode !== 'reset' && (
              <button
                type="button"
                className="fx-instantStartHeroBtn"
                onClick={handleInstantLocal}
              >
                <div className="fx-instantStartHeroText">
                  <span className="fx-instantStartTag">⚡ ŞİFRESİZ · TEK DOKUNUŞ</span>
                  <strong>{hasLegacy ? c.localBtnSaved : c.localBtnNew}</strong>
                </div>
                <ArrowRight size={20} />
              </button>
            )}

            {mode !== 'reset' && (
              <div className="fx-corpTabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signin'}
                  className={mode === 'signin' ? 'active' : ''}
                  onClick={() => switchMode('signin')}
                >
                  {c.tabSignin}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signup'}
                  className={mode === 'signup' ? 'active' : ''}
                  onClick={() => switchMode('signup')}
                >
                  {c.tabSignup}
                </button>
              </div>
            )}

            <div className="fx-corpCardHead">
              <h2>
                {mode === 'signin'
                  ? c.signinTitle
                  : mode === 'signup'
                    ? c.signupTitle
                    : c.resetTitle}
              </h2>
              <p>
                {mode === 'signin'
                  ? c.signinSub
                  : mode === 'signup'
                    ? c.signupSub
                    : c.resetSub}
              </p>
            </div>

            <form onSubmit={submit} className="fx-corpForm" noValidate>
              {mode === 'signup' && (
                <div className="fx-corpNameGrid">
                  <label className="fx-corpField">
                    <span>{c.firstName} *</span>
                    <div className="fx-corpInputBox">
                      <User size={16} />
                      <input
                        type="text"
                        autoComplete="given-name"
                        placeholder={c.firstNamePh}
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                      />
                    </div>
                  </label>
                  <label className="fx-corpField">
                    <span>{c.lastName}</span>
                    <div className="fx-corpInputBox">
                      <input
                        type="text"
                        autoComplete="family-name"
                        placeholder={c.lastNamePh}
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                      />
                    </div>
                  </label>
                </div>
              )}

              <label className="fx-corpField">
                <span>{c.emailLabel} *</span>
                <div className="fx-corpInputBox">
                  <Mail size={16} />
                  <input
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    placeholder={c.emailPh}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                  {isEmailValid && <CheckCircle2 size={16} className="fx-validTick" />}
                </div>
              </label>

              {mode !== 'reset' && (
                <label className="fx-corpField">
                  <div className="fx-corpLabelRow">
                    <span>{c.passwordLabel} *</span>
                    {mode === 'signin' && (
                      <button
                        type="button"
                        className="fx-corpForgotLink"
                        onClick={() => switchMode('reset')}
                      >
                        {c.forgotBtn}
                      </button>
                    )}
                  </div>
                  <div className="fx-corpInputBox">
                    <Lock size={16} />
                    <input
                      type={showPw ? 'text' : 'password'}
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                      placeholder={c.passwordPh}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      className="fx-pwToggle"
                      onClick={() => setShowPw((v) => !v)}
                      aria-label="Toggle password"
                    >
                      {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </label>
              )}

              {mode === 'signup' && (
                <>
                  <label className="fx-corpField">
                    <span>{c.passwordConfirmLabel} *</span>
                    <div className="fx-corpInputBox">
                      <Lock size={16} />
                      <input
                        type={showPw ? 'text' : 'password'}
                        autoComplete="new-password"
                        placeholder={c.passwordPh}
                        value={passwordConfirm}
                        onChange={(e) => setPasswordConfirm(e.target.value)}
                      />
                      {isPwMatch && <CheckCircle2 size={16} className="fx-validTick" />}
                    </div>
                  </label>

                  {/* Kurumsal Şifre Güvenlik Politikası Kontrol Listesi */}
                  <div className="fx-corpPolicyChecklist">
                    <div className={isPwLenOk ? 'ok' : ''}>
                      <Check size={13} /> <span>{c.ruleLength}</span>
                    </div>
                    <div className={isPwAlphaNum ? 'ok' : ''}>
                      <Check size={13} /> <span>{c.ruleAlphaNum}</span>
                    </div>
                    <div className={isPwMatch ? 'ok' : ''}>
                      <Check size={13} /> <span>{c.ruleMatch}</span>
                    </div>
                  </div>

                  {/* Resmi KVKK / GDPR ve Kullanıcı Sözleşmesi Onay Kutusu */}
                  <label className="fx-corpConsentRow">
                    <input
                      type="checkbox"
                      checked={acceptedTerms}
                      onChange={(e) => setAcceptedTerms(e.target.checked)}
                    />
                    <span>
                      {c.termsPrefix}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setLegalModalType('privacy');
                        }}
                        style={{ background: 'none', border: 'none', color: '#ff6b35', textDecoration: 'underline', padding: 0, cursor: 'pointer', font: 'inherit' }}
                      >
                        {c.termsPrivacy}
                      </button>
                      {c.termsMid}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setLegalModalType('terms');
                        }}
                        style={{ background: 'none', border: 'none', color: '#ff6b35', textDecoration: 'underline', padding: 0, cursor: 'pointer', font: 'inherit' }}
                      >
                        {c.termsService}
                      </button>
                      {c.termsSuffix}
                    </span>
                  </label>
                </>
              )}

              {error && <div className="fx-alert fx-alert--error">{error}</div>}
              {info && <div className="fx-alert fx-alert--ok">{info}</div>}

              <button
                type="submit"
                className="fx-corpSubmitBtn"
                disabled={busy}
              >
                <span>
                  {busy
                    ? '...'
                    : mode === 'signin'
                      ? c.submitSignin
                      : mode === 'signup'
                        ? c.submitSignup
                        : c.submitReset}
                </span>
                {!busy && <ArrowRight size={17} />}
              </button>
            </form>

            {mode !== 'reset' ? (
              <>
                {(capturePendingFamilyInviteFromUrl() || getPendingFamilyInvite()) && (
                  <div
                    className="fx-familyInviteAuthNotice"
                    style={{
                      marginTop: 12,
                      padding: '10px 12px',
                      borderRadius: 12,
                      background: 'rgba(16, 185, 129, 0.1)',
                      border: '1px solid rgba(16, 185, 129, 0.28)',
                      color: '#34d399',
                      fontSize: 12,
                      fontWeight: 600,
                      textAlign: 'center'
                    }}
                  >
                    🎁 Aile Planı Daveti ({getPendingFamilyInvite()}): Giriş yaptıktan sonra grup sahibini görüp onaylayarak katılabilirsin.
                  </div>
                )}

                <div className="fx-corpDividerText">
                  <span>{c.orDivider}</span>
                </div>

                <div className="fx-corpAltActions">
                  <div
                    className="fx-corpOAuthRow"
                    style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}
                  >
                    <button type="button" className="fx-corpSecondaryBtn" onClick={() => handleOAuth('google')}>
                      <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
                        <path
                          fill="#FFC107"
                          d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
                        />
                        <path
                          fill="#FF3D00"
                          d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
                        />
                        <path
                          fill="#4CAF50"
                          d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"
                        />
                        <path
                          fill="#1976D2"
                          d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
                        />
                      </svg>
                      <span>{c.googleBtn}</span>
                    </button>

                    <button type="button" className="fx-corpSecondaryBtn" onClick={() => handleOAuth('apple')}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09l.01-.01ZM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25Z" />
                      </svg>
                      <span>{c.appleBtn}</span>
                    </button>
                  </div>

                  <button type="button" className="fx-corpSecondaryBtn" onClick={handleInstantLocal}>
                    <Smartphone size={16} />
                    <span>{hasLegacy ? c.localBtnSaved : c.localBtnNew}</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="fx-authSwitch" style={{ marginTop: 14 }}>
                <button type="button" onClick={() => switchMode('signin')}>
                  {c.backToSignin}
                </button>
              </div>
            )}
          </div>
        </section>
      </div>

      {legalModalType && (
        <LegalModal
          type={legalModalType}
          onClose={() => setLegalModalType(null)}
        />
      )}
    </div>
  );
}
