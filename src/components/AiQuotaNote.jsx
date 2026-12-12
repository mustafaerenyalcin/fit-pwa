import React, { useEffect, useState } from 'react';
import { getAiQuota } from '../lib/aiQuota.js';

/** Bugün kalan AI hakkı. Hak bitince ne zaman yenileneceğini söyler. */
export default function AiQuotaNote() {
  const [quota, setQuota] = useState(getAiQuota);

  useEffect(() => {
    const update = () => setQuota(getAiQuota());
    window.addEventListener('fit-ai-quota-changed', update);
    return () => window.removeEventListener('fit-ai-quota-changed', update);
  }, []);

  return (
    <span className={`dz-chip ${quota.remaining === 0 ? 'dz-chip--accent' : ''}`}>
      {quota.remaining === 0 ? 'AI hakkın yarın yenilenir' : `AI hakkı ${quota.remaining}/${quota.max}`}
    </span>
  );
}
