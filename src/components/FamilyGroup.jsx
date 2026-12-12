import React, { useCallback, useEffect, useState } from 'react';
import { Copy, LogOut, Share2, Trash2 } from 'lucide-react';
import { Card, Field } from './ui.jsx';
import { getAuthState } from '../lib/supabase.js';
import {
  FAMILY_MAX_SEATS,
  getFamilyStatus,
  activateFamilyPlan,
  confirmAndJoinFamily,
  leaveOrRemoveFamilyMember,
  buildFamilyInviteUrl,
  getPendingFamilyInvite
} from '../lib/familyPlan.js';
import { shareText } from '../lib/share.js';

/**
 * Aile grubu: kur, davet et, katıl, ayrıl.
 * Grup üyeleri birbirinin adını ve (paylaşmayı açtıysa) beslenme özetini görür.
 */
export default function FamilyGroup({ name = '' }) {
  const user = getAuthState()?.user;
  const [group, setGroup] = useState(null);
  const [localOnly, setLocalOnly] = useState(false);
  const [code, setCode] = useState(getPendingFamilyInvite);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const apply = useCallback((res) => {
    setGroup(res?.group || null);
    setLocalOnly(res?.source === 'local');
  }, []);

  useEffect(() => {
    if (!user?.id) return undefined;
    let alive = true;
    const refresh = () => getFamilyStatus(user).then((res) => alive && apply(res)).catch(() => {});
    refresh();
    window.addEventListener('fit-family-changed', refresh);
    return () => {
      alive = false;
      window.removeEventListener('fit-family-changed', refresh);
    };
  }, [user?.id, apply]);

  const run = async (task, okText) => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await task();
      if (!res) return;
      apply(res);
      setMsg({ tone: 'up', text: okText });
    } catch (err) {
      setMsg({ tone: 'error', text: err?.message || 'İşlem tamamlanamadı. Tekrar dene.' });
    } finally {
      setBusy(false);
    }
  };

  const isOwner = group?.ownerId === user?.id;

  const removeMember = (member) => {
    const self = member.userId === user?.id;
    const question = !self
      ? `${member.name} gruptan çıkarılsın mı?`
      : isOwner
        ? 'Grup herkes için kapatılsın mı?'
        : 'Gruptan ayrılmak istiyor musun?';
    if (!window.confirm(question)) return;
    run(
      async () => (await leaveOrRemoveFamilyMember(user, member.userId)) || { group: null },
      self ? (isOwner ? 'Grup kapatıldı.' : 'Gruptan ayrıldın.') : `${member.name} gruptan çıkarıldı.`
    );
  };

  const invite = async (withLink) => {
    const text = withLink
      ? `FIT'te aile grubuma katıl: ${buildFamilyInviteUrl(group.inviteCode)}`
      : group.inviteCode;
    const how = await shareText({ title: 'FIT aile grubu daveti', text, copyOnly: !withLink });
    if (how === 'copied') setMsg({ tone: 'up', text: withLink ? 'Davet bağlantısı kopyalandı.' : 'Kod kopyalandı.' });
    if (how === 'failed') setMsg({ tone: 'error', text: 'Kopyalanamadı. Kodu elle seçip kopyalayabilirsin.' });
  };

  return (
    <Card
      title="Aile grubu"
      subtitle={`En fazla ${FAMILY_MAX_SEATS} kişi. Herkes kendi hesabıyla katılır, şifre paylaşılmaz.`}
      action={group && <span className="dz-chip">{group.members?.length || 1}/{group.maxSeats || FAMILY_MAX_SEATS} kişi</span>}
    >
      {msg && (
        <p className={`dz-msg dz-msg--${msg.tone}`} role={msg.tone === 'error' ? 'alert' : 'status'}>
          {msg.text}
        </p>
      )}

      {group ? (
        <>
          <code className="dz-code" aria-label="Davet kodu">{group.inviteCode}</code>
          <div className="dz-btnRow">
            <button type="button" className="fx-btn fx-btn--ghost" onClick={() => invite(false)}>
              <Copy size={16} aria-hidden="true" /> Kodu kopyala
            </button>
            <button type="button" className="fx-btn fx-btn--primary" onClick={() => invite(true)}>
              <Share2 size={16} aria-hidden="true" /> Davet et
            </button>
          </div>
          <ul className="dz-rows">
            {(group.members || []).map((m) => (
              <li key={m.userId} className="dz-row">
                <span className="dz-rowText">
                  <b>{m.name}{m.userId === user?.id ? ' (sen)' : ''}</b>
                  <small>{m.role === 'owner' ? 'Grubu kuran' : 'Üye'}</small>
                </span>
                {(isOwner || m.userId === user?.id) && (
                  <button
                    type="button"
                    className="dz-iconBtn"
                    disabled={busy}
                    onClick={() => removeMember(m)}
                    aria-label={m.userId === user?.id ? (isOwner ? 'Grubu kapat' : 'Gruptan ayrıl') : `${m.name} adlı üyeyi çıkar`}
                  >
                    {m.userId === user?.id ? <LogOut size={18} aria-hidden="true" /> : <Trash2 size={18} aria-hidden="true" />}
                  </button>
                )}
              </li>
            ))}
          </ul>
          {localOnly && (
            <p className="dz-footnote">
              Bu grup yalnızca bu cihazda duruyor. Başka telefonlardan katılım için e-posta, Google veya Apple ile giriş yapılmış bir hesap gerekir.
            </p>
          )}
        </>
      ) : (
        <>
          <button
            type="button"
            className="fx-btn fx-btn--primary fx-btn--block"
            disabled={busy || !user?.id}
            onClick={() => run(() => activateFamilyPlan(user, name), 'Grubun hazır. Davet kodunu paylaşabilirsin.')}
          >
            {busy ? 'Hazırlanıyor…' : 'Grup kur'}
          </button>
          <form
            className="dz-joinRow"
            onSubmit={(e) => {
              e.preventDefault();
              run(async () => {
                const res = await confirmAndJoinFamily(user, code, name);
                if (res) setCode('');
                return res;
              }, 'Gruba katıldın.');
            }}
          >
            <Field label="Davet kodun varsa">
              <input
                className="dz-input"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="FIT-FAM-ABC123"
                autoCapitalize="characters"
                autoComplete="off"
              />
            </Field>
            <button type="submit" className="fx-btn fx-btn--ghost" disabled={busy || !code.trim()}>
              Katıl
            </button>
          </form>
        </>
      )}
    </Card>
  );
}
