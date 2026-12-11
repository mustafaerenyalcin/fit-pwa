import React, { useState } from 'react';
import { Flame, Shield, ShieldAlert, ShieldCheck, Trophy, Sparkles, Check, Zap, AlertTriangle, Calendar } from 'lucide-react';
import { sounds } from '../lib/audio.js';
import { celebration } from '../lib/celebration.js';

export default function StreakVaultModal({ streak = {}, onClose, onUseShield }) {
  const [shieldActive, setShieldActive] = useState(streak.shieldUsed || false);
  const [shieldsLeft, setShieldsLeft] = useState(streak.shieldsRemaining ?? 2);
  const [justActivated, setJustActivated] = useState(false);

  const isAtRisk = !streak.loggedToday && !shieldActive && streak.current > 0;

  const handleActivateShield = () => {
    if (shieldsLeft <= 0 || shieldActive) return;
    sounds.success();
    celebration.confetti({ count: 70 });
    celebration.floatingBadge({ text: 'Kalkan Aktif!', icon: '🛡️', color: 'var(--dz-text)' });
    setShieldActive(true);
    setShieldsLeft((prev) => Math.max(0, prev - 1));
    setJustActivated(true);

    try {
      localStorage.setItem('fit-active-shield-today', 'true');
    } catch {}

    if (onUseShield) onUseShield();
  };

  const handleFlameTap = (e) => {
    let x = window.innerWidth / 2;
    let y = window.innerHeight / 2;
    if (e && e.currentTarget) {
      const rect = e.currentTarget.getBoundingClientRect();
      x = rect.left + rect.width / 2;
      y = rect.top + rect.height / 2;
    }
    celebration.sparks({ x, y, color: 'var(--dz-accent)', count: 32 });
    celebration.floatingBadge({
      text: `${streak.current || 0} Günlük Ateş!`,
      x,
      y: y - 25,
      icon: '🔥',
      color: 'var(--dz-accent)'
    });
    sounds.xpGain();
  };

  return (
    <div className="fx-modalBackdrop" onClick={onClose}>
      <div className="fx-modal fx-streakVaultModal animate-scale-in" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="fx-modalClose" onClick={onClose} aria-label="Kapat">
          ✕
        </button>

        {/* DUOLINGO TARZI YAŞAYAN ALEV & KOR SAHNESİ (FOTOĞRAFSIZ, SAF ANİMASYON) */}
        <div className="fx-duoStreakStage">
          {/* Pulsing Ember Aura Shockwaves */}
          <div className="fx-duoShockwave fx-duoShockwave--1" />
          <div className="fx-duoShockwave fx-duoShockwave--2" />

          {/* Floating Fire Embers */}
          <div className="fx-duoEmbers">
            <span className="fx-duoSpark sp-1" />
            <span className="fx-duoSpark sp-2" />
            <span className="fx-duoSpark sp-3" />
            <span className="fx-duoSpark sp-4" />
            <span className="fx-duoSpark sp-5" />
          </div>

          {/* Duolingo Squash & Stretch Dancing Flame */}
          <div
            className={`fx-duoFlameHero ${isAtRisk ? 'risk' : 'active'}`}
            onClick={handleFlameTap}
            role="button"
            tabIndex={0}
            style={{ cursor: 'pointer' }}
            title="Ateşi Ateşle!"
          >
            <div className="fx-duoFlameCore">
              <Flame size={76} className="fx-duoFlameSvg" />
            </div>
          </div>

          {/* Duolingo Fiery Streak Counter */}
          <div className="fx-duoStreakNumber">
            <span className="fx-duoDigits">{streak.current || 0}</span>
            <span className="fx-duoLabel">GÜN SERİ</span>
          </div>

          {/* SERİ DURUM PİLİ */}
          <div className="fx-vaultStatusBeacon">
            {streak.loggedToday ? (
              <span className="fx-statusPill safe">
                <Check size={14} /> Bugünkü Seri Kilitlendi
              </span>
            ) : shieldActive ? (
              <span className="fx-statusPill shielded">
                <ShieldCheck size={14} /> Dinlenme Kalkanı Devrede (Serin Güvende)
              </span>
            ) : isAtRisk ? (
              <span className="fx-statusPill danger">
                <AlertTriangle size={14} /> Tehlikede! Bugün Seans Yap veya Kalkanı Aç
              </span>
            ) : (
              <span className="fx-statusPill neutral">
                <Sparkles size={14} /> Bugün İlk Adımı At &amp; Seriyi Başlat
              </span>
            )}
          </div>
        </div>

        {/* 7 GÜNLÜK SERİ TAKVİMİ */}
        <div className="fx-vaultWeekTrack">
          <span className="fx-vaultSubLabel">SON 7 GÜNÜN SERİ ZİNCİRİ:</span>
          <div className="fx-vaultDaysRow">
            {(streak.last7 || []).map((dayItem, idx) => {
              const active = dayItem.active;
              const isToday = dayItem.isToday;
              return (
                <div
                  key={idx}
                  className={`fx-vaultDayCell ${active ? 'active' : ''} ${isToday ? 'today' : ''}`}
                >
                  <span className="fx-vaultDayName">{dayItem.label}</span>
                  <div className="fx-vaultDayFlame">
                    {active ? (
                      <Flame size={16} color="#ff4d1c" />
                    ) : isToday && shieldActive ? (
                      <Shield size={14} color="#00f0ff" />
                    ) : (
                      <span className="fx-vaultEmptyDot" />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* DİNLENME VE SERİ KALKANLARI KASASI */}
        <div className="fx-vaultShieldPod">
          <div className="fx-shieldPodHead">
            <div className="fx-shieldTitleRow">
              <Shield size={18} color="#00f0ff" />
              <h4>Haftalık Dinlenme Kalkanları</h4>
            </div>
            <span className="fx-shieldBadge">{shieldsLeft} / 2 HAZIR</span>
          </div>

          <p className="fx-shieldDesc">
            Hastalık, yoğun seyahat veya zorunlu dinlenme günlerinde serin sıfırlanmasın. Kalkanı aktif ettiğinde bugünkü serin donar ve korunur.
          </p>

          {justActivated ? (
            <div className="fx-shieldSuccessBanner animate-fade-in">
              <ShieldCheck size={16} color="#00f0ff" />
              <span>Kalkan Aktif Edildi! Bugünü dinlenerek geçirebilirsin.</span>
            </div>
          ) : shieldActive ? (
            <button type="button" className="fx-btn fx-btn--block fx-shieldBtn active" disabled>
              <ShieldCheck size={16} /> Dinlenme Kalkanı Bugün Devrede
            </button>
          ) : (
            <button
              type="button"
              className="fx-btn fx-btn--block fx-shieldBtn"
              onClick={handleActivateShield}
              disabled={shieldsLeft <= 0}
            >
              <Shield size={16} />
              {shieldsLeft > 0 ? 'Bugün İçin Kalkanı Devreye Sok (1 Kalkan Kullan)' : 'Kalkan Hakkın Kalmadı'}
            </button>
          )}
        </div>

        {/* SPORCU REKORU & MOTİVASYON */}
        <div className="fx-vaultMetaFooter">
          <div className="fx-vaultRecordItem">
            <Trophy size={16} color="#f5c451" />
            <div>
              <small>EN İYİ SERİ REKORUN</small>
              <b>{streak.best || streak.current || 0} Gün Kesintisiz</b>
            </div>
          </div>
          <div className="fx-vaultRecordItem">
            <Zap size={16} color="#ff4d1c" />
            <div>
              <small>TOPLAM AKTİF GÜN</small>
              <b>{streak.totalActiveDays || 0} Gün Salonda</b>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
