import { useEffect } from 'react';

/** active iken ekranın kapanmasını önler. Desteklemeyen tarayıcıda sessizce hiçbir şey yapmaz. */
export function useWakeLock(active) {
  useEffect(() => {
    if (!active || typeof navigator === 'undefined' || !navigator.wakeLock) return undefined;
    let lock = null;
    let alive = true;
    const acquire = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (alive) lock = next;
        else next.release();
      } catch {}
    };
    acquire();
    // Sekme arka plana gidince kilit kendiliğinden düşer; geri gelince yeniden al
    document.addEventListener('visibilitychange', acquire);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', acquire);
      lock?.release().catch(() => {});
    };
  }, [active]);
}
