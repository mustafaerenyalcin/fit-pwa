/**
 * Interval sayacının saf mantığı. Süre bitiş anına (endsAt) göre hesaplanır;
 * böylece telefon kilitlenince veya sekme arka plana gidince sayaç geri kalmaz.
 */
export const PREP_SECONDS = 5;

const length = (phase, { work, rest }) => (phase === 'prep' ? PREP_SECONDS : phase === 'work' ? work : rest);

export function startInterval(config, now) {
  return { phase: 'prep', round: 1, endsAt: now + PREP_SECONDS * 1000, pausedLeft: null, config };
}

function nextPhase({ phase, round, config }) {
  if (phase === 'prep') return { phase: 'work', round };
  if (phase === 'work') return round >= config.rounds ? { phase: 'finished', round } : { phase: 'rest', round };
  return { phase: 'work', round: round + 1 };
}

/** now anına kadar biten bütün fazları geçer. */
export function advanceInterval(state, now) {
  let s = state;
  while (s.phase !== 'finished' && s.pausedLeft === null && now >= s.endsAt) {
    const next = nextPhase(s);
    s = { ...s, ...next, endsAt: next.phase === 'finished' ? s.endsAt : s.endsAt + length(next.phase, s.config) * 1000 };
  }
  return s;
}

export function skipInterval(state, now) {
  const next = nextPhase(state);
  return { ...state, ...next, pausedLeft: null, endsAt: next.phase === 'finished' ? now : now + length(next.phase, state.config) * 1000 };
}

export const pauseInterval = (state, now) => ({ ...state, pausedLeft: Math.max(0, state.endsAt - now) });
export const resumeInterval = (state, now) => ({ ...state, endsAt: now + state.pausedLeft, pausedLeft: null });

export function secondsLeft(state, now) {
  if (state.phase === 'finished') return 0;
  return Math.ceil(Math.max(0, state.pausedLeft ?? state.endsAt - now) / 1000);
}

export const phaseLength = (state) => length(state.phase, state.config);
