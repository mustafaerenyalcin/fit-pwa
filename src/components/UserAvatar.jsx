import React from 'react';
import { presetColor } from '../lib/avatarPresets.js';

/** Profil resmi ya da adın baş harfi. Ad yanında zaten yazdığı için süs kabul edilir. */
export default function UserAvatar({ avatarUrl, name = 'S', size = 32 }) {
  const photo = avatarUrl && !avatarUrl.startsWith('preset:');
  return (
    <span
      className="dz-avatar"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.42), background: presetColor(avatarUrl) }}
      aria-hidden="true"
    >
      {photo ? <img src={avatarUrl} alt="" /> : name.trim().charAt(0).toLocaleUpperCase('tr-TR') || 'S'}
    </span>
  );
}
