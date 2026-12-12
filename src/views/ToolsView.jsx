import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  ChevronRight,
  Clock,
  Dna,
  Droplets,
  Dumbbell,
  Flame,
  HeartPulse,
  Ruler,
  Scale,
  Timer,
  Users
} from 'lucide-react';
import { PageHead, Pills } from '../components/ui.jsx';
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
import ProgressPhotos from '../components/ProgressPhotos.jsx';
import AiFormCheckStudio from '../components/AiFormCheckStudio.jsx';
import GeneticPotentialCalc from '../components/GeneticPotentialCalc.jsx';
import { useI18n } from '../lib/i18n.js';

/** [kimlik, ikon, grup, çeviri anahtarı] */
const TOOLS = [
  ['tabata', Timer, 'training', 'tabata'],
  ['1rm', Dumbbell, 'training', '1rm'],
  ['recovery', HeartPulse, 'training', 'recovery'],
  ['form_check', Camera, 'training', 'form'],
  ['buddy', Users, 'training', 'buddy'],
  ['metabolic', Flame, 'nutrition', 'metabolic'],
  ['hydration', Droplets, 'nutrition', 'hydration'],
  ['fasting', Clock, 'nutrition', 'fasting'],
  ['body', Scale, 'biometrics', 'body'],
  ['adonis', Ruler, 'biometrics', 'adonis'],
  ['genetic', Dna, 'biometrics', 'genetic']
];

export default function ToolsView({
  day,
  profile,
  entries,
  target,
  initialToolId = null,
  onClearInitialTool,
  onNavigate,
  onQuickWaterAdd,
  onSaveProfile
}) {
  const { t } = useI18n();
  const [toolId, setToolId] = useState(initialToolId);
  const [group, setGroup] = useState('all');
  const headRef = useRef(null);

  useEffect(() => {
    if (!initialToolId) return;
    setToolId(initialToolId);
    onClearInitialTool?.();
  }, [initialToolId]);

  // Araç açılıp kapanınca başa dön; klavye ve ekran okuyucu da yeni başlıktan devam etsin
  const open = (id) => {
    setToolId(id);
    window.scrollTo({ top: 0 });
    requestAnimationFrame(() => headRef.current?.focus({ preventScroll: true }));
  };

  const active = TOOLS.find(([id]) => id === toolId);

  if (!active) {
    return (
      <div className="dz-stack dz-focusTarget" ref={headRef} tabIndex={-1}>
        <PageHead title={t('tools.title1')}>{t('tools.sub')}</PageHead>
        <Pills
          label={t('tools.title1')}
          value={group}
          onChange={setGroup}
          options={[
            ['all', t('tools.filterAll')],
            ['training', t('tools.filterTraining')],
            ['nutrition', t('tools.filterNutrition')],
            ['biometrics', t('tools.filterBiometrics')]
          ]}
        />
        <ul className="dz-toolGrid">
          {TOOLS.filter(([, , g]) => group === 'all' || g === group).map(([id, Icon, , key]) => (
            <li key={id}>
              <button type="button" className="dz-toolBtn" onClick={() => open(id)}>
                <span className="dz-toolIcon">
                  <Icon size={22} aria-hidden="true" />
                </span>
                <span className="dz-rowText">
                  <b>{t(`tools.t_${key}_title`)}</b>
                  <small>{t(`tools.t_${key}_sub`)}</small>
                </span>
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const key = active[3];
  return (
    <div className="dz-stack dz-focusTarget" ref={headRef} tabIndex={-1}>
      <button type="button" className="dz-linkBtn dz-backBtn" onClick={() => open(null)}>
        <ArrowLeft size={18} aria-hidden="true" /> {t('tools.allToolsBtn')}
      </button>
      <PageHead title={t(`tools.t_${key}_title`)}>{t(`tools.t_${key}_sub`)}</PageHead>

      {toolId === 'fasting' && <FastingTimer />}
      {toolId === 'buddy' && <GymBuddyStudio profile={profile} entries={entries} target={target} onNavigate={onNavigate} />}
      {toolId === '1rm' && <OneRepMaxCalc profile={profile} />}
      {toolId === 'tabata' && <TabataIntervalTimer />}
      {toolId === 'hydration' && (
        <HydrationSmartLab
          day={day}
          profile={profile}
          entries={entries}
          target={target}
          onQuickWaterAdd={onQuickWaterAdd}
          onSaveTarget={(water) => onSaveProfile?.({ water })}
        />
      )}
      {toolId === 'adonis' && <AdonisRatioCalc entries={entries} />}
      {toolId === 'metabolic' && <MetabolicEngineCalc profile={profile} />}
      {toolId === 'recovery' && (
        <>
          <RecoveryStudio />
          <StrengthOverloadCard entries={entries} />
        </>
      )}
      {toolId === 'body' && (
        <>
          <BodyCompositionPro profile={profile} entries={entries} />
          <ProgressPhotos day={day} weight={entries?.weight?.[0]?.payload?.weight || profile?.weight} />
        </>
      )}
      {toolId === 'form_check' && <AiFormCheckStudio />}
      {toolId === 'genetic' && <GeneticPotentialCalc profile={profile} entries={entries} />}
    </div>
  );
}
