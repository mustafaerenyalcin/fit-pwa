import React, { useState, useEffect } from 'react';
import {
  Clock,
  Users,
  Calculator,
  Zap,
  Droplets,
  Award,
  Flame,
  HeartPulse,
  Scale,
  ArrowLeft,
  Sparkles,
  Layers,
  ChevronRight,
  Timer,
  Dumbbell,
  Activity,
  Ruler,
  Camera,
  Dna
} from 'lucide-react';

// Her araç için tek renkli ikon (emoji yerine)
const TOOL_ICONS = {
  buddy: Users,
  tabata: Timer,
  '1rm': Dumbbell,
  fasting: Clock,
  hydration: Droplets,
  adonis: Ruler,
  metabolic: Flame,
  recovery: HeartPulse,
  body: Scale,
  form_check: Camera,
  genetic: Dna
};
const ToolIcon = ({ id, size = 20 }) => {
  const Icon = TOOL_ICONS[id] || Layers;
  return <Icon size={size} aria-hidden="true" />;
};
import FastingTimer from '../components/FastingTimer.jsx';
import GymBuddyStudio from '../components/GymBuddyStudio.jsx';
import OneRepMaxCalc from '../components/OneRepMaxCalc.jsx';
import TabataIntervalTimer from '../components/TabataIntervalTimer.jsx';
import HydrationSmartLab from '../components/HydrationSmartLab.jsx';
import AdonisRatioCalc from '../components/AdonisRatioCalc.jsx';
import MetabolicEngineCalc from '../components/MetabolicEngineCalc.jsx';
import RecoveryStudio from '../components/RecoveryStudio.jsx';
import StrengthOverloadCard from '../components/StrengthOverloadCard.jsx';
import BodyCompositionPro from '../components/BodyCompositionPro.jsx';
import BeforeAfterSlider from '../components/BeforeAfterSlider.jsx';
import AiFormCheckStudio from '../components/AiFormCheckStudio.jsx';
import GeneticPotentialCalc from '../components/GeneticPotentialCalc.jsx';
import { sounds } from '../lib/audio.js';
import { useI18n } from '../lib/i18n.js';

const TOOLS_CONFIG = [
  {
    id: 'buddy',
    title: 'Gym Buddy & Squad',
    subtitle: 'Arkadaşınla ortak antrenman serisi, beslenme takibi ve haftalık iddia',
    symbol: '🤝',
    category: 'training',
    badge: 'Squad & Beslenme',
    color: 'var(--dz-accent)',
    image: '/images/tools/buddy-squad.svg',
    bg: 'linear-gradient(135deg, rgba(255, 77, 28, 0.18), rgba(255, 77, 28, 0.02))'
  },
  {
    id: 'tabata',
    title: 'HIIT & Tabata Sayacı',
    subtitle: 'Sesli geri sayımlı yüksek yoğunluklu interval kondisyon sayacı',
    symbol: '⏱️',
    category: 'training',
    badge: '8 Tur · 4 Dk',
    color: 'var(--dz-up)',
    image: '/images/tools/tabata-hiit.svg',
    bg: 'linear-gradient(135deg, rgba(16, 185, 129, 0.16), rgba(16, 185, 129, 0.02))'
  },
  {
    id: '1rm',
    title: '1RM & Barbell Plaka',
    subtitle: 'Tahmini tek tekrar maksimumu ve bara takılacak renkli plakalar',
    symbol: '🏋️',
    category: 'training',
    badge: 'Olimpik Bar',
    color: 'var(--dz-warn)',
    image: '/images/tools/1rm-plates.svg',
    bg: 'linear-gradient(135deg, rgba(245, 196, 81, 0.16), rgba(245, 196, 81, 0.02))'
  },
  {
    id: 'fasting',
    title: 'Aralıklı Oruç (16:8)',
    subtitle: '16:8, 18:6 protokolleri ve anlık yağ yakım sayacı',
    symbol: '⏳',
    category: 'nutrition',
    badge: '16:8 Fazı',
    color: 'var(--dz-text)',
    image: '/images/tools/fasting-v2.jpg',
    bg: 'linear-gradient(135deg, rgba(0, 240, 255, 0.15), rgba(0, 240, 255, 0.02))'
  },
  {
    id: 'hydration',
    title: 'Akıllı Hidrasyon & Su',
    subtitle: 'Kilo ve terleme faktörüne göre su hedefi ve elektrolit dengesi',
    symbol: '💧',
    category: 'nutrition',
    badge: 'Canlı Dalga',
    color: '#00b4d8',
    image: '/images/tools/hydration.jpg',
    bg: 'linear-gradient(135deg, rgba(0, 180, 216, 0.16), rgba(0, 180, 216, 0.02))'
  },
  {
    id: 'adonis',
    title: 'Adonis 1.618 Altın Oran',
    subtitle: 'Omuz ve bel çevresiyle Antik Yunan heykeli V-Taper form skoru',
    symbol: '🏛️',
    category: 'biometrics',
    badge: 'Altın Oran',
    color: 'var(--dz-warn)',
    image: '/images/tools/adonis-ratio.svg',
    bg: 'linear-gradient(135deg, rgba(234, 179, 8, 0.16), rgba(234, 179, 8, 0.02))'
  },
  {
    id: 'metabolic',
    title: 'Metabolik Motor & TDEE',
    subtitle: 'Mifflin-St Jeor standardıyla BMR, TDEE ve hedef makro hesaplayıcı',
    symbol: '🔥',
    category: 'nutrition',
    badge: 'BMR & TDEE',
    color: 'var(--dz-accent)',
    image: '/images/tools/metabolic-tdee.svg',
    bg: 'linear-gradient(135deg, rgba(255, 77, 28, 0.16), rgba(255, 77, 28, 0.02))'
  },
  {
    id: 'recovery',
    title: 'İyileşme & HRV Stüdyosu',
    subtitle: 'Toparlanma puanı, kas yorgunluğu ve progresif yüklenme takibi',
    symbol: '🧬',
    category: 'biometrics',
    badge: 'HRV Telemetri',
    color: 'var(--dz-text-2)',
    image: '/images/tools/recovery-hrv.svg',
    bg: 'linear-gradient(135deg, rgba(168, 85, 247, 0.16), rgba(168, 85, 247, 0.02))'
  },
  {
    id: 'body',
    title: 'Vücut Formu & Değişim',
    subtitle: 'Vücut kompozisyonu, yağ oranı ve Before/After fotoğraf kaydırıcı',
    symbol: '📐',
    category: 'biometrics',
    badge: 'Before / After',
    color: 'var(--dz-text-2)',
    image: '/images/tools/body-morph.svg',
    bg: 'linear-gradient(135deg, rgba(148, 163, 184, 0.16), rgba(148, 163, 184, 0.02))'
  },
  {
    id: 'form_check',
    title: 'AI Form & Biyomekanik',
    subtitle: 'Kamera ve yapay zeka ile Squat, Deadlift eklem açısı ve sakatlık analizi',
    symbol: '🦾',
    category: 'training',
    badge: 'AI Biyomekanik',
    color: 'var(--dz-text)',
    image: '/images/tools/form-biomech.svg',
    bg: 'linear-gradient(135deg, rgba(0, 240, 255, 0.16), rgba(0, 240, 255, 0.02))'
  },
  {
    id: 'genetic',
    title: 'Genetik Potansiyel & Doğal Tavan',
    subtitle: 'Casey Butt kemik formülüyle doğal steroidsiz maksimum kas kütlesi ve kol sınırı',
    symbol: '🧬',
    category: 'biometrics',
    badge: 'Casey Butt Sınırı',
    color: 'var(--dz-text)',
    image: '/images/tools/genetic-ceiling.svg',
    bg: 'linear-gradient(135deg, rgba(0, 240, 255, 0.16), rgba(0, 240, 255, 0.02))'
  }
];

export default function ToolsView({
  profile,
  entries,
  target,
  initialToolId = null,
  onClearInitialTool,
  onStartWorkout,
  onNavigate
}) {
  const { t } = useI18n();
  const [selectedToolId, setSelectedToolId] = useState(initialToolId);
  const [categoryFilter, setCategoryFilter] = useState('all');

  useEffect(() => {
    if (initialToolId) {
      setSelectedToolId(initialToolId);
      if (onClearInitialTool) onClearInitialTool();
    }
  }, [initialToolId]);

  const localizedTools = TOOLS_CONFIG.map((tool) => {
    const key = tool.id === 'form_check' ? 'form' : tool.id;
    return {
      ...tool,
      title: t(`tools.t_${key}_title`),
      subtitle: t(`tools.t_${key}_sub`)
    };
  });

  const filteredTools = localizedTools.filter((tool) => {
    if (categoryFilter === 'all') return true;
    return tool.category === categoryFilter;
  });

  const activeTool = localizedTools.find((tool) => tool.id === selectedToolId);

  const openTool = (id) => {
    sounds.tap();
    setSelectedToolId(id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const closeTool = () => {
    sounds.tap();
    setSelectedToolId(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="fx-stack fx-toolsStudioRoot">
      {/* 1. EKRAN: EĞER BİR ARAÇ SEÇİLİ DEĞİLSE TÜM KARE BENTO IZGARASINI GÖSTER (LAUNCHPAD) */}
      {!selectedToolId ? (
        <div className="fx-stack animate-fade-in">
          {/* ÜST EDİTORYAL BAŞLIK */}
          <section className="fx-cockpitHeroBar fx-atelierHeroBar">
            <div className="fx-cockpitGreetCol">
              <h2 className="fx-cockpitGreeting fx-atelierDisplay">
                {t('tools.title1')}
              </h2>
              <p className="fx-cockpitSub">
                {t('tools.sub')}
              </p>
            </div>
          </section>

          {/* KATEGORİ FİLTRE BUTONLARI */}
          <div className="fx-categoryFilterRow">
            <button
              type="button"
              className={`fx-categoryPill ${categoryFilter === 'all' ? 'active' : ''}`}
              onClick={() => {
                sounds.tap();
                setCategoryFilter('all');
              }}
            >
              <span>{t('tools.filterAll')} ({TOOLS_CONFIG.length})</span>
            </button>
            <button
              type="button"
              className={`fx-categoryPill ${categoryFilter === 'training' ? 'active' : ''}`}
              onClick={() => {
                sounds.tap();
                setCategoryFilter('training');
              }}
            >
              <span>{t('tools.filterTraining')}</span>
            </button>
            <button
              type="button"
              className={`fx-categoryPill ${categoryFilter === 'nutrition' ? 'active' : ''}`}
              onClick={() => {
                sounds.tap();
                setCategoryFilter('nutrition');
              }}
            >
              <span>{t('tools.filterNutrition')}</span>
            </button>
            <button
              type="button"
              className={`fx-categoryPill ${categoryFilter === 'biometrics' ? 'active' : ''}`}
              onClick={() => {
                sounds.tap();
                setCategoryFilter('biometrics');
              }}
            >
              <span>{t('tools.filterBiometrics')}</span>
            </button>
          </div>

          {/* KARE BENTO IZGARA (SQUARE BENTO TILES GRID) */}
          <div className="fx-toolsBentoGrid">
            {filteredTools.map((tool) => (
              <button
                key={tool.id}
                type="button"
                className="fx-squareToolCard"
                data-tool-id={tool.id}
                onClick={() => openTool(tool.id)}
                style={{
                  '--card-accent': tool.color,
                  '--card-bg': tool.bg,
                  '--card-image': `url('${tool.image}')`
                }}
              >
                <div className="fx-squareToolTop">
                  <div className="fx-squareToolSymbolBox">
                    <span className="fx-toolSymbol"><ToolIcon id={tool.id} /></span>
                  </div>
                </div>

                <div className="fx-squareToolBody">
                  <h3 className="fx-squareToolTitle">{tool.title}</h3>
                  <p className="fx-squareToolSub">{tool.subtitle}</p>
                </div>

                <div className="fx-squareToolBottom">
                  <span className="fx-openToolLink">
                    {t('tools.openTool')} <ChevronRight size={13} />
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      ) : (
        /* 2. EKRAN: BİR ARAÇ SEÇİLDİĞİNDE - ÜSTTE VE ALTTA MENÜ ÇUBUĞUYLA AKICI GEÇİŞ SAHNESİ */
        <div className="fx-stack fx-activeToolStage animate-slide-up">
          {/* ÜST GEÇİŞ & KONTROL ÇUBUĞU (STICKY TOOLS NAV BAR) */}
          <div className="fx-toolsNavBar">
            <button
              type="button"
              className="fx-toolsBackBtn"
              onClick={closeTool}
              title={t('tools.allToolsBtn')}
            >
              <ArrowLeft size={16} />
              <span>{t('tools.allToolsBtn')}</span>
            </button>

            {/* DİĞER ARAÇLARA TEK TIKLA ATLAMAYI SAĞLAYAN YATAY KARE KISAYOL DOKU */}
            <div className="fx-toolsMiniDock" aria-label={t('tools.allToolsBtn')}>
              {localizedTools.map((tool) => {
                const isActive = tool.id === selectedToolId;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    className={`fx-miniToolSquare ${isActive ? 'active' : ''}`}
                    onClick={() => openTool(tool.id)}
                    title={tool.title}
                    style={{ '--mini-accent': tool.color }}
                  >
                    <span className="fx-miniSymbol"><ToolIcon id={tool.id} size={18} /></span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* AKTİF ARACIN İÇERİĞİ */}
          <div className="fx-toolInnerContainer animate-fade-in" key={selectedToolId}>
            {selectedToolId === 'fasting' && <FastingTimer />}
            {selectedToolId === 'buddy' && (
              <GymBuddyStudio
                profile={profile}
                entries={entries}
                target={target}
                onStartWorkout={onStartWorkout}
                onNavigate={onNavigate}
              />
            )}
            {selectedToolId === '1rm' && <OneRepMaxCalc />}
            {selectedToolId === 'tabata' && <TabataIntervalTimer />}
            {selectedToolId === 'hydration' && (
              <HydrationSmartLab profile={profile} entries={entries} target={target} />
            )}
            {selectedToolId === 'adonis' && <AdonisRatioCalc profile={profile} />}
            {selectedToolId === 'metabolic' && <MetabolicEngineCalc profile={profile} />}
            {selectedToolId === 'recovery' && (
              <div className="fx-stack">
                <RecoveryStudio />
                <StrengthOverloadCard entries={entries} />
              </div>
            )}
            {selectedToolId === 'body' && (
              <div className="fx-stack">
                <BodyCompositionPro profile={profile} entries={entries} />
                <BeforeAfterSlider profile={profile} entries={entries} />
              </div>
            )}
            {selectedToolId === 'form_check' && <AiFormCheckStudio />}
            {selectedToolId === 'genetic' && <GeneticPotentialCalc profile={profile} />}
          </div>

          {/* ALT GEÇİŞ DOKU (MOBİLDE BAŞPARMAKLA ANINDA DİĞER ARACA GEÇİŞ İÇİN) */}
          <div className="fx-toolsBottomDock">
            <button type="button" className="fx-bottomDockBack" onClick={closeTool}>
              <ArrowLeft size={15} /> {t('tools.allToolsBtn')}
            </button>
            <div className="fx-bottomDockIcons">
              {TOOLS_CONFIG.map((t) => {
                const isActive = t.id === selectedToolId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={`fx-bottomDockTile ${isActive ? 'active' : ''}`}
                    onClick={() => openTool(t.id)}
                    title={t.title}
                  >
                    <ToolIcon id={t.id} size={18} />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
