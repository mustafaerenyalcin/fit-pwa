import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Handshake, Minus, Plus, Send, Share2, Trash2, Users } from 'lucide-react';
import { Bar, Card, Field, NumberField, Pills } from './ui.jsx';
import EmptyState from './EmptyState.jsx';
import FamilyGroup from './FamilyGroup.jsx';
import WagerContractModal from './WagerContractModal.jsx';
import { getAuthState } from '../lib/supabase.js';
import { getFamilyStatus, publishFamilyNutritionSnapshot } from '../lib/familyPlan.js';
import {
  getNutritionProgram,
  saveNutritionProgram,
  decodeNutritionShareCode,
  buildNutritionShareUrl,
  getPendingBuddyNutrition,
  clearPendingBuddyNutrition
} from '../lib/nutritionPlan.js';
import { buildGroupSnapshot } from '../lib/useNutritionShare.js';
import { getWeekDates, today } from '../lib/calculations.js';
import { scopedKey, subscribe } from '../lib/store.js';
import { shareText } from '../lib/share.js';
import { useI18n } from '../lib/i18n.js';

const FRIENDS_KEY = 'fit-gym-squad-v2';
const STAKE_KEY = 'fit-squad-wager-stake-v1';
const MAX_FRIENDS = 3;

const STAKES = {
  coffee: { label: 'Kahve', title: 'Kahveler kaybedenden', rule: 'Haftalık antrenman hedefini tutturamayan, diğerine kahve ısmarlar.' },
  protein: { label: 'Protein bar', title: 'Bir kutu protein bar', rule: 'Haftayı daha az antrenmanla kapatan, diğerine bir kutu protein bar alır.' },
  pushups: { label: '100 şınav', title: '100 şınav', rule: 'Hedefini tutturamayan, sonraki ortak antrenmanda 100 şınav çeker. Setlere bölmek serbest.' },
  cheat: { label: 'Yemek', title: 'Hafta sonu yemeği', rule: 'Haftayı daha az antrenmanla kapatan, pazar akşamı yemeği ısmarlar.' }
};

const weekStart = () => getWeekDates(today())[0].date;

/** Haftalık sayaç yeni haftada sıfırdan başlar. */
export function weeklySessions(friend, week = weekStart()) {
  return friend?.week === week ? Number(friend.sessions) || 0 : 0;
}

function loadFriends() {
  try {
    const list = JSON.parse(localStorage.getItem(scopedKey(FRIENDS_KEY)) || '[]');
    if (!Array.isArray(list)) return [];
    // Eski sürümün örnek kişilerini gösterme; yalnızca kullanıcının girdiği alanları koru
    return list
      .filter((b) => b?.name && !String(b.id).startsWith('buddy_demo_'))
      .slice(0, MAX_FRIENDS)
      .map((b) => ({
        id: String(b.id),
        name: b.name,
        goal: Number(b.goal || b.frequency) || 4,
        week: b.week || '',
        sessions: Number(b.sessions) || 0,
        nutrition: b.nutrition || null
      }));
  } catch {
    return [];
  }
}

/** Arkadaşın paylaştığı beslenme özeti */
function NutritionSummary({ snapshot, name }) {
  const { speechLang } = useI18n();
  const isToday = String(snapshot.updatedAt || '').slice(0, 10) === new Date().toISOString().slice(0, 10);
  const updated = new Date(snapshot.updatedAt || Date.now()).toLocaleString(speechLang, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });
  return (
    <details className="dz-facts">
      <summary>
        {snapshot.programName} · {isToday ? `bugün %${snapshot.today?.adherencePct || 0} uyum` : `son bilgi ${updated}`}
      </summary>
      <p className="dz-footnote dz-factsBody">
        {snapshot.today?.calories || 0} / {snapshot.targets?.calories} kcal · {snapshot.today?.protein || 0} /{' '}
        {snapshot.targets?.protein} g protein · güncelleme {updated}
      </p>
      <ul className="dz-bullets dz-factsBody" aria-label={`${name} öğünleri`}>
        {(snapshot.meals || []).map((m, i) => (
          <li key={m.slotId || i}>
            {m.category}: {m.title} ({m.calories} kcal){m.status !== 'pending' ? ', yedi' : ''}
          </li>
        ))}
      </ul>
    </details>
  );
}

export default function GymBuddyStudio({ profile = {}, entries = {}, target = {}, onNavigate }) {
  const user = getAuthState()?.user;
  const [friends, setFriends] = useState(loadFriends);
  const [members, setMembers] = useState([]);
  const [program, setProgram] = useState(getNutritionProgram);
  const [stakeId, setStakeId] = useState(() => {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(scopedKey(STAKE_KEY)) : null;
    return STAKES[saved] ? saved : 'coffee';
  });
  const [betWith, setBetWith] = useState(null);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [goal, setGoal] = useState('4');
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState(null);

  const week = weekStart();
  const myGoal = Number(profile?.trainingFrequency) || 4;
  const mySessions = new Set((entries?.workout || []).filter((w) => String(w.day) >= week).map((w) => w.day)).size;

  useEffect(() => {
    try {
      localStorage.setItem(scopedKey(FRIENDS_KEY), JSON.stringify(friends));
    } catch {}
  }, [friends]);

  useEffect(() => subscribe(() => setProgram(getNutritionProgram())), []);

  useEffect(() => {
    if (!user?.id) return undefined;
    let alive = true;
    const refresh = () =>
      getFamilyStatus(user)
        .then((res) => alive && setMembers((res?.group?.members || []).filter((m) => m.userId !== user.id)))
        .catch(() => {});
    refresh();
    window.addEventListener('fit-family-changed', refresh);
    return () => {
      alive = false;
      window.removeEventListener('fit-family-changed', refresh);
    };
  }, [user?.id]);

  const snapshot = useMemo(
    () => buildGroupSnapshot({ program, entries, profile, target }),
    [program, entries, profile, target]
  );

  const importNutrition = useCallback((snap) => {
    const same = (b) => b.name.trim().toLocaleLowerCase('tr-TR') === snap.userName.trim().toLocaleLowerCase('tr-TR');
    const current = loadFriends();
    if (!current.some(same) && current.length >= MAX_FRIENDS) {
      setMsg({ tone: 'error', text: `Listende en fazla ${MAX_FRIENDS} arkadaş olabilir. Önce birini çıkar.` });
      return false;
    }
    setFriends((prev) =>
      prev.some(same)
        ? prev.map((b) => (same(b) ? { ...b, nutrition: snap } : b))
        : [...prev, { id: `buddy_${Date.now()}`, name: snap.userName, goal: 4, week: '', sessions: 0, nutrition: snap }]
    );
    setMsg({ tone: 'up', text: `${snap.userName} beslenme özetini paylaştı.` });
    return true;
  }, []);

  // Paylaşım bağlantısıyla gelindiyse özeti listeye al
  useEffect(() => {
    const pending = getPendingBuddyNutrition();
    if (!pending) return;
    importNutrition(pending);
    clearPendingBuddyNutrition();
  }, [importNutrition]);

  const setSharing = () => {
    const next = { ...program, shareWithBuddy: program.shareWithBuddy !== true, updatedAt: new Date().toISOString() };
    saveNutritionProgram(next);
    setProgram(next);
    // Paylaşımı kapatınca gruptaki eski özet beklemeden silinsin
    publishFamilyNutritionSnapshot(user, buildGroupSnapshot({ program: next, entries, profile, target })).catch(() => {});
  };

  const shareNutrition = async () => {
    const text = `${snapshot.userName}, bugün ${snapshot.today.calories}/${snapshot.targets.calories} kcal ve ${snapshot.today.protein}/${snapshot.targets.protein} g protein aldı. Programı FIT'te aç: ${buildNutritionShareUrl(snapshot)}`;
    const how = await shareText({ title: 'FIT beslenme özeti', text });
    if (how === 'copied') setMsg({ tone: 'up', text: 'Özet ve bağlantı kopyalandı.' });
    if (how === 'failed') setMsg({ tone: 'error', text: 'Paylaşılamadı. Tekrar dene.' });
  };

  const changeSessions = (id, diff) =>
    setFriends((prev) =>
      prev.map((b) => (b.id === id ? { ...b, week, sessions: Math.max(0, Math.min(14, weeklySessions(b, week) + diff)) } : b))
    );

  const nudge = async (friend) => {
    const how = await shareText({
      title: 'FIT',
      text: `${friend.name}, bu hafta ${mySessions} antrenman yaptım. Sıra sende, ne zaman gidiyoruz?`
    });
    if (how === 'copied') setMsg({ tone: 'up', text: 'Mesaj kopyalandı, istediğin uygulamadan gönderebilirsin.' });
  };

  const board = [
    { id: 'me', name: `${profile?.name || 'Ben'} (sen)`, sessions: mySessions, goal: myGoal },
    ...friends.map((b) => ({ ...b, sessions: weeklySessions(b, week) }))
  ].sort((a, b) => b.sessions - a.sessions);

  const sharedMembers = members.filter((m) => m.nutritionSnapshot?.shareWithBuddy && m.nutritionSnapshot?.hasProgram);

  return (
    <div className="dz-stack">
      {msg && (
        <p className={`dz-msg dz-msg--${msg.tone}`} role={msg.tone === 'error' ? 'alert' : 'status'}>
          {msg.text}
        </p>
      )}

      <Card
        title="Bu hafta"
        subtitle="Arkadaşının antrenmanlarını sen işlersin; başka hesaplardan otomatik gelmez."
        action={
          friends.length > 0 &&
          friends.length < MAX_FRIENDS && (
            <button type="button" className="fx-btn fx-btn--ghost" aria-expanded={adding} onClick={() => setAdding((v) => !v)}>
              <Plus size={16} aria-hidden="true" /> Ekle
            </button>
          )
        }
      >
        {(adding || friends.length === 0) && (
          <form
            className="dz-formGrid"
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim()) return;
              setFriends((prev) => [
                ...prev,
                { id: `buddy_${Date.now()}`, name: name.trim(), goal: Number(goal) || 4, week, sessions: 0, nutrition: null }
              ]);
              setName('');
              setAdding(false);
            }}
          >
            <Field label="Arkadaşının adı">
              <input className="dz-input" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="off" required />
            </Field>
            <NumberField label="Haftalık hedefi" value={goal} onChange={setGoal} min="1" max="7" step="1" />
            <button type="submit" className="fx-btn fx-btn--primary dz-field--wide" disabled={!name.trim()}>
              Arkadaş ekle
            </button>
          </form>
        )}

        <ul className="dz-rows">
          {board.map((row) => (
            <li key={row.id} className="dz-friend">
              <div className="dz-row">
                <span className="dz-rowText">
                  <b>{row.name}</b>
                  <small>
                    {row.sessions} / {row.goal} antrenman
                  </small>
                </span>
                {row.id !== 'me' && (
                  <>
                    <button
                      type="button"
                      className="dz-iconBtn"
                      disabled={!row.sessions}
                      onClick={() => changeSessions(row.id, -1)}
                      aria-label={`${row.name} için bir antrenman azalt`}
                    >
                      <Minus size={18} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="dz-iconBtn"
                      onClick={() => changeSessions(row.id, 1)}
                      aria-label={`${row.name} için bir antrenman ekle`}
                    >
                      <Plus size={18} aria-hidden="true" />
                    </button>
                  </>
                )}
              </div>
              <Bar value={row.sessions} max={row.goal} label={`${row.name} haftalık hedef`} up={row.sessions >= row.goal} thin />
              {row.nutrition && <NutritionSummary snapshot={row.nutrition} name={row.name} />}
              {row.id !== 'me' && (
                <div className="dz-friendActions">
                  <button type="button" className="dz-linkBtn" onClick={() => nudge(row)}>
                    <Send size={16} aria-hidden="true" /> Dürt
                  </button>
                  <button type="button" className="dz-linkBtn" onClick={() => setBetWith(row)}>
                    <Handshake size={16} aria-hidden="true" /> İddia
                  </button>
                  <button
                    type="button"
                    className="dz-linkBtn"
                    aria-label={`${row.name} adlı arkadaşı çıkar`}
                    onClick={() => {
                      if (window.confirm(`${row.name} listeden çıkarılsın mı?`)) setFriends((prev) => prev.filter((b) => b.id !== row.id));
                    }}
                  >
                    <Trash2 size={16} aria-hidden="true" /> Çıkar
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>

        {friends.length > 0 && (
          <div className="dz-stack dz-stack--tight">
            <h4 className="dz-h4">İddianın ödülü</h4>
            <Pills
              label="İddianın ödülü"
              value={stakeId}
              onChange={(id) => {
                setStakeId(id);
                try {
                  localStorage.setItem(scopedKey(STAKE_KEY), id);
                } catch {}
              }}
              options={Object.entries(STAKES).map(([id, s]) => [id, s.label])}
            />
            <p className="dz-footnote">{STAKES[stakeId].rule}</p>
          </div>
        )}
      </Card>

      <FamilyGroup name={profile?.name} />

      <Card title="Beslenmeni paylaş">
        {program ? (
          <>
            <button type="button" role="switch" aria-checked={program.shareWithBuddy === true} className="dz-row" onClick={setSharing}>
              <span className="dz-rowText">
                <b>Grubum görebilsin</b>
                <small>Programının adı, öğünlerin ve bugünkü kalori ile protein toplamın paylaşılır.</small>
              </span>
              <span className="dz-switch" aria-hidden="true" />
            </button>
            {program.shareWithBuddy === true && (
              <button type="button" className="fx-btn fx-btn--ghost fx-btn--block" onClick={shareNutrition}>
                <Share2 size={18} aria-hidden="true" /> Özetimi bağlantıyla gönder
              </button>
            )}
          </>
        ) : (
          <EmptyState
            icon={Users}
            title="Henüz beslenme programın yok"
            description="Program oluşturunca grubunla paylaşabilirsin."
          >
            <button type="button" className="fx-btn fx-btn--ghost" onClick={() => onNavigate?.('nutrition')}>
              Beslenmeye git
            </button>
          </EmptyState>
        )}

        {sharedMembers.map((m) => (
          <div key={m.userId}>
            <h4 className="dz-h4">{m.name}</h4>
            <NutritionSummary snapshot={m.nutritionSnapshot} name={m.name} />
          </div>
        ))}

        <form
          className="dz-joinRow"
          onSubmit={(e) => {
            e.preventDefault();
            const snap = decodeNutritionShareCode(code);
            if (!snap) setMsg({ tone: 'error', text: 'Bu kod okunamadı. Arkadaşının gönderdiği bağlantının tamamını yapıştır.' });
            else if (importNutrition(snap)) setCode('');
          }}
        >
          <Field label="Arkadaşının paylaşım kodu">
            <input
              className="dz-input"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="FIT-NUT:… veya bağlantı"
              autoComplete="off"
              autoCapitalize="none"
            />
          </Field>
          <button type="submit" className="fx-btn fx-btn--ghost" disabled={!code.trim()}>
            Ekle
          </button>
        </form>
      </Card>

      {betWith && (
        <WagerContractModal profile={profile} buddy={betWith} stake={STAKES[stakeId]} onClose={() => setBetWith(null)} />
      )}
    </div>
  );
}
