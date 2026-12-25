import React, { useState } from 'react';
import { accountKind, getAuthState, resendConfirmation, startAuth } from '../lib/supabase.js';
import { authCopy, authErrorKey } from '../lib/authCopy.js';
import { useI18n } from '../lib/i18n.js';
import { Card } from './ui.jsx';

/**
 * Bulut hesabı henüz kullanılamayan kişiye nedenini ve sıradaki adımı söyler.
 * pendingOnly: misafire gösterme, yalnızca e-posta onayı bekleyen hesaba göster.
 */
export default function AccountNotice({ pendingOnly = false }) {
  const { lang } = useI18n();
  const c = authCopy(lang);
  const [state, setState] = useState({ busy: false, key: '' });
  const kind = accountKind();
  if (kind === 'member' || (pendingOnly && kind === 'guest')) return null;
  const email = getAuthState().user?.email || '';

  const resend = async () => {
    setState({ busy: true, key: '' });
    try {
      await resendConfirmation(email);
      setState({ busy: false, key: 'resent' });
    } catch (err) {
      setState({ busy: false, key: authErrorKey(err?.message) });
    }
  };

  return (
    <Card title={kind === 'pending' ? c.pendingTitle : c.aiAccountTitle}>
      <p className="dz-sub">{kind === 'pending' ? c.pendingBody.replace('{email}', email) : c.aiAccountBody}</p>
      {state.key && (
        <p className={`dz-msg dz-msg--${state.key === 'resent' ? 'up' : 'error'}`} role={state.key === 'resent' ? 'status' : 'alert'}>
          {c[state.key]}
        </p>
      )}
      {kind === 'pending' ? (
        <div className="dz-stack dz-stack--tight">
          <button type="button" className="fx-btn fx-btn--primary fx-btn--block" onClick={() => startAuth('signin', email)}>
            {c.pendingDone}
          </button>
          <button type="button" className="fx-btn fx-btn--ghost fx-btn--block" disabled={state.busy} onClick={resend}>
            {c.resend}
          </button>
        </div>
      ) : (
        <button type="button" className="fx-btn fx-btn--primary fx-btn--block" onClick={() => startAuth('signup')}>
          {c.signup}
        </button>
      )}
    </Card>
  );
}
