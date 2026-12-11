import React, { useState, useEffect } from 'react';
import {
  Users,
  Flame,
  Zap,
  Share2,
  Copy,
  Check,
  UserPlus,
  Dumbbell,
  Clock,
  Sparkles,
  Award,
  Send,
  Trash2,
  Crown,
  Shield,
  MessageSquare,
  TrendingUp,
  Activity,
  Coffee,
  Gift,
  AlertCircle,
  FileText,
  Utensils,
  ChevronDown,
  ChevronUp,
  Lock,
  Link2
} from 'lucide-react';
import { sounds } from '../lib/audio.js';
import { getMaxGymBuddies, getAiMembership } from '../lib/aiQuota.js';
import { getAuthState } from '../lib/supabase.js';
import {
  FAMILY_MAX_SEATS,
  getFamilyStatus,
  activateFamilyPlan,
  confirmAndJoinFamily,
  leaveOrRemoveFamilyMember,
  buildFamilyInviteUrl,
  publishFamilyNutritionSnapshot
} from '../lib/familyPlan.js';
import {
  getNutritionProgram,
  saveNutritionProgram,
  buildNutritionBuddySnapshot,
  encodeNutritionShareCode,
  decodeNutritionShareCode,
  buildNutritionShareUrl,
  getPendingBuddyNutrition,
  clearPendingBuddyNutrition
} from '../lib/nutritionPlan.js';
import { subscribe } from '../lib/store.js';
import SubscriptionModal from './SubscriptionModal.jsx';
import WagerContractModal from './WagerContractModal.jsx';
import { shareNative } from '../lib/share.js';

const SQUAD_STORAGE_KEY = 'fit-gym-squad-v2';
const OLD_STORAGE_KEY = 'fit-gym-buddy-v1';
const WAGER_STORAGE_KEY = 'fit-squad-wager-stake-v1';

const WAGER_STAKES = {
  coffee: {
    id: 'coffee',
    title: 'Bütün Takıma Filtre Kahve',
    icon: '☕',
    badge: 'EN POPÜLER İDDİA',
    desc: 'Haftalık 4 antrenman hedefini tutturamayan, pazar akşamı tüm squad ekibine filtre kahve ısmarlar.',
    penaltyNote: 'Kahveleri hazırla kanka!'
  },
  protein: {
    id: 'protein',
    title: '1 Kutu Protein Bar Stoğu',
    icon: '🍫',
    badge: 'ŞAMPİYON ÖDÜLÜ',
    desc: 'Haftalık XP ve antrenman liderlik tablosunu 1. bitiren şampiyona tüm takım protein bar hediye eder.',
    penaltyNote: 'Bar borcun var kanka!'
  },
  pushups: {
    id: 'pushups',
    title: 'Salonda 100 Şınav Cezası',
    icon: '🏋️',
    badge: 'DİSİPLİN CEZASI',
    desc: 'Hedefe ulaşamayan üye sonraki ortak bacak/göğüs antrenmanında 100 şınav cezasını çeker.',
    penaltyNote: '100 şınav seni bekliyor!'
  },
  cheat: {
    id: 'cheat',
    title: 'Hafta Sonu Cheat Meal Ismarlama',
    icon: '🍕',
    badge: 'BÜYÜK HESAP',
    desc: 'Haftayı sonuncu sırada kapatan, pazar akşamı ekibe burger / pizza ziyafeti çeker.',
    penaltyNote: 'Menüyü hazırla kanka!'
  }
};

const NUDGE_MESSAGES = [
  'Hadi şampiyon, ağırlıklar salonda bizi bekliyor! 🚀',
  'Bugün antrenman günü, mazeret yok! 🔥',
  'Sen basarsan ben de basarım, salonda görüşürüz! 💪',
  'Harika bir form yakaladık, squad serisini bozmayalım! ⚡',
  '1 saat sonra antrenmandayım, hazır ol! ⏱️'
];

export default function GymBuddyStudio({ profile = {}, entries = {}, target = {}, onStartWorkout, onNavigate }) {
  const [buddies, setBuddies] = useState(() => {
    try {
      const raw = localStorage.getItem(SQUAD_STORAGE_KEY);
      if (raw) return JSON.parse(raw);

      const oldRaw = localStorage.getItem(OLD_STORAGE_KEY);
      if (oldRaw) {
        const parsed = JSON.parse(oldRaw);
        if (parsed) return [parsed];
      }
    } catch {}
    return [];
  });

  // Gerçek kullanıcı antrenman istatistikleri (entries.workout üzerinden)
  const allWorkouts = Array.isArray(entries?.workout) ? entries.workout : [];
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const cutoffIso = `${sevenDaysAgo.getFullYear()}-${String(sevenDaysAgo.getMonth() + 1).padStart(2, '0')}-${String(sevenDaysAgo.getDate()).padStart(2, '0')}`;
  const myWeeklySessions = allWorkouts.filter((w) => String(w.day || '') >= cutoffIso).length;
  const myXp = allWorkouts.length * 150;
  const myTarget = Number(profile?.trainingFrequency) || 4;

  const [copiedCode, setCopiedCode] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showSubModal, setShowSubModal] = useState(false);
  const [showContractModal, setShowContractModal] = useState(false);
  const [nudgeSent, setNudgeSent] = useState('');

  // Add buddy form
  const [formName, setFormName] = useState('');
  const [formGoal, setFormGoal] = useState('Hipertrofi & Kas Kütlesi');
  const [formFrequency, setFormFrequency] = useState(4);
  const [formStatus, setFormStatus] = useState('waiting');
  const [formNutritionPlan, setFormNutritionPlan] = useState('Yüksek Proteinli Türk Sporcu');
  const [formNutritionKcal, setFormNutritionKcal] = useState('2350');
  const [formNutritionProtein, setFormNutritionProtein] = useState('155');
  const [formNutritionMealsTotal, setFormNutritionMealsTotal] = useState(4);

  // Captain Nutrition Program & Shared Snapshot
  const [nutritionProgram, setNutritionProgram] = useState(getNutritionProgram);
  const [showMyMealsPreview, setShowMyMealsPreview] = useState(false);
  const [expandedMemberMealIds, setExpandedMemberMealIds] = useState({});
  const [expandedBuddyNutIds, setExpandedBuddyNutIds] = useState({});
  const [buddyNutInput, setBuddyNutInput] = useState('');
  const [nutMigrationNeeded, setNutMigrationNeeded] = useState(false);

  // Squad Wagers & Stakes State
  const [wagerStakeKey, setWagerStakeKey] = useState(() => {
    try {
      return localStorage.getItem(WAGER_STORAGE_KEY) || 'coffee';
    } catch {
      return 'coffee';
    }
  });

  const handleSelectWager = (key) => {
    sounds.tap();
    setWagerStakeKey(key);
    try {
      localStorage.setItem(WAGER_STORAGE_KEY, key);
    } catch {}
  };

  const maxBuddiesAllowed = getMaxGymBuddies();
  const membership = getAiMembership();
  const authUser = getAuthState()?.user;
  const [familyState, setFamilyState] = useState({ source: 'local', group: null, migrationNeeded: false });
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [familyBusy, setFamilyBusy] = useState(false);

  const refreshFamily = async () => {
    if (!authUser?.id) return;
    const res = await getFamilyStatus(authUser);
    setFamilyState(res);
  };

  useEffect(() => {
    refreshFamily();
    const onFam = () => refreshFamily();
    window.addEventListener('fit-family-changed', onFam);
    const unsubStore = subscribe(() => setNutritionProgram(getNutritionProgram()));
    return () => {
      window.removeEventListener('fit-family-changed', onFam);
      unsubStore();
    };
  }, [authUser?.id]);

  const myNutritionSnapshot = React.useMemo(
    () => buildNutritionBuddySnapshot(nutritionProgram, entries, profile, target),
    [nutritionProgram, entries, profile, target]
  );

  // Kaptanın beslenme programı ve takibini bağlı Squad / Aile hesabıyla eşitle
  useEffect(() => {
    if (!authUser?.id) return;
    const payload = myNutritionSnapshot.shareWithBuddy
      ? myNutritionSnapshot
      : {
          hasProgram: false,
          shareWithBuddy: false,
          userName: profile?.name || 'Sporcu',
          updatedAt: new Date().toISOString()
        };
    publishFamilyNutritionSnapshot(authUser, payload)
      .then((res) => {
        if (res?.migrationNeeded) setNutMigrationNeeded(true);
      })
      .catch(() => {});
  }, [authUser?.id, myNutritionSnapshot, profile?.name]);

  const applyImportedBuddySnapshot = React.useCallback((snap) => {
    if (!snap || !snap.userName) return;
    setBuddies((prev) => {
      const idx = prev.findIndex(
        (b) => b.name.trim().toLocaleLowerCase('tr-TR') === snap.userName.trim().toLocaleLowerCase('tr-TR')
      );
      const nutPatch = {
        nutritionPlanName: snap.programName,
        nutritionTargetKcal: snap.targets?.calories || 2200,
        nutritionTargetProtein: snap.targets?.protein || 140,
        nutritionMealsTotal: snap.today?.totalSlots || snap.meals?.length || 4,
        nutritionMealsDoneToday: snap.today?.coveredSlots || 0,
        nutritionAdherencePct: snap.today?.adherencePct || 0,
        nutritionTodayCalories: snap.today?.calories || 0,
        nutritionTodayProtein: snap.today?.protein || 0,
        nutritionMeals: snap.meals || [],
        nutritionUpdatedAt: snap.updatedAt
      };
      if (idx >= 0) {
        return prev.map((b, i) => (i === idx ? { ...b, ...nutPatch } : b));
      }
      if (prev.length >= 3) {
        // İlk sıradaki demoyu veya en eski partneri güncellemek yerine kullanıcıya bilgi ver
        return prev;
      }
      return [
        ...prev,
        {
          id: `buddy_nut_${Date.now()}`,
          name: snap.userName,
          goal: snap.goalLabel || 'Hipertrofi & Beslenme',
          frequency: 4,
          completedThisWeek: 1,
          streak: 1,
          status: 'waiting',
          lastWorkoutName: 'Beslenme senkronlu',
          lastWorkoutTime: 'Az önce bağlandı',
          xp: 250,
          joinedAt: new Date().toLocaleDateString('tr-TR'),
          ...nutPatch
        }
      ];
    });
  }, []);

  // URL (?squad_nut=...) üzerinden gelen arkadaş beslenme paylaşımını otomatik içe aktar
  useEffect(() => {
    const pending = getPendingBuddyNutrition();
    if (pending) {
      applyImportedBuddySnapshot(pending);
      clearPendingBuddyNutrition();
      setNudgeSent(`🥗 ${pending.userName} arkadaşının beslenme programı ve takibi Gym Buddy’ye eklendi!`);
      setTimeout(() => setNudgeSent(''), 4500);
    }
  }, [applyImportedBuddySnapshot]);

  const familyGroup = familyState.group;
  const isFamilyOwner = familyGroup?.ownerId === authUser?.id;
  const familyMembers = familyGroup?.members || [];
  const otherFamilyMembers = familyMembers.filter((m) => m.userId !== authUser?.id);

  const myInviteCode =
    familyGroup?.inviteCode ||
    'FIT-' + (profile?.name ? profile.name.slice(0, 3).toUpperCase() : 'PRO') + '9K2';
  const inviteUrl = familyGroup?.inviteCode
    ? buildFamilyInviteUrl(familyGroup.inviteCode)
    : typeof window !== 'undefined'
      ? `${window.location.origin}/#tools`
      : 'https://fitpwa.app';

  const handleActivateFamily = async () => {
    setFamilyBusy(true);
    try {
      const res = await activateFamilyPlan(authUser, profile?.name || '');
      sounds.success();
      setFamilyState(res);
      setNudgeSent('🎉 4 Kişilik Aile Planın aktif! Davet linkini veya kodunu arkadaşlarına paylaşabilirsin.');
      setTimeout(() => setNudgeSent(''), 4200);
    } catch (err) {
      setNudgeSent(err?.message || 'Aile planı başlatılamadı.');
      setTimeout(() => setNudgeSent(''), 3800);
    } finally {
      setFamilyBusy(false);
    }
  };

  const handleJoinFamily = async (e) => {
    e.preventDefault();
    if (!joinCodeInput.trim()) return;
    setFamilyBusy(true);
    try {
      const res = await confirmAndJoinFamily(authUser, joinCodeInput, profile?.name || '');
      if (!res) return;
      sounds.success();
      setFamilyState(res);
      setJoinCodeInput('');
      setNudgeSent('🤝 Aile Planına kendi hesabınla katıldın! Pro özellikler hesabında açıldı.');
      setTimeout(() => setNudgeSent(''), 4200);
    } catch (err) {
      setNudgeSent(err?.message || 'Davet kodu kabul edilmedi.');
      setTimeout(() => setNudgeSent(''), 4000);
    } finally {
      setFamilyBusy(false);
    }
  };

  const handleRemoveFamilyMember = async (targetUserId) => {
    const isSelf = targetUserId === authUser?.id;
    const msg = isSelf
      ? isFamilyOwner
        ? 'Aile Planını kapatmak ve tüm davetli koltukları sonlandırmak istiyor musun?'
        : 'Bu Aile Planından kendi hesabını çıkarmak istiyor musun?'
      : 'Bu arkadaşı Aile Planından çıkarmak istiyor musun? (Kendi hesabı Free moda döner)';
    if (!confirm(msg)) return;
    setFamilyBusy(true);
    try {
      const res = await leaveOrRemoveFamilyMember(authUser, targetUserId);
      sounds.tap();
      setFamilyState(res || { source: 'local', group: null, migrationNeeded: false });
      setNudgeSent(isSelf ? 'Aile planı bağlantısı güncellendi.' : 'Üye koltuktan çıkarıldı.');
      setTimeout(() => setNudgeSent(''), 3500);
    } catch (err) {
      setNudgeSent(err?.message || 'İşlem tamamlanamadı.');
      setTimeout(() => setNudgeSent(''), 3500);
    } finally {
      setFamilyBusy(false);
    }
  };

  const handleWagerBanter = async (buddyName) => {
    sounds.tap();
    const stake = WAGER_STAKES[wagerStakeKey] || WAGER_STAKES.coffee;
    const text = `Kanka Gym Squad'daki "${stake.title}" iddiamızda durumun kritik! ${stake.penaltyNote} ☕🔥 Güncel skora bak: ${inviteUrl}`;

    if (await shareNative({ title: 'Fit. Squad Düellosu', text, url: inviteUrl })) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'FIT. Squad İddia Durumu',
          text,
          url: inviteUrl
        });
        return;
      } catch (err) {
        if (err.name === 'AbortError') return;
      }
    }

    if (navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(text);
        setNudgeSent(`📋 İddia mesajı kopyalandı! ${buddyName}'a dilediğin kanaldan gönderebilirsin.`);
        setTimeout(() => setNudgeSent(''), 3500);
        return;
      } catch {}
    }
  };

  useEffect(() => {
    try {
      localStorage.setItem(SQUAD_STORAGE_KEY, JSON.stringify(buddies));
    } catch {}
  }, [buddies]);

  const copyCode = () => {
    sounds.tap();
    navigator.clipboard?.writeText(myInviteCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2400);
  };

  const handleShareWhatsApp = async () => {
    sounds.tap();
    const text = `Kanka FIT. uygulamasını aç, bizim Gym Buddy Squad'a katıl, ortak antrenman serisi yapalım! Katılım kodum: ${myInviteCode} 👉 ${inviteUrl}`;

    if (await shareNative({ title: 'Fit. Gym Squad Daveti', text, url: inviteUrl })) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'FIT. Gym Squad Daveti',
          text,
          url: inviteUrl
        });
        return;
      } catch (err) {
        if (err.name === 'AbortError') return;
      }
    }

    if (navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(text);
        setCopiedCode(true);
        setNudgeSent(`📋 Davet metni kopyalandı! Arkadaşına WhatsApp veya dilediğin uygulamadan gönderebilirsin.`);
        setTimeout(() => {
          setCopiedCode(false);
          setNudgeSent('');
        }, 3500);
        return;
      } catch {}
    }
  };

  const handleOpenAddModal = () => {
    sounds.tap();
    if (buddies.length >= 3) {
      setNudgeSent('Maksimum 4 kişilik yerel ekip (Sen + 3 Partner) kapasitesine ulaşıldı.');
      setTimeout(() => setNudgeSent(''), 3500);
      return;
    }
    setShowAddModal(true);
  };

  const handleLoadDemoBuddy = () => {
    sounds.tap();
    setBuddies([
      {
        id: 'buddy_demo_' + Date.now(),
        name: 'Örnek Partner (Demo)',
        goal: 'Hipertrofi & Güç Artışı',
        frequency: 4,
        completedThisWeek: 2,
        streak: 3,
        status: 'waiting',
        lastWorkoutName: 'Üst Vücut (Demo)',
        lastWorkoutTime: 'Cihaz içi örnek veri',
        nutritionPlanName: 'Lean Bulk · Türk Sporcu Mutfağı',
        nutritionTargetKcal: 2650,
        nutritionTargetProtein: 165,
        nutritionMealsTotal: 4,
        nutritionMealsDoneToday: 3,
        xp: 450,
        joinedAt: new Date().toLocaleDateString('tr-TR')
      }
    ]);
  };

  const logBuddySession = (buddyId) => {
    sounds.success();
    setBuddies((prev) =>
      prev.map((b) =>
        b.id === buddyId
          ? {
              ...b,
              completedThisWeek: (b.completedThisWeek || 0) + 1,
              streak: (b.streak || 0) + 1,
              status: 'completed',
              lastWorkoutName: 'Bugün Kaydedildi',
              xp: (b.xp || 0) + 150
            }
          : b
      )
    );
  };

  const logBuddyMeal = (buddyId) => {
    sounds.xpGain();
    setBuddies((prev) =>
      prev.map((b) => {
        if (b.id !== buddyId) return b;
        const total = Number(b.nutritionMealsTotal) || 4;
        const nextDone = Math.min(total, (Number(b.nutritionMealsDoneToday) || 0) + 1);
        return {
          ...b,
          nutritionMealsTotal: total,
          nutritionMealsDoneToday: nextDone,
          xp: (b.xp || 0) + 35
        };
      })
    );
  };

  const handleToggleNutritionShare = () => {
    if (!nutritionProgram) return;
    sounds.tap();
    const updated = {
      ...nutritionProgram,
      shareWithBuddy: nutritionProgram.shareWithBuddy !== true
    };
    saveNutritionProgram(updated);
    setNutritionProgram(updated);
  };

  const handleShareNutritionStatus = async () => {
    sounds.tap();
    const mealLines = (myNutritionSnapshot.meals || [])
      .map((m) => `${m.status !== 'pending' ? '✅' : '⏳'} ${m.category}: ${m.title} (${m.calories} kcal / ${m.protein}g P)`)
      .join('\n');
    const shareUrl =
      myNutritionSnapshot.hasProgram && myNutritionSnapshot.shareWithBuddy === true
        ? buildNutritionShareUrl(myNutritionSnapshot)
        : '';
    const summaryText = [
      `🥗 ${myNutritionSnapshot.userName} · Beslenme Programı & Takibi`,
      `📋 Program: ${myNutritionSnapshot.programName}`,
      `🎯 Hedef: ${myNutritionSnapshot.targets.calories} kcal · ${myNutritionSnapshot.targets.protein}g Protein`,
      `📊 Bugün: ${myNutritionSnapshot.today.calories} kcal · ${myNutritionSnapshot.today.protein}g Protein (%${myNutritionSnapshot.today.adherencePct} uyum)`,
      mealLines ? `\nÖğünler:\n${mealLines}` : '',
      shareUrl ? `\n🔗 Gym Buddy İçe Aktarma Linki:\n${shareUrl}` : ''
    ]
      .filter(Boolean)
      .join('\n');

    if (await shareNative({ title: 'Fit. Squad Beslenme Takibi', text: summaryText })) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'FIT. Squad Beslenme Takibi',
          text: summaryText
        });
        return;
      } catch (err) {
        if (err.name === 'AbortError') return;
      }
    }

    if (navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(summaryText);
        setNudgeSent('📋 Beslenme programın, takip özetin ve aktarım linkin kopyalandı!');
        setTimeout(() => setNudgeSent(''), 3800);
      } catch {}
    }
  };

  const handleCopyNutritionShareLink = async () => {
    sounds.tap();
    if (!myNutritionSnapshot.hasProgram) {
      setNudgeSent('Önce Beslenme sekmesinden kişisel beslenme programı oluşturmalısın.');
      setTimeout(() => setNudgeSent(''), 3800);
      return;
    }
    const shareUrl = buildNutritionShareUrl(myNutritionSnapshot);
    const shareCode = encodeNutritionShareCode(myNutritionSnapshot);
    if (navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(shareUrl || shareCode);
        sounds.success();
        setNudgeSent('🔗 Gym Buddy beslenme paylaşım linki kopyalandı! Arkadaşına gönderebilirsin.');
        setTimeout(() => setNudgeSent(''), 4000);
        return;
      } catch {}
    }
    setBuddyNutInput(shareCode);
    setNudgeSent('Kod kutuya yerleştirildi; kopyalayıp Gym Buddy’ne gönderebilirsin.');
    setTimeout(() => setNudgeSent(''), 3800);
  };

  const handleImportBuddyNutrition = (e) => {
    e.preventDefault();
    const raw = buddyNutInput.trim();
    if (!raw) return;
    const decoded = decodeNutritionShareCode(raw);
    if (!decoded) {
      setNudgeSent('⚠️ Geçersiz beslenme kodu veya linki. FIT-NUT:... kodunu veya ?squad_nut=... linkini yapıştır.');
      setTimeout(() => setNudgeSent(''), 4200);
      return;
    }
    const normalizedName = decoded.userName.trim().toLocaleLowerCase('tr-TR');
    const alreadyExists = buddies.some(
      (b) => b.name.trim().toLocaleLowerCase('tr-TR') === normalizedName
    );
    if (!alreadyExists && buddies.length >= 3) {
      setNudgeSent('⚠️ Squad kadron dolu (en fazla 3 arkadaş). Önce bir partneri çıkarıp tekrar dene.');
      setTimeout(() => setNudgeSent(''), 4200);
      return;
    }
    applyImportedBuddySnapshot(decoded);
    setBuddyNutInput('');
    sounds.success();
    setNudgeSent(`✅ ${decoded.userName} arkadaşının beslenme programı (${decoded.programName}) Gym Buddy’ye eklendi!`);
    setTimeout(() => setNudgeSent(''), 4200);
  };

  const handleCopyMigrationSql = async () => {
    sounds.tap();
    const sql = [
      'alter table public.family_members add column if not exists nutrition_snapshot jsonb;',
      '',
      'create or replace function public._build_family_payload(p_group_id uuid)',
      'returns jsonb language plpgsql security definer set search_path = public as $$',
      'declare v_group public.family_groups%rowtype; v_members jsonb;',
      'begin',
      '  select * into v_group from public.family_groups where id = p_group_id;',
      '  if not found then return null; end if;',
      '  select coalesce(jsonb_agg(jsonb_build_object(',
      "    'userId', fm.user_id, 'name', fm.member_name,",
      "    'role', fm.role, 'nutritionSnapshot', fm.nutrition_snapshot, 'joinedAt', fm.joined_at",
      "  ) order by (fm.role = 'owner') desc, fm.joined_at asc), '[]'::jsonb)",
      '  into v_members from public.family_members fm where fm.group_id = p_group_id;',
      "  return jsonb_build_object('id', v_group.id, 'ownerId', v_group.owner_id, 'ownerName', v_group.owner_name, 'inviteCode', v_group.invite_code, 'maxSeats', v_group.max_seats, 'members', v_members);",
      'end; $$;',
      '',
      'create or replace function public.update_my_family_nutrition(p_snapshot jsonb)',
      'returns jsonb language plpgsql security definer set search_path = public as $$',
      'declare v_uid uuid := auth.uid(); v_group_id uuid;',
      'begin',
      "  if v_uid is null then raise exception 'Giriş yapılmamış'; end if;",
      '  update public.family_members set nutrition_snapshot = p_snapshot where user_id = v_uid returning group_id into v_group_id;',
      '  if v_group_id is null then return null; end if;',
      '  return public._build_family_payload(v_group_id);',
      'end; $$;',
      '',
      'revoke all on function public._build_family_payload(uuid) from public, anon, authenticated;',
      'revoke all on function public.update_my_family_nutrition(jsonb) from public, anon;',
      'grant execute on function public.update_my_family_nutrition(jsonb) to authenticated;'
    ].join('\n');

    if (navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(sql);
        sounds.success();
        setNudgeSent('📋 Supabase SQL güncellemesi kopyalandı! Dashboard > SQL Editor içine yapıştırıp Run diyebilirsin.');
        setTimeout(() => setNudgeSent(''), 4500);
        return;
      } catch {}
    }
    setNudgeSent('supabase/family_migration.sql dosyasını Supabase SQL Editor içinde çalıştırabilirsin.');
    setTimeout(() => setNudgeSent(''), 4200);
  };

  const handleCreateBuddy = (e) => {
    e.preventDefault();
    if (!formName.trim()) return;
    sounds.success();

    const newBuddy = {
      id: 'buddy_' + Date.now(),
      name: formName.trim(),
      goal: formGoal,
      frequency: Number(formFrequency) || 4,
      completedThisWeek: 1,
      streak: 1,
      status: formStatus,
      lastWorkoutName: 'Giriş Seansı',
      lastWorkoutTime: 'Bugün katıldı',
      nutritionPlanName: formNutritionPlan.trim() || 'Yüksek Proteinli Program',
      nutritionTargetKcal: Number(formNutritionKcal) || 2300,
      nutritionTargetProtein: Number(formNutritionProtein) || 150,
      nutritionMealsTotal: Number(formNutritionMealsTotal) || 4,
      nutritionMealsDoneToday: 1,
      xp: 250,
      joinedAt: new Date().toLocaleDateString('tr-TR')
    };

    setBuddies((prev) => [...prev, newBuddy]);
    setShowAddModal(false);
    setFormName('');
  };

  const sendNudge = (buddyId, buddyName, msg) => {
    sounds.success();
    const selectedMsg = msg || NUDGE_MESSAGES[Math.floor(Math.random() * NUDGE_MESSAGES.length)];
    navigator.clipboard?.writeText(selectedMsg).catch(() => {});
    setNudgeSent(`${buddyName} için motivasyon mesajı kopyalandı: "${selectedMsg}"`);

    setTimeout(() => setNudgeSent(''), 4500);
  };

  const removeBuddy = (id) => {
    if (confirm('Bu partneri yerel squad listesinden çıkarmak istediğine emin misin?')) {
      sounds.tap();
      setBuddies((prev) => prev.filter((b) => b.id !== id));
    }
  };

  // Gerçek Squad istatistikleri (sıfır uydurma sayı)
  const squadStreak = buddies.length > 0 ? Math.max(myWeeklySessions, ...buddies.map((b) => b.streak || 0)) : myWeeklySessions;
  const totalSquadWorkouts = myWeeklySessions + buddies.reduce((acc, b) => acc + (b.completedThisWeek || 0), 0);

  return (
    <div className="fx-stack fx-gymBuddyStudio animate-fade-in">
      {/* 1. ÜST HERO SQUAD KOKPİTİ */}
      <div className="fx-card fx-squadHeroCard">
        <div className="fx-squadHeroMain">
          <div className="fx-squadTagGroup">
            <span className="fx-squadBadge">
              <Users size={13} color="#06b6d4" />{' '}
              {familyGroup ? '4 KİŞİLİK AİLE & SQUAD PLANI' : 'ÇOKLU HESAP AİLE & SQUAD // 4 KOLTUK'}
            </span>
            <span className="fx-squadTierTag pro">
              {familyGroup
                ? `✓ AİLE KOLTUĞU: ${familyMembers.length}/${familyGroup.maxSeats || FAMILY_MAX_SEATS}`
                : `✓ YEREL PARTNER: ${buddies.length + 1}/4`}
            </span>
          </div>

          <h2 className="fx-squadHeroTitle">
            Gym Buddy <span>Aile &amp; Squad</span>
          </h2>
          <p className="fx-squadHeroSub">
            1 kişi Aile Planını açar; arkadaşları kendi Google, Apple veya e-posta hesaplarıyla giriş yapıp davet linki veya kodu ile Pro erişime katılır (hesap şifresi paylaşılmaz).
          </p>

          {/* SQUAD / AİLE SLOTLARI GÖSTERGESİ (4 KİŞİLİK MİMARİ) */}
          <div className="fx-squadSlotsTrack">
            {/* Slot 1: Kaptan (Kullanıcı) */}
            <div className="fx-squadSlotCell active captain">
              <div className="fx-squadSlotAvatar">{profile?.name?.charAt(0) || 'K'}</div>
              <div className="fx-squadSlotMeta">
                <b>{profile?.name || 'Sen'} ({familyGroup && !isFamilyOwner ? 'Üye' : 'Kaptan'})</b>
                <small>{membership.isPro ? 'Pro Aktif' : 'Standart'}</small>
              </div>
            </div>

            {/* Slot 2, 3, 4: Connected Family Members or Local Buddies or Empty */}
            {[0, 1, 2].map((slotIdx) => {
              const famMember = otherFamilyMembers[slotIdx];
              const buddy = buddies[slotIdx];
              const isLocked = !famMember && !buddy && slotIdx + 1 >= maxBuddiesAllowed;

              if (famMember) {
                return (
                  <div key={famMember.userId} className="fx-squadSlotCell active">
                    <div className="fx-squadSlotAvatar">{(famMember.name || 'A').charAt(0).toUpperCase()}</div>
                    <div className="fx-squadSlotMeta">
                      <b>{famMember.name}</b>
                      <small>{famMember.role === 'owner' ? '👑 Plan Sahibi' : '🤝 Kendi Hesabı'}</small>
                    </div>
                  </div>
                );
              }

              if (buddy) {
                return (
                  <div key={buddy.id} className="fx-squadSlotCell active">
                    <div className="fx-squadSlotAvatar">{buddy.name.charAt(0)}</div>
                    <div className="fx-squadSlotMeta">
                      <b>{buddy.name}</b>
                      <small>🔥 {buddy.streak}g seri</small>
                    </div>
                  </div>
                );
              }

              return (
                <button
                  key={slotIdx}
                  type="button"
                  className={`fx-squadSlotCell empty ${isLocked ? 'locked' : ''}`}
                  onClick={handleOpenAddModal}
                >
                  <div className="fx-squadSlotAddIcon">
                    {isLocked ? <Crown size={14} color="#f5c451" /> : <UserPlus size={14} />}
                  </div>
                  <div className="fx-squadSlotMeta">
                    <b>{isLocked ? 'Slot Kilitli' : '+ Partner / Davet'}</b>
                    <small>{familyGroup ? 'Davet Bekliyor' : 'Ücretsiz Slot'}</small>
                  </div>
                </button>
              );
            })}
          </div>

          {/* ÇOKLU HESAP AİLE KOLTUK LİSTESİ (VARSA) */}
          {familyGroup && (
            <div style={{ marginTop: 12, padding: 12, borderRadius: 12, background: 'rgba(6, 182, 212, 0.06)', border: '1px solid rgba(6, 182, 212, 0.2)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 6 }}>
                <b style={{ fontSize: 12, color: '#22d3ee' }}>
                  Bağlı Aile Hesapları ({familyMembers.length}/{familyGroup.maxSeats || FAMILY_MAX_SEATS})
                </b>
                <small className="fx-muted" style={{ fontSize: 11 }}>
                  {familyState.source === 'supabase'
                    ? '☁️ Bulut Hesap Senkronizasyonu Aktif'
                    : familyState.migrationNeeded
                      ? 'Cihaz içi çoklu-hesap aktif (Bulut eşleme için SQL migration çalıştırın)'
                      : 'Cihaz içi çoklu-hesap kaydı aktif'}
                </small>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {familyMembers.map((m) => (
                  <div key={m.userId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 10px', borderRadius: 8, background: 'rgba(255,255,255,0.03)', fontSize: 12 }}>
                    <span>
                      {m.role === 'owner' ? '👑' : '🤝'} <b>{m.name}</b>
                      {m.email ? <span className="fx-muted"> · {m.email}</span> : null}
                      {m.userId === authUser?.id ? ' (Sen)' : ''}
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      {isFamilyOwner && m.userId !== authUser?.id && (
                        <button
                          type="button"
                          className="fx-btn fx-btn--xs fx-btn--ghost"
                          onClick={() => handleRemoveFamilyMember(m.userId)}
                          disabled={familyBusy}
                        >
                          Çıkar
                        </button>
                      )}
                      {m.userId === authUser?.id && !isFamilyOwner && (
                        <button
                          type="button"
                          className="fx-btn fx-btn--xs fx-btn--ghost"
                          onClick={() => handleRemoveFamilyMember(authUser.id)}
                          disabled={familyBusy}
                        >
                          Ayrıl
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* SAĞ TELEMETRİ KUTUCUĞU & DAVET KODU / AİLE KATILIMI */}
        <div className="fx-squadQuickConnect">
          <div className="fx-squadTelemetryMini">
            <div className="fx-squadStatPod">
              <Flame size={18} color="#ff4d1c" />
              <div>
                <b>{squadStreak} GÜN</b>
                <small>ORTAK SERİ</small>
              </div>
            </div>
            <div className="fx-squadStatPod">
              <Activity size={18} color="#10b981" />
              <div>
                <b>{totalSquadWorkouts} SEANS</b>
                <small>BU HAFTA TOPLAM</small>
              </div>
            </div>
          </div>

          <div className="fx-squadInviteBox">
            {familyGroup ? (
              <>
                <span className="fx-squadInviteLabel">AİLE PLANI DAVET LİNKİ &amp; KODU:</span>
                <div className="fx-squadCodeRow">
                  <code className="fx-squadCode">{myInviteCode}</code>
                  <button type="button" className="fx-btn fx-btn--sm fx-copyBtn" onClick={copyCode}>
                    {copiedCode ? <Check size={13} color="#00f0ff" /> : <Copy size={13} />}
                    <span>{copiedCode ? 'Kopyalandı' : 'Kodu Kopyala'}</span>
                  </button>
                </div>
                <button
                  type="button"
                  className="fx-btn fx-btn--ghost fx-btn--sm fx-whatsappBtn"
                  onClick={handleShareWhatsApp}
                >
                  <Share2 size={13} color="#25D366" />
                  <span>Davet Linkini Paylaş ({familyMembers.length}/4)</span>
                </button>
              </>
            ) : (
              <>
                <span className="fx-squadInviteLabel">AİLE PLANI BAŞLAT VEYA KOD İLE KATIL:</span>
                <button
                  type="button"
                  className="fx-btn fx-solarBtn fx-btn--sm"
                  onClick={handleActivateFamily}
                  disabled={familyBusy}
                  style={{ width: '100%' }}
                >
                  <Crown size={14} /> {familyBusy ? 'Hazırlanıyor…' : '4 Kişilik Aile Planı Başlat & Kod Al'}
                </button>
                <form onSubmit={handleJoinFamily} style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                  <input
                    type="text"
                    placeholder="Davet kodu: FIT-FAM-..."
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value)}
                    style={{ flex: 1, minWidth: 0, textTransform: 'uppercase', padding: '7px 10px', borderRadius: 8, fontSize: 12 }}
                    aria-label="Aile davet kodu"
                  />
                  <button
                    type="submit"
                    className="fx-btn fx-btn--ghost fx-btn--sm"
                    disabled={familyBusy || !joinCodeInput.trim()}
                  >
                    Katıl
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </div>

      {/* GAZ VERME / BİLDİRİM BANNER'I */}
      {nudgeSent && (
        <div className="fx-nudgeBanner animate-fade-in">
          <Zap size={18} color="#ff4d1c" />
          <span>{nudgeSent}</span>
        </div>
      )}

      {/* 1.5 SQUAD BESLENME PROGRAMI & TAKİBİ (GYM BUDDY GÖRÜNÜRLÜĞÜ) */}
      <div className="fx-card fx-squadNutritionCard">
        <div className="fx-squadNutHead">
          <div>
            <span className="fx-zenModuleEyebrow">
              <Utensils size={12} color="#10b981" /> SQUAD BESLENME RADARI
            </span>
            <h3 style={{ margin: '3px 0 2px', fontSize: 17 }}>
              Gym Buddy Beslenme Programı &amp; Takibi
            </h3>
            <p className="fx-muted fx-small" style={{ margin: 0 }}>
              Kişisel beslenme programın, günlük aldığın makrolar ve öğün uyumun takım arkadaşlarına canlı yansır.
            </p>
          </div>
          {nutritionProgram && (
            <button
              type="button"
              className="fx-btn fx-btn--ghost fx-btn--sm"
              onClick={handleToggleNutritionShare}
              style={{
                borderColor: myNutritionSnapshot.shareWithBuddy ? 'rgba(16, 185, 129, 0.45)' : undefined,
                color: myNutritionSnapshot.shareWithBuddy ? '#10b981' : undefined
              }}
            >
              {myNutritionSnapshot.shareWithBuddy ? <Users size={13} /> : <Lock size={13} />}
              <span>{myNutritionSnapshot.shareWithBuddy ? 'Buddy Görüyor' : 'Gizli'}</span>
            </button>
          )}
        </div>

        {/* Kaptanın Paylaşılan Beslenme Kartı */}
        <div className="fx-squadMyNutritionBox">
          <div className="fx-squadMyNutTop">
            <div>
              <b>{profile?.name || 'Sen'} · {myNutritionSnapshot.programName}</b>
              <small className="fx-muted" style={{ display: 'block' }}>
                Hedef: {myNutritionSnapshot.targets.calories} kcal · {myNutritionSnapshot.targets.protein}g P ·{' '}
                {myNutritionSnapshot.targets.carbs}g K · {myNutritionSnapshot.targets.fat}g Y
                {myNutritionSnapshot.userRequest ? ` · İstek: "${myNutritionSnapshot.userRequest}"` : ''}
              </small>
            </div>
            <div className="fx-squadNutScorePill">
              <b>%{myNutritionSnapshot.today.adherencePct}</b>
              <small>Bugün Uyum</small>
            </div>
          </div>

          <div className="fx-squadNutMetersRow">
            <span>
              Bugün Alınan: <b>{myNutritionSnapshot.today.calories}</b> / {myNutritionSnapshot.targets.calories} kcal
            </span>
            <span>
              Protein: <b>{myNutritionSnapshot.today.protein}g</b> / {myNutritionSnapshot.targets.protein}g
            </span>
            {myNutritionSnapshot.hasProgram && (
              <span>
                Öğün Takibi: <b>{myNutritionSnapshot.today.coveredSlots}/{myNutritionSnapshot.today.totalSlots}</b>
              </span>
            )}
            <span>
              7g Ort. Uyum: <b>%{myNutritionSnapshot.weeklyAvgAdherence}</b>
            </span>
          </div>

          <div className="fx-buddyTrack" style={{ marginTop: 8 }}>
            <span
              style={{
                width: `${myNutritionSnapshot.today.adherencePct}%`,
                background:
                  myNutritionSnapshot.today.adherencePct >= 75
                    ? '#10b981'
                    : myNutritionSnapshot.today.adherencePct >= 40
                      ? '#f59e0b'
                      : '#ff4d1c'
              }}
            />
          </div>

          {myNutritionSnapshot.hasProgram && myNutritionSnapshot.meals.length > 0 && (
            <div style={{ marginTop: 10 }}>
              <button
                type="button"
                className="fx-btn fx-btn--text fx-btn--sm"
                onClick={() => setShowMyMealsPreview((v) => !v)}
                style={{ paddingLeft: 0 }}
              >
                {showMyMealsPreview ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                <span>
                  {showMyMealsPreview
                    ? 'Öneri Öğün Programını Gizle'
                    : `Bugünkü Öneri Öğün Programını Gör (${myNutritionSnapshot.meals.length} Öğün)`}
                </span>
              </button>

              {showMyMealsPreview && (
                <div className="fx-squadMealPreviewList animate-fade-in">
                  {myNutritionSnapshot.meals.map((m) => (
                    <div key={m.slotId} className={`fx-squadMealPreviewRow ${m.status !== 'pending' ? 'done' : ''}`}>
                      <div>
                        <span className="mealCatBadge">{m.category}</span>
                        <b>{m.title}</b>
                        <small>
                          {m.time} · {m.calories} kcal · {m.protein}g Protein
                        </small>
                      </div>
                      <span className={`fx-squadMealStatus ${m.status !== 'pending' ? 'done' : ''}`}>
                        {m.status !== 'pending' ? '✓ Uygulandı' : '⏳ Bekliyor'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="fx-btnRow" style={{ marginTop: 10 }}>
            <button
              type="button"
              className="fx-btn fx-btn--ghost fx-btn--sm"
              onClick={handleShareNutritionStatus}
            >
              <Share2 size={13} /> Beslenme Takibini Paylaş
            </button>
            {myNutritionSnapshot.hasProgram && myNutritionSnapshot.shareWithBuddy && (
              <button
                type="button"
                className="fx-btn fx-btn--ghost fx-btn--sm"
                onClick={handleCopyNutritionShareLink}
              >
                <Link2 size={13} /> Buddy Linki Kopyala
              </button>
            )}
            {onNavigate && (
              <button
                type="button"
                className="fx-btn fx-solarBtn fx-btn--sm"
                onClick={() => {
                  sounds.tap();
                  onNavigate('nutrition', 'log');
                }}
              >
                <Utensils size={13} />{' '}
                {myNutritionSnapshot.hasProgram ? 'Beslenme Programını Yönet' : 'Beslenme Programı Oluştur →'}
              </button>
            )}
          </div>
        </div>

        {/* VERİTABANSIZ ANLIK BUDDY BESLENME AKTARIMI (P2P LINK / KOD) */}
        <form className="fx-squadNutImportForm" onSubmit={handleImportBuddyNutrition}>
          <div className="fx-squadInviteLabel">
            ARKADAŞININ BESLENME PROGRAMINI EKLE (FIT-NUT KODU VEYA LİNK)
          </div>
          <div className="fx-squadNutImportRow">
            <input
              type="text"
              className="fx-input fx-input--sm"
              placeholder="Arkadaşının gönderdiği linki veya FIT-NUT:... kodunu yapıştır"
              value={buddyNutInput}
              onChange={(e) => setBuddyNutInput(e.target.value)}
            />
            <button
              type="submit"
              className="fx-btn fx-btn--primary fx-btn--sm"
              disabled={!buddyNutInput.trim()}
            >
              <Link2 size={13} /> Programa Ekle
            </button>
          </div>
        </form>

        {nutMigrationNeeded && (
          <div className="fx-squadSqlHint">
            <span>
              ☁️ <b>Bulut Senkron İpucu:</b> Yukarıdaki linkle anında paylaşabilirsin; Supabase bulut eşitlemesi için{' '}
              <code>family_migration.sql</code> güncellemesini çalıştır.
            </span>
            <button
              type="button"
              className="fx-btn fx-btn--ghost fx-btn--sm"
              onClick={handleCopyMigrationSql}
            >
              <Copy size={13} /> SQL Güncellemesini Kopyala
            </button>
          </div>
        )}

        {/* Bağlı Çoklu Hesap Üyelerinin Beslenme Programı & Takibi */}
        {otherFamilyMembers.length > 0 && (
          <div className="fx-squadMemberNutGrid">
            {otherFamilyMembers.map((member) => {
              const snap = member.nutritionSnapshot;
              const isOpen = !!expandedMemberMealIds[member.userId];
              return (
                <div key={member.userId} className="fx-squadMemberNutCard">
                  <div className="fx-squadMyNutTop">
                    <div>
                      <b>🤝 {member.name}</b>
                      <small className="fx-muted" style={{ display: 'block' }}>
                        {snap && snap.shareWithBuddy === true
                          ? `${snap.programName} · Hedef: ${snap.targets?.calories || '—'} kcal / ${snap.targets?.protein || '—'}g P`
                          : 'Henüz paylaşılan beslenme programı yok'}
                      </small>
                    </div>
                    {snap && snap.shareWithBuddy === true && (
                      <span className="fx-squadTierTag pro">
                        %{snap.today?.adherencePct || 0} Uyum
                      </span>
                    )}
                  </div>

                  {snap && snap.shareWithBuddy === true && (
                    <>
                      <div className="fx-squadNutMetersRow" style={{ marginTop: 6 }}>
                        <span>
                          Bugün: <b>{snap.today?.calories || 0}</b> kcal · <b>{snap.today?.protein || 0}g</b> P
                        </span>
                        <span>
                          Öğün: <b>{snap.today?.coveredSlots || 0}/{snap.today?.totalSlots || 0}</b>
                        </span>
                      </div>

                      {Array.isArray(snap.meals) && snap.meals.length > 0 && (
                        <div style={{ marginTop: 6 }}>
                          <button
                            type="button"
                            className="fx-btn fx-btn--text fx-btn--sm"
                            style={{ paddingLeft: 0 }}
                            onClick={() =>
                              setExpandedMemberMealIds((prev) => ({
                                ...prev,
                                [member.userId]: !prev[member.userId]
                              }))
                            }
                          >
                            {isOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                            <span>{isOpen ? 'Öğünlerini Gizle' : `Program Öğünlerini Gör (${snap.meals.length})`}</span>
                          </button>
                          {isOpen && (
                            <div className="fx-squadMealPreviewList">
                              {snap.meals.map((m) => (
                                <div key={m.slotId} className={`fx-squadMealPreviewRow ${m.status !== 'pending' ? 'done' : ''}`}>
                                  <div>
                                    <span className="mealCatBadge">{m.category}</span>
                                    <b>{m.title}</b>
                                    <small>{m.calories} kcal · {m.protein}g P</small>
                                  </div>
                                  <span className={`fx-squadMealStatus ${m.status !== 'pending' ? 'done' : ''}`}>
                                    {m.status !== 'pending' ? '✓ Yedi' : '⏳'}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 2. SQUAD ÜYELERİ KARTLARI */}
      <div className="fx-squadRosterSection">
        <div className="fx-squadRosterHead">
          <div>
            <h3 className="fx-squadSectionTitle">Aktif Takım Üyeleri ({buddies.length + 1}/4)</h3>
            <p className="fx-squadSectionSub">Arkadaşlarının canlı durumunu gör, motivasyon gönder ve seriyi koru.</p>
          </div>
          <button
            type="button"
            className="fx-btn fx-solarBtn fx-btn--sm"
            onClick={handleOpenAddModal}
          >
            <UserPlus size={14} /> Yeni Partner Ekle
          </button>
        </div>

        <div className="fx-squadCardsGrid">
          {buddies.length === 0 && (
            <div className="fx-card" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: 24 }}>
              <Users size={28} color="#06b6d4" style={{ marginBottom: 8 }} />
              <h4 style={{ margin: '4px 0 6px' }}>Henüz Yerel Antrenman Partneri Yok</h4>
              <p style={{ margin: '0 0 14px', fontSize: 13, color: 'var(--fx-muted)' }}>
                Gerçek spor arkadaşını ekle veya düzeni denemek için demo partner yükle.
              </p>
              <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
                <button type="button" className="fx-btn fx-solarBtn fx-btn--sm" onClick={handleOpenAddModal}>
                  <UserPlus size={14} /> Partner Ekle
                </button>
                <button type="button" className="fx-btn fx-btn--ghost fx-btn--sm" onClick={handleLoadDemoBuddy}>
                  Örnek Partner Yükle (Demo)
                </button>
              </div>
            </div>
          )}

          {buddies.map((b) => {
            const isLive = b.status === 'training_now';
            const isDone = b.status === 'completed';

            return (
              <div key={b.id} className="fx-card fx-squadBuddyCard">
                <div className="fx-buddyTop">
                  <div className="fx-buddyIdentity">
                    <div className="fx-buddyAvatar">
                      {b.name.charAt(0)}
                      <span className={`fx-liveBeacon ${isLive ? 'pulse-green' : isDone ? 'done-green' : ''}`} />
                    </div>
                    <div>
                      <h4 className="fx-buddyName">{b.name}</h4>
                      <span className="fx-buddyGoal">{b.goal}</span>
                    </div>
                  </div>

                  <div className="fx-buddyFlameBadge">
                    <Flame size={15} color="#ff4d1c" />
                    <b>{b.streak} Gün</b>
                  </div>
                </div>

                {/* CANLI DURUM PİLİ */}
                <div className="fx-buddyStatusRow">
                  <span className="fx-statusEyebrow">CANLI DURUM:</span>
                  {isLive ? (
                    <span className="fx-liveStatusPill live">
                      <Dumbbell size={13} className="animate-spin" /> Şu an Salonda Basıyor!
                    </span>
                  ) : isDone ? (
                    <span className="fx-liveStatusPill done">
                      <Check size={13} /> Seans Tamamlandı ({b.lastWorkoutName})
                    </span>
                  ) : (
                    <span className="fx-liveStatusPill idle">
                      <Clock size={13} /> Henüz Başlamadı · Dürt ve Salona Çağır!
                    </span>
                  )}
                </div>

                {/* HAFTALIK İLERLEME */}
                <div className="fx-buddyProgressRow">
                  <div className="fx-progressLabels">
                    <span>Haftalık Hedef: {b.completedThisWeek || 3}/{b.frequency || 4} Seans</span>
                    <b>%{Math.min(100, Math.round(((b.completedThisWeek || 3) / (b.frequency || 4)) * 100))}</b>
                  </div>
                  <div className="fx-buddyTrack">
                    <span style={{ width: `${Math.min(100, ((b.completedThisWeek || 3) / (b.frequency || 4)) * 100)}%` }} />
                  </div>
                </div>

                {/* PARTNERİN BESLENME PROGRAMI & TAKİBİ */}
                <div className="fx-buddyNutritionBox">
                  <div className="fx-progressLabels">
                    <span>
                      <Utensils size={12} color="#10b981" style={{ verticalAlign: 'middle', marginRight: 4 }} />
                      {b.nutritionPlanName || 'Yüksek Proteinli Beslenme'} ({b.nutritionTargetKcal || 2350} kcal / {b.nutritionTargetProtein || 150}g P)
                    </span>
                    <b style={{ color: 'var(--dz-up)' }}>
                      {b.nutritionMealsDoneToday ?? 2}/{b.nutritionMealsTotal || 4} Öğün
                      {typeof b.nutritionAdherencePct === 'number' ? ` · %${b.nutritionAdherencePct}` : ''}
                    </b>
                  </div>
                  {(b.nutritionTodayCalories > 0 || b.nutritionTodayProtein > 0) && (
                    <div className="fx-squadNutMetersRow" style={{ marginTop: 4, fontSize: 11 }}>
                      <span>
                        Bugün: <b>{b.nutritionTodayCalories || 0}</b> kcal · <b>{b.nutritionTodayProtein || 0}g</b> P
                      </span>
                    </div>
                  )}
                  <div className="fx-buddyTrack" style={{ marginTop: 4 }}>
                    <span
                      style={{
                        width: `${Math.min(100, Math.round(((b.nutritionMealsDoneToday ?? 2) / (b.nutritionMealsTotal || 4)) * 100))}%`,
                        background: 'var(--dz-up)'
                      }}
                    />
                  </div>

                  {Array.isArray(b.nutritionMeals) && b.nutritionMeals.length > 0 && (
                    <div style={{ marginTop: 6 }}>
                      <button
                        type="button"
                        className="fx-btn fx-btn--text fx-btn--sm"
                        style={{ paddingLeft: 0 }}
                        onClick={() => {
                          sounds.tap();
                          setExpandedBuddyNutIds((prev) => ({
                            ...prev,
                            [b.id]: !prev[b.id]
                          }));
                        }}
                      >
                        {expandedBuddyNutIds[b.id] ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                        <span>
                          {expandedBuddyNutIds[b.id]
                            ? 'Öğün Programını Gizle'
                            : `Öğün Programını Gör (${b.nutritionMeals.length})`}
                        </span>
                      </button>
                      {expandedBuddyNutIds[b.id] && (
                        <div className="fx-squadMealPreviewList">
                          {b.nutritionMeals.map((m) => (
                            <div
                              key={m.slotId || `${b.id}_${m.category}`}
                              className={`fx-squadMealPreviewRow ${m.status !== 'pending' ? 'done' : ''}`}
                            >
                              <div>
                                <span className="mealCatBadge">{m.category}</span>
                                <b>{m.title}</b>
                                <small>{m.calories} kcal · {m.protein}g P</small>
                              </div>
                              <span className={`fx-squadMealStatus ${m.status !== 'pending' ? 'done' : ''}`}>
                                {m.status !== 'pending' ? '✓ Yedi' : '⏳'}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* HIZLI DÜRT / GAZ VER BUTONLARI */}
                <div className="fx-nudgeActionPod">
                  <span className="fx-nudgePodTitle">
                    <Zap size={13} color="#f5c451" /> HIZLI DÜRT / MOTİVASYON:
                  </span>
                  <div className="fx-nudgeChips">
                    <button
                      type="button"
                      className="fx-nudgeChip"
                      onClick={() => sendNudge(b.id, b.name, 'Hadi basıyoruz, salonda bekliyorum! 🔥')}
                    >
                      🔥 Salondayım, gel!
                    </button>
                    <button
                      type="button"
                      className="fx-nudgeChip"
                      onClick={() => sendNudge(b.id, b.name, 'Seriyi bozma şampiyon, bugün basma günü! ⚡')}
                    >
                      ⚡ Seriyi bozma!
                    </button>
                    <button
                      type="button"
                      className="fx-nudgeChip"
                      onClick={() => sendNudge(b.id, b.name, 'Bugün beslenme programına ve protein hedefine uyuyor muyuz? 🥗💪')}
                    >
                      🥗 Makrolar tamam mı?
                    </button>
                  </div>
                </div>

                <div className="fx-buddyCardFoot">
                  <button
                    type="button"
                    className="fx-btn fx-btn--ghost fx-btn--sm"
                    onClick={() => logBuddySession(b.id)}
                  >
                    <Check size={14} /> +1 Seans
                  </button>
                  <button
                    type="button"
                    className="fx-btn fx-btn--ghost fx-btn--sm"
                    onClick={() => logBuddyMeal(b.id)}
                  >
                    <Utensils size={13} /> +1 Öğün
                  </button>
                  {onStartWorkout && (
                    <button
                      type="button"
                      className="fx-btn fx-solarBtn fx-btn--sm"
                      onClick={onStartWorkout}
                    >
                      <Dumbbell size={14} /> Birlikte Başlat
                    </button>
                  )}
                  <button
                    type="button"
                    className="fx-iconBtn fx-removeBuddyBtn"
                    onClick={() => removeBuddy(b.id)}
                    title="Squad'dan Çıkar"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. HAFTALIK SQUAD İDDİASI & CEZA ODASI (WAGER ARENA) */}
      <div className="fx-card fx-squadWagerCard">
        <div className="fx-wagerHead">
          <div>
            <div className="fx-wagerTagRow">
              <span className="fx-wagerTag">🔥 HAFTALIK REKABET &amp; İDDİA</span>
              <span className="fx-wagerGoalTag">HEDEF: 4 SEANS / HAFTA</span>
            </div>
            <h3 className="fx-wagerTitle">
              {WAGER_STAKES[wagerStakeKey]?.icon} {WAGER_STAKES[wagerStakeKey]?.title}
            </h3>
            <p className="fx-wagerSub">
              {WAGER_STAKES[wagerStakeKey]?.desc}
            </p>
          </div>
        </div>

        {/* İDDİA ÇEŞİDİ SEÇİCİ KAPSÜLLERİ */}
        <div className="fx-wagerSelectorGrid">
          {Object.values(WAGER_STAKES).map((stake) => (
            <button
              key={stake.id}
              type="button"
              className={`fx-wagerStakeBtn ${wagerStakeKey === stake.id ? 'active' : ''}`}
              onClick={() => handleSelectWager(stake.id)}
            >
              <span className="fx-stakeIcon">{stake.icon}</span>
              <div className="fx-stakeMeta">
                <b>{stake.title}</b>
                <small>{stake.badge}</small>
              </div>
            </button>
          ))}
        </div>

        {/* TAKIMIN İDDİA DURUMU (KİM GÜVENDE, KİM CEZA TEHLİKESİNDE?) */}
        <div className="fx-wagerTrackSection">
          <span className="fx-wagerTrackLabel">TAKIMIN GÜNCEL İDDİA DURUMU:</span>
          <div className="fx-wagerMembersGrid">
            {/* KAPTAN (SEN) */}
            <div className={`fx-wagerMemberCell ${myWeeklySessions >= myTarget ? 'safe' : 'danger'}`}>
              <div className="fx-wagerMemberIdentity">
                <span className="fx-wagerAvatar">👑</span>
                <div>
                  <strong>{profile?.name || 'Sen (Kaptan)'}</strong>
                  <small>{myWeeklySessions} / {myTarget} Seans Tamamlandı</small>
                </div>
              </div>
              <span className={`fx-wagerStatusBadge ${myWeeklySessions >= myTarget ? 'safe' : 'danger'}`}>
                <Check size={12} /> {myWeeklySessions >= myTarget ? 'HEDEFTE' : 'DEVAM ET'}
              </span>
            </div>

            {/* DİĞER SQUAD ÜYELERİ */}
            {buddies.map((b) => {
              const completed = b.completedThisWeek || 1;
              const isSafe = completed >= 4;
              return (
                <div
                  key={b.id}
                  className={`fx-wagerMemberCell ${isSafe ? 'safe' : 'danger'}`}
                >
                  <div className="fx-wagerMemberIdentity">
                    <span className="fx-wagerAvatar">{b.name.charAt(0)}</span>
                    <div>
                      <strong>{b.name}</strong>
                      <small>{completed} / 4 Seans Tamamlandı</small>
                    </div>
                  </div>
                  <div className="fx-wagerActionGroup">
                    {isSafe ? (
                      <span className="fx-wagerStatusBadge safe">
                        <Check size={12} /> KAZANDI
                      </span>
                    ) : (
                      <>
                        <span className="fx-wagerStatusBadge danger">
                          <AlertCircle size={12} /> CEZA TEHLİKESİNDE
                        </span>
                        <button
                          type="button"
                          className="fx-btn fx-btn--xs fx-wagerBanterBtn"
                          onClick={() => handleWagerBanter(b.name)}
                          title="Arkadaşa cezasını WhatsApp'tan hatırlat"
                        >
                          <Coffee size={12} /> Dürt
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="fx-wagerContractCTA" style={{ marginTop: 16 }}>
          <button
            type="button"
            className="fx-btn fx-solarBtn fx-btn--block"
            onClick={() => {
              sounds.tap();
              setShowContractModal(true);
            }}
            style={{ fontWeight: 800, padding: '12px 16px' }}
          >
            <FileText size={16} /> 📜 Resmi İddia Sözleşmesi İmzala &amp; Düello Başlat
          </button>
        </div>
      </div>

      {/* 4. SQUAD XP LİDERLİK TABLOSU & HAFTALIK AKIŞ */}
      <div className="fx-squadBottomGrid">
        {/* SOL: HAFTALIK SQUAD LİDERLİK PANOSU */}
        <div className="fx-card fx-squadLeaderboard">
          <div className="fx-cardHead">
            <div>
              <span className="fx-zenModuleEyebrow">HAFTALIK REKABET</span>
              <h3 style={{ margin: '2px 0 0', fontSize: 16 }}>Squad XP Liderlik Tablosu</h3>
            </div>
            <Award size={18} color="#f5c451" />
          </div>

          <div className="fx-leaderboardList">
            <div className="fx-leaderRow rank-1">
              <span className="fx-rankNum">1</span>
              <div className="fx-leaderMeta">
                <b>{profile?.name || 'Sen (Kaptan)'}</b>
                <small>
                  {myWeeklySessions} Seans Bu Hafta · 🥗 %{myNutritionSnapshot.today.adherencePct} Beslenme
                </small>
              </div>
              <strong className="fx-leaderXp">{myXp.toLocaleString('tr-TR')} XP</strong>
            </div>

            {buddies.map((b, idx) => {
              const buddyNutPct = Math.min(
                100,
                Math.round(((b.nutritionMealsDoneToday ?? 2) / (b.nutritionMealsTotal || 4)) * 100)
              );
              return (
                <div key={b.id} className={`fx-leaderRow rank-${idx + 2}`}>
                  <span className="fx-rankNum">{idx + 2}</span>
                  <div className="fx-leaderMeta">
                    <b>{b.name}</b>
                    <small>
                      {b.completedThisWeek || 0} Seans Bu Hafta · 🥗 %{buddyNutPct} Beslenme
                    </small>
                  </div>
                  <strong className="fx-leaderXp">{(b.xp || 0).toLocaleString('tr-TR')} XP</strong>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ARKADAŞ EKLEME MODALI */}
      {showAddModal && (
        <div className="fx-modalBackdrop" onClick={() => setShowAddModal(false)}>
          <div
            className="fx-modal fx-addBuddyModal animate-scale-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="fx-modalHead">
              <div>
                <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <UserPlus size={18} color="#00f0ff" /> Squad'a Arkadaş Ekle
                </h3>
                <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--fx-muted)' }}>
                  Arkadaşının adını ve hedefini girerek ortak telemetriye bağla.
                </p>
              </div>
              <button
                type="button"
                className="fx-modalClose"
                onClick={() => setShowAddModal(false)}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateBuddy} className="fx-formStack">
              <div className="fx-field">
                <label>Arkadaşının Adı &amp; Soyadı</label>
                <input
                  type="text"
                  placeholder="Örn: Burak Kaya"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  autoFocus
                  required
                />
              </div>

              <div className="fx-field">
                <label>Antrenman Hedefi</label>
                <select value={formGoal} onChange={(e) => setFormGoal(e.target.value)}>
                  <option value="Hipertrofi & Kas Kütlesi">Hipertrofi &amp; Kas Kütlesi</option>
                  <option value="Kuvvet & Powerlifting">Kuvvet &amp; Powerlifting</option>
                  <option value="Yağ Yakımı & Definasyon">Yağ Yakımı &amp; Definasyon</option>
                  <option value="Kondisyon & Dayanıklılık">Kondisyon &amp; Dayanıklılık</option>
                </select>
              </div>

              <div className="fx-field">
                <label>Haftalık Hedef Seans Sayısı</label>
                <select value={formFrequency} onChange={(e) => setFormFrequency(e.target.value)}>
                  <option value="3">Haftada 3 Gün</option>
                  <option value="4">Haftada 4 Gün</option>
                  <option value="5">Haftada 5 Gün</option>
                  <option value="6">Haftada 6 Gün</option>
                </select>
              </div>

              <div className="fx-field">
                <label>Başlangıç Canlı Durumu</label>
                <select value={formStatus} onChange={(e) => setFormStatus(e.target.value)}>
                  <option value="training_now">🏋️ Şu an salonda aktif</option>
                  <option value="completed">✅ Bugün tamamladı</option>
                  <option value="waiting">⏰ Beklemede / Dinlenmede</option>
                </select>
              </div>

              <div className="fx-field">
                <label>Beslenme Programı Adı</label>
                <input
                  type="text"
                  placeholder="Örn: Yüksek Proteinli Türk Sporcu"
                  value={formNutritionPlan}
                  onChange={(e) => setFormNutritionPlan(e.target.value)}
                />
              </div>

              <div className="fx-grid3" style={{ gap: 8 }}>
                <div className="fx-field" style={{ margin: 0 }}>
                  <label>Hedef (kcal)</label>
                  <input
                    type="number"
                    min="1200"
                    max="6000"
                    value={formNutritionKcal}
                    onChange={(e) => setFormNutritionKcal(e.target.value)}
                  />
                </div>
                <div className="fx-field" style={{ margin: 0 }}>
                  <label>Protein (g)</label>
                  <input
                    type="number"
                    min="50"
                    max="400"
                    value={formNutritionProtein}
                    onChange={(e) => setFormNutritionProtein(e.target.value)}
                  />
                </div>
                <div className="fx-field" style={{ margin: 0 }}>
                  <label>Öğün Sayısı</label>
                  <select
                    value={formNutritionMealsTotal}
                    onChange={(e) => setFormNutritionMealsTotal(Number(e.target.value))}
                  >
                    <option value={2}>2 Öğün</option>
                    <option value={3}>3 Öğün</option>
                    <option value={4}>4 Öğün</option>
                    <option value={5}>5 Öğün</option>
                  </select>
                </div>
              </div>

              <button
                type="submit"
                className="fx-btn fx-solarBtn fx-btn--block"
                style={{ marginTop: 12 }}
              >
                <Check size={16} /> Takıma Ekle &amp; Senkronize Et
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ABONELİK MODALI (AİLE & SQUAD PLANINI AÇAR) */}
      {showSubModal && (
        <SubscriptionModal
          initialPlan="family"
          onClose={() => setShowSubModal(false)}
        />
      )}

      {/* RESMİ SQUAD İDDİA SÖZLEŞMESİ VE DÜELLO MODALI */}
      {showContractModal && (
        <WagerContractModal
          profile={profile}
          buddy={buddies[0] || { name: 'Gym Buddy' }}
          stake={WAGER_STAKES[wagerStakeKey]}
          onClose={() => setShowContractModal(false)}
        />
      )}
    </div>
  );
}
