import React, { useState } from 'react';
import {
  Sun,
  Moon,
  Dumbbell,
  Utensils,
  LineChart,
  Bot,
  ChevronLeft,
  ChevronRight,
  WifiOff,
  Home,
  Layers
} from 'lucide-react';
import { today } from '../lib/calculations.js';
import { getTheme, setTheme } from '../lib/notifications.js';
import { useI18n } from '../lib/i18n.js';
import UserAvatar from './UserAvatar.jsx';
import { sounds } from '../lib/audio.js';

const TABS = [
  ['today', 'nav.today', Home],
  ['training', 'nav.training', Dumbbell],
  ['nutrition', 'nav.nutrition', Utensils],
  ['coach', 'nav.coach', Bot],
  ['tools', 'nav.tools', Layers]
];

const shiftDay = (iso, delta) => {
  const d = new Date(iso + 'T12:00:00');
  d.setDate(d.getDate() + delta);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export default function Layout({ tab, setTab, day, setDay, profile, online = true, children }) {
  const { t, locale } = useI18n();
  const userName = profile?.name || t('today.champ');
  const showDate = ['today', 'training', 'nutrition'].includes(tab);
  const isToday = day === today();
  const [theme, setThemeState] = useState(getTheme);

  const toggleTheme = () => {
    const next = setTheme(theme === 'dark' ? 'light' : 'dark');
    setThemeState(next);
  };

  const formatDay = (iso) => {
    const tDay = today();
    if (iso === tDay) return t('header.today');
    return new Date(iso + 'T12:00:00').toLocaleDateString(locale, {
      day: 'numeric',
      month: 'short',
      weekday: 'short'
    });
  };

  return (
    <div className="fx-spatialShell fx-atelierShell fx-modernAppShell">
      {/* Sade ve Temiz Üst Uygulama Barı */}
      <header className="fx-spatialHeaderWrap">
        <div className="fx-spatialHeader fx-atelierHeader">
          <div className="fx-spatialBrandGroup">
            <button type="button" className="fx-spatialLogoBtn" onClick={() => setTab('today')} aria-label={t('nav.today')}>
              <span className="fx-logo fx-atelierLogo">
                FIT<span>.</span>
              </span>
            </button>
          </div>

          {/* Masaüstü Sekmeler */}
          <nav className="fx-spatialTopNav fx-atelierNav" aria-label={t('header.menu')}>
            {TABS.map(([id, key, Icon]) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  className={`fx-spatialNavPill fx-atelierNavBtn ${active ? 'active' : ''}`}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => {
                    sounds.tap();
                    setTab(id);
                  }}
                >
                  <Icon size={16} aria-hidden="true" />
                  <span>{t(key)}</span>
                </button>
              );
            })}
          </nav>

          {/* Sağ Kontroller */}
          <div className="fx-spatialControls">
            {!online && (
              <span className="fx-offline" role="img" aria-label={t('header.offline')} title={t('header.offline')}>
                <WifiOff size={16} aria-hidden="true" />
              </span>
            )}

            {showDate && (
              <div className="fx-dateNav fx-dateNav--spatial">
                <button type="button" onClick={() => setDay(shiftDay(day, -1))} aria-label={t('header.prevDay')}>
                  <ChevronLeft size={16} />
                </button>
                <button type="button" className="fx-dateLabel" onClick={() => setDay(today())} disabled={isToday}>
                  {formatDay(day)}
                </button>
                <button
                  type="button"
                  onClick={() => setDay(shiftDay(day, 1))}
                  disabled={isToday}
                  aria-label={t('header.nextDay')}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            )}

            <button
              type="button"
              className="fx-iconBtn fx-spatialOrbBtn"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? t('header.themeLight') : t('header.themeDark')}
            >
              {theme === 'dark' ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
            </button>

            <button
              type="button"
              className={`fx-spatialUserPod ${tab === 'settings' ? 'active' : ''}`}
              onClick={() => setTab('settings')}
              aria-label={t('nav.settings')}
            >
              <UserAvatar avatarUrl={profile?.avatarUrl} name={userName} size={32} />
              <span className="fx-spatialUserName">{userName}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Ana İçerik Sahnesi */}
      <main className="fx-spatialStage" key={tab}>
        {children}
      </main>

      {/* Mobil Alt Menü Barı */}
      <div className="fx-floatingDockWrap">
        <nav className="fx-floatingDock" aria-label={t('header.menu')}>
          {TABS.map(([id, key, Icon]) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                className={`fx-dockItem ${active ? 'active' : ''}`}
                onClick={() => {
                  sounds.tap();
                  setTab(id);
                }}
                aria-current={active ? 'page' : undefined}
              >
                <div className="fx-dockIconBox">
                  <Icon size={21} strokeWidth={active ? 2.5 : 1.9} />
                </div>
                <span>{id === 'coach' ? t('nav.coachShort') : t(key)}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
