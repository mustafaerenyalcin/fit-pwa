import React, { useState, useEffect } from 'react';
import { Card } from './ui.jsx';
import { getNotificationAccess, requestNotificationAccess, syncNativeSmartReminders, isNativeCapacitor } from '../lib/notifications.js';

const REMINDERS_KEY = 'fit-smart-reminders-v1';

export default function SmartReminders({ totals, target, setMessage }) {
  const [permission, setPermission] = useState('unknown');

  useEffect(() => {
    getNotificationAccess().then(setPermission);
  }, []);

  const [prefs, setPrefs] = useState(() => {
    try {
      const raw = localStorage.getItem(REMINDERS_KEY);
      if (raw) return JSON.parse(raw);
    } catch {}
    return {
      water: true,
      protein: true,
      streak: true,
      eveningHour: '20:00'
    };
  });

  useEffect(() => {
    try {
      localStorage.setItem(REMINDERS_KEY, JSON.stringify(prefs));
      if (permission === 'granted') {
        syncNativeSmartReminders(prefs);
      }
    } catch {}
  }, [prefs, permission]);

  const native = isNativeCapacitor();

  const requestPerm = async () => {
    const res = await requestNotificationAccess();
    setPermission(res);
    if (res === 'granted') await syncNativeSmartReminders(prefs);
    else setMessage?.('Bildirim izni verilmedi. Telefon ayarlarından açabilirsin.');
  };

  const togglePref = (key) => {
    setPrefs((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Tarayıcı, uygulama kapalıyken bildirim zamanlayamaz; çalışmayan bir ayar göstermeyelim
  if (!native) {
    return (
      <Card title="Hatırlatıcılar" subtitle="Su, protein ve seri hatırlatmaları telefon uygulamasında çalışır. Tarayıcı, kapalıyken bildirim gönderemez." />
    );
  }

  return (
    <Card
      title="Hatırlatıcılar"
      action={
        permission !== 'granted' && (
          <button type="button" className="fx-btn fx-btn--primary" onClick={requestPerm}>
            Bildirimleri aç
          </button>
        )
      }
    >
      <div className="dz-rows">
        {[
          ['water', 'Su', 'Her gün 14:30'],
          ['protein', 'Protein hedefi', `Her gün ${prefs.eveningHour || '20:00'}`],
          ['streak', 'Günlük seri', 'Her gün 21:30']
        ].map(([key, label, when]) => (
          <button
            key={key}
            type="button"
            role="switch"
            aria-checked={Boolean(prefs[key])}
            className="dz-row"
            onClick={() => togglePref(key)}
          >
            <span className="dz-rowText">
              <b>{label}</b>
              <small>{when}</small>
            </span>
            <span className="dz-switch" aria-hidden="true" />
          </button>
        ))}
      </div>
    </Card>
  );
}
