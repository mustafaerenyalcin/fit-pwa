import React, { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { signin, signup, signinWithGoogle, signinWithApple, resetPassword, continueAsLocalUser, updatePassword, readAuthStart, clearAuthStart } from '../lib/supabase.js';
import { getPendingFamilyInvite } from '../lib/familyPlan.js';
import { guestSummary, hasUnclaimedLegacyData, setGuestClaim } from '../lib/store.js';
import { authCopy, authErrorKey } from '../lib/authCopy.js';
import { useI18n } from '../lib/i18n.js';
import { Card, Field, Segmented } from './ui.jsx';
import LegalModal from './LegalModal.jsx';

const MIN_PASSWORD = 8;

function PasswordField({ c, label, value, onChange, autoComplete, hint }) {
  const [show, setShow] = useState(false);
  return (
    <div className="dz-pw">
      <Field label={label} hint={hint}>
        <input
          className="dz-input"
          type={show ? 'text' : 'password'}
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required
        />
      </Field>
      <button type="button" className="dz-iconBtn" onClick={() => setShow((v) => !v)} aria-label={show ? c.hide : c.show}>
        {show ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
      </button>
    </div>
  );
}

const Message = ({ tone, children }) => (
  <p className={`dz-msg dz-msg--${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
    {children}
  </p>
);

const Shell = ({ children }) => (
  <div className="dz-auth dz-page">
    <main className="dz-authBox dz-stack">
      <p className="fx-atelierLogo dz-authLogo">
        FIT<span>.</span>
      </p>
      {children}
    </main>
  </div>
);

/** Şifre sıfırlama bağlantısından gelen kullanıcı yeni şifresini burada belirler. */
export function NewPasswordScreen({ onDone }) {
  const { lang } = useI18n();
  const c = authCopy(lang);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (password.length < MIN_PASSWORD) return setError(c.errPw);
    setBusy(true);
    setError('');
    try {
      await updatePassword(password);
      onDone();
    } catch (err) {
      setError(c[authErrorKey(err?.message)]);
      setBusy(false);
    }
  };

  return (
    <Shell>
      <h1 className="dz-authTitle">{c.setTitle}</h1>
      <form className="dz-stack" onSubmit={submit} noValidate>
        <PasswordField c={c} label={c.newPassword} hint={c.pwHint} value={password} onChange={setPassword} autoComplete="new-password" />
        {error && <Message tone="error">{error}</Message>}
        <button type="submit" className="fx-btn fx-btn--primary fx-btn--block" disabled={busy}>
          {c.save}
        </button>
        <button type="button" className="dz-linkBtn dz-center" onClick={onDone}>
          {c.skip}
        </button>
      </form>
    </Shell>
  );
}

/** Yalnızca Supabase'de açılmış sağlayıcıların düğmesi görünür: VITE_OAUTH_PROVIDERS=google,apple */
const PROVIDERS = (import.meta.env.VITE_OAUTH_PROVIDERS || '').split(',').map((p) => p.trim()).filter(Boolean);

export default function AuthScreen() {
  const { lang, setLang, languages } = useI18n();
  const c = authCopy(lang);
  const [start] = useState(readAuthStart);
  const [mode, setMode] = useState(start.mode); // 'signin' | 'signup' | 'reset'
  const [name, setName] = useState('');
  const [email, setEmail] = useState(start.email);
  const [password, setPassword] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [legal, setLegal] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [hasLegacy] = useState(hasUnclaimedLegacyData);
  const [invite] = useState(getPendingFamilyInvite);
  const [guest] = useState(guestSummary);
  const [claim, setClaim] = useState(true);

  useEffect(clearAuthStart, []);
  // Google/Apple girişi sayfadan çıktığı için seçim cihazda tutulur
  useEffect(() => setGuestClaim(claim), [claim]);

  const fail = (key) => setMsg({ tone: 'error', key });
  const switchMode = (next) => {
    setMode(next);
    setMsg(null);
  };

  const submit = async (e) => {
    e.preventDefault();
    setMsg(null);
    if (mode === 'signup' && !name.trim()) return fail('errName');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return fail('errEmail');
    // Eski hesapların 6 karakterlik şifreleri olabilir; uzunluk yalnızca kayıtta denetlenir
    if (mode === 'signup' && password.length < MIN_PASSWORD) return fail('errPw');
    if (mode === 'signup' && !accepted) return fail('errAccept');
    setBusy(true);
    try {
      if (mode === 'signin') await signin(email.trim(), password);
      else if (mode === 'signup') await signup(email.trim(), password, name.trim());
      else {
        await resetPassword(email.trim());
        setMsg({ tone: 'up', key: 'resetSent' });
      }
    } catch (err) {
      fail(authErrorKey(err?.message));
    } finally {
      setBusy(false);
    }
  };

  const oauth = async (run) => {
    setMsg(null);
    try {
      await run();
    } catch (err) {
      fail(authErrorKey(err?.message));
    }
  };

  return (
    <Shell>
      <header>
        <h1 className="dz-authTitle">{c.title}</h1>
        <p className="dz-sub">{c.lead}</p>
      </header>

      {mode !== 'reset' && (
        <div className="dz-stack dz-stack--tight">
          <button type="button" className="fx-btn fx-btn--primary fx-btn--block" onClick={() => continueAsLocalUser()}>
            {hasLegacy ? c.resume : c.start}
          </button>
          <p className="dz-footnote">{c.startHint}</p>
        </div>
      )}

      {invite && <Message tone="up">{c.invite}</Message>}

      <Card title={mode === 'reset' ? c.reset : ''} subtitle={mode === 'reset' ? c.resetLead : ''}>
        {mode !== 'reset' && (
          <Segmented
            value={mode}
            onChange={switchMode}
            options={[
              ['signin', c.signin],
              ['signup', c.signup]
            ]}
          />
        )}

        <form className="dz-stack" onSubmit={submit} noValidate>
          {mode === 'signup' && (
            <Field label={c.name}>
              <input className="dz-input" autoComplete="given-name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} required />
            </Field>
          )}
          <Field label={c.email}>
            <input
              className="dz-input"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </Field>
          {mode !== 'reset' && (
            <PasswordField
              c={c}
              label={c.password}
              hint={mode === 'signup' ? c.pwHint : ''}
              value={password}
              onChange={setPassword}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            />
          )}
          {mode === 'signup' && (
            <label className="dz-consent">
              <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
              <span>{c.accept}</span>
            </label>
          )}
          {guest && mode !== 'reset' && (
            <label className="dz-consent">
              <input type="checkbox" checked={claim} onChange={(e) => setClaim(e.target.checked)} />
              <span>{c.claim.replace('{who}', [guest.name, guest.count].filter(Boolean).join(' · '))}</span>
            </label>
          )}
          {msg && <Message tone={msg.tone}>{c[msg.key]}</Message>}
          <button type="submit" className="fx-btn fx-btn--ghost fx-btn--block" disabled={busy}>
            {busy ? '…' : mode === 'signin' ? c.signin : mode === 'signup' ? c.signup : c.resetSubmit}
          </button>
          {mode !== 'signup' && (
            <button type="button" className="dz-linkBtn dz-center" onClick={() => switchMode(mode === 'reset' ? 'signin' : 'reset')}>
              {mode === 'reset' ? c.back : c.forgot}
            </button>
          )}
        </form>

        {mode !== 'reset' && PROVIDERS.length > 0 && (
          <>
            <p className="dz-or">{c.or}</p>
            {PROVIDERS.includes('google') && (
            <button type="button" className="fx-btn fx-btn--ghost fx-btn--block" onClick={() => oauth(signinWithGoogle)}>
              <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
                <path fill="#FFC107" d="M43.6 20.5H24v8h11.3C33.7 32.7 29.2 36 24 36a12 12 0 1 1 7.9-21.1l5.7-5.7A20 20 0 1 0 44 24c0-1.2-.1-2.4-.4-3.5z" />
                <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8A12 12 0 0 1 31.900 14.900l5.700-5.700A20 20 0 0 0 6.300 14.700z" />
                <path fill="#4CAF50" d="M24 44c5.2 0 9.900-2 13.400-5.200l-6.200-5.200A12 12 0 0 1 12.700 28.100l-6.500 5A20 20 0 0 0 24 44z" />
                <path fill="#1976D2" d="M43.600 20.500H24v8h11.300a12 12 0 0 1-4.100 5.600l6.200 5.200C37 39.200 44 34 44 24c0-1.200-.1-2.400-.4-3.500z" />
              </svg>
              {c.google}
            </button>
            )}
            {PROVIDERS.includes('apple') && (
            <button type="button" className="fx-btn fx-btn--ghost fx-btn--block" onClick={() => oauth(signinWithApple)}>
              {c.apple}
            </button>
            )}
          </>
        )}
      </Card>

      <footer className="dz-authFoot">
        {languages.length > 1 && (
        <select className="dz-input dz-langPick" aria-label="Dil / Language" value={lang} onChange={(e) => setLang(e.target.value)}>
          {languages.map((l) => (
            <option key={l.code} value={l.code}>
              {l.name}
            </option>
          ))}
        </select>
        )}
        <div className="dz-btnRow">
          <button type="button" className="dz-linkBtn" onClick={() => setLegal('privacy')}>
            {c.privacy}
          </button>
          <button type="button" className="dz-linkBtn" onClick={() => setLegal('terms')}>
            {c.terms}
          </button>
        </div>
      </footer>

      {legal && <LegalModal type={legal} onClose={() => setLegal(null)} />}
    </Shell>
  );
}
