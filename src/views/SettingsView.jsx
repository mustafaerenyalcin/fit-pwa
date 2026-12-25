import React, { useEffect, useRef, useState } from 'react';
import { ChevronRight, Download, FileText, LogOut, RefreshCw, Shield, ShieldOff, Trash2, Upload } from 'lucide-react';
import ProfileView from './ProfileView.jsx';
import AccountNotice from '../components/AccountNotice.jsx';
import AiQuotaNote from '../components/AiQuotaNote.jsx';
import AvatarPicker from '../components/AvatarPicker.jsx';
import FamilyGroup from '../components/FamilyGroup.jsx';
import LegalModal from '../components/LegalModal.jsx';
import { Card, Field, Modal, PageHead, Pills, Segmented } from '../components/ui.jsx';
import { accountKind, getAuthState, getSyncState, sync, signout, deleteAccount } from '../lib/supabase.js';
import { exportBackup, importBackup } from '../lib/store.js';
import { revokeAiConsent } from '../lib/api.js';
import { getTheme, setTheme, getReminderConfig, toggleMorningReminder } from '../lib/notifications.js';
import { useI18n } from '../lib/i18n.js';
import { version } from '../../package.json';

const RowLink = ({ icon: Icon, label, hint, onClick, danger }) => (
  <button type="button" className={`dz-row ${danger ? 'is-danger' : ''}`} onClick={onClick}>
    <Icon size={18} aria-hidden="true" />
    <span className="dz-rowText">
      <b>{label}</b>
      {hint && <small>{hint}</small>}
    </span>
    <ChevronRight size={18} aria-hidden="true" />
  </button>
);

const SwitchRow = ({ label, hint, checked, onChange }) => (
  <button type="button" role="switch" aria-checked={checked} className="dz-row" onClick={onChange}>
    <span className="dz-rowText">
      <b>{label}</b>
      {hint && <small>{hint}</small>}
    </span>
    <span className="dz-switch" aria-hidden="true" />
  </button>
);

function DeleteAccountModal({ onClose }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (!['SİL', 'SIL', 'DELETE'].includes(text.trim().toLocaleUpperCase('tr-TR'))) {
      setError('Onaylamak için kutuya SİL yaz.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await deleteAccount();
      onClose();
    } catch (err) {
      setError(err?.message || 'Hesap silinemedi.');
      setBusy(false);
    }
  };

  return (
    <Modal title="Hesabını sil" onClose={() => !busy && onClose()}>
      <p className="dz-sub">
        Antrenman, beslenme ve ölçüm kayıtların, ilerleme fotoğrafların ve varsa bulut hesabın silinir. Bu işlem geri alınamaz. Saklamak
        istiyorsan önce yedeğini indir.
      </p>
      <form className="dz-stack" onSubmit={submit}>
        <Field label="Onaylamak için SİL yaz">
          <input
            className="dz-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            autoComplete="off"
            autoCapitalize="characters"
          />
        </Field>
        {error && (
          <p className="dz-msg dz-msg--error" role="alert">
            {error}
          </p>
        )}
        <div className="dz-btnRow">
          <button type="button" className="fx-btn fx-btn--ghost" disabled={busy} onClick={onClose}>
            Vazgeç
          </button>
          <button type="submit" className="fx-btn dz-btnDanger" disabled={busy}>
            {busy ? 'Siliniyor…' : 'Kalıcı olarak sil'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function SettingsView({ profileKey, profile, onSaveProfile, installed, setMessage, onRetakeOnboarding }) {
  const { lang, setLang, t, languages, speechLang } = useI18n();
  const [section, setSection] = useState('profile');
  const [, force] = useState(0);
  const [themeMode, setThemeMode] = useState(getTheme);
  const [reminder, setReminder] = useState(getReminderConfig);
  const [legal, setLegal] = useState(null); // 'privacy' | 'terms'
  const [deleting, setDeleting] = useState(false);
  const fileRef = useRef(null);
  const { user } = getAuthState();
  const syncState = getSyncState();
  const isGuest = !user || user.isLocal;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);

  useEffect(() => {
    const h = () => force((x) => x + 1);
    window.addEventListener('fit-sync-change', h);
    return () => window.removeEventListener('fit-sync-change', h);
  }, []);

  const doSync = async () => {
    try {
      await sync();
      const { error } = getSyncState();
      setMessage(error ? `Eşitlenemedi: ${error}` : 'Verilerin eşitlendi.');
    } catch (e) {
      setMessage(`Eşitlenemedi: ${e.message}`);
    }
  };

  const doExport = async () => {
    try {
      const res = await exportBackup();
      setMessage(res === 'cancelled' ? 'Yedek alınmadı.' : 'Yedek dosyan hazır.');
    } catch (err) {
      setMessage(`Yedek alınamadı: ${err?.message || err}`);
    }
  };

  const doImport = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !window.confirm('Yedekteki veriler mevcut verilerinin yerine geçecek. Devam edilsin mi?')) return;
    try {
      importBackup(await file.text());
      setMessage('Yedek geri yüklendi.');
    } catch (err) {
      setMessage(`Yedek yüklenemedi: ${err.message}`);
    }
  };

  return (
    <div lang="tr" className="dz-stack">
      <PageHead title={t('nav.settings')} />
      <Segmented
        value={section}
        onChange={setSection}
        options={[
          ['profile', t('settings.tabProfile')],
          ['account', t('settings.tabAccount')]
        ]}
      />

      {section === 'profile' && (
        <>
          {onRetakeOnboarding && (
            <section className="dz-card">
              <RowLink
                icon={RefreshCw}
                label={t('settings.recalibrateTitle')}
                hint={t('settings.recalibrateSub')}
                onClick={onRetakeOnboarding}
              />
            </section>
          )}
          <AvatarPicker
            avatarUrl={profile?.avatarUrl}
            userName={profile?.name || 'Sporcu'}
            onSelectAvatar={(url) => {
              onSaveProfile({ avatarUrl: url });
              setMessage?.(url ? 'Profil resmin değişti.' : 'Profil resmin kaldırıldı.');
            }}
          />
          <ProfileView key={profileKey} profile={profile} onSaveProfile={onSaveProfile} />
        </>
      )}

      {section === 'account' && (
        <>
          <Card title="Hesap" subtitle={accountKind(user) === 'guest' ? 'Misafir kullanıyorsun' : user.email} action={<AiQuotaNote />}>
            {isGuest ? (
              <p className="dz-msg">
                Verilerin yalnızca bu cihazda. Telefonunu değiştirirsen kaybolmaması için yedek al ya da hesap aç.
              </p>
            ) : (
              <div className="dz-row">
                <span className="dz-rowText">
                  <b>
                    {syncState.inProgress ? 'Eşitleniyor…' : syncState.error ? 'Eşitlenemedi' : syncState.lastSyncAt ? 'Eşitlendi' : 'Henüz eşitlenmedi'}
                  </b>
                  <small>
                    {syncState.error ||
                      (syncState.lastSyncAt
                        ? new Date(syncState.lastSyncAt).toLocaleString(speechLang, { dateStyle: 'medium', timeStyle: 'short' })
                        : 'Kayıtların tüm cihazlarında aynı olur.')}
                  </small>
                </span>
                <button type="button" className="dz-iconBtn" onClick={doSync} disabled={syncState.inProgress} aria-label="Şimdi eşitle">
                  <RefreshCw size={18} className={syncState.inProgress ? 'fx-spin' : ''} aria-hidden="true" />
                </button>
              </div>
            )}
          </Card>

          <AccountNotice />

          <FamilyGroup name={profile?.name} />

          <Card title="Görünüm ve dil">
            <SwitchRow
              label="Koyu tema"
              checked={themeMode === 'dark'}
              onChange={() => setThemeMode(setTheme(themeMode === 'dark' ? 'light' : 'dark'))}
            />
            <SwitchRow
              label="Sabah hatırlatması"
              hint={reminder.enabled ? `Her gün ${reminder.time}` : 'Günlük check-in için bildirim gönderir.'}
              checked={reminder.enabled}
              onChange={async () => {
                try {
                  const next = await toggleMorningReminder(!reminder.enabled, reminder.time);
                  setReminder(next);
                } catch (e) {
                  setMessage(e.message);
                }
              }}
            />
            {languages.length > 1 && <Pills label="Dil" value={lang} onChange={setLang} options={languages.map((l) => [l.code, l.name])} />}
          </Card>

          {!installed && (
            <Card title="Ana ekrana ekle" subtitle="FIT tam ekran açılır, internet yokken de çalışır.">
              <p className="dz-sub">
                {isIOS
                  ? 'Safari’de Paylaş simgesine, sonra Ana Ekrana Ekle’ye dokun.'
                  : 'Tarayıcı menüsünden Uygulamayı yükle veya Ana ekrana ekle’ye dokun.'}
              </p>
            </Card>
          )}

          <Card title="Verilerin">
            <div className="dz-rows">
              <RowLink icon={Download} label="Yedek indir" hint="Tüm kayıtların tek dosyada" onClick={doExport} />
              <RowLink icon={Upload} label="Yedekten geri yükle" onClick={() => fileRef.current?.click()} />
              <RowLink
                icon={ShieldOff}
                label="AI veri iznini geri al"
                hint="Sonraki AI kullanımında yeniden sorulur."
                onClick={() => {
                  revokeAiConsent();
                  setMessage('AI veri iznin geri alındı.');
                }}
              />
            </div>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={doImport} />
          </Card>

          <section className="dz-card">
            <div className="dz-rows">
              <RowLink icon={Shield} label="Gizlilik ve KVKK" onClick={() => setLegal('privacy')} />
              <RowLink icon={FileText} label="Kullanım koşulları" onClick={() => setLegal('terms')} />
              <RowLink icon={LogOut} label="Çıkış yap" onClick={() => signout()} />
              <RowLink icon={Trash2} label="Hesabımı ve verilerimi sil" onClick={() => setDeleting(true)} danger />
            </div>
          </section>

          <details className="dz-facts">
            <summary>Çizim lisansları</summary>
            <p className="dz-footnote dz-factsBody">
              Egzersiz çizimleri Everkinetic (Greg Priday) ve @bryllim/workout-guide (Bryl Lim) kaynaklıdır, değiştirilmeden{' '}
              <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">
                CC BY-SA 4.0
              </a>{' '}
              lisansıyla kullanılır.{' '}
              <a href="/exercises/ATTRIBUTION.md" target="_blank" rel="noreferrer">
                Kaynak listesi
              </a>
            </p>
          </details>

          <p className="dz-footnote">FIT {version}. Uygulama tıbbi tavsiye vermez.</p>
        </>
      )}

      {legal && <LegalModal type={legal} onClose={() => setLegal(null)} />}
      {deleting && <DeleteAccountModal onClose={() => setDeleting(false)} />}
    </div>
  );
}
