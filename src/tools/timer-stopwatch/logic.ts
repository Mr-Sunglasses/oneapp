export type TimerMode = 'countdown' | 'stopwatch' | 'pomodoro';

function pad2(value: number): string {
  return String(Math.floor(value)).padStart(2, '0');
}

/** Stopwatch display: MM:SS.cc, or HH:MM:SS.cc after an hour. */
export function formatStopwatch(ms: number): string {
  if (!Number.isFinite(ms)) return '00:00.00';
  const totalCentiseconds = Math.floor(Math.max(0, ms) / 10);
  const centiseconds = totalCentiseconds % 100;
  const totalSeconds = Math.floor(totalCentiseconds / 100);
  const seconds = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const minutes = totalMinutes % 60;
  const hours = Math.floor(totalMinutes / 60);
  const base = `${pad2(minutes)}:${pad2(seconds)}.${pad2(centiseconds)}`;
  return hours > 0 ? `${pad2(hours)}:${base}` : base;
}

/** Countdown display: rounds remaining milliseconds up to whole seconds. */
export function formatCountdown(ms: number): string {
  if (!Number.isFinite(ms)) return '00:00';
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const seconds = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const minutes = totalMinutes % 60;
  const hours = Math.floor(totalMinutes / 60);
  if (hours > 0) return `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
  return `${pad2(minutes)}:${pad2(seconds)}`;
}

/* -------------------------------------------------------------------------- */
/* Stopwatch                                                                  */
/* -------------------------------------------------------------------------- */

export type StopwatchState = {
  running: boolean;
  startedAt: number | null;
  accumulatedMs: number;
  /** Cumulative elapsed snapshots in milliseconds, taken when Lap is pressed. */
  laps: number[];
};

export function createStopwatch(): StopwatchState {
  return { running: false, startedAt: null, accumulatedMs: 0, laps: [] };
}

export function stopwatchElapsed(state: StopwatchState, now: number): number {
  if (!state.running || state.startedAt === null) return Math.max(0, state.accumulatedMs);
  return Math.max(0, state.accumulatedMs + (now - state.startedAt));
}

export function startStopwatch(state: StopwatchState, now: number): StopwatchState {
  if (state.running) return state;
  return { ...state, running: true, startedAt: now };
}

export function pauseStopwatch(state: StopwatchState, now: number): StopwatchState {
  if (!state.running || state.startedAt === null) return state;
  const elapsed = Math.max(0, state.accumulatedMs + (now - state.startedAt));
  return { ...state, running: false, startedAt: null, accumulatedMs: elapsed };
}

export function resetStopwatch(): StopwatchState {
  return createStopwatch();
}

export function recordStopwatchLap(state: StopwatchState, now: number): StopwatchState {
  if (!state.running) return state;
  const elapsed = stopwatchElapsed(state, now);
  const last = state.laps.length ? state.laps[state.laps.length - 1]! : 0;
  if (elapsed <= last) return state;
  return { ...state, laps: [...state.laps, elapsed] };
}

export type StopwatchLap = {
  index: number;
  splitMs: number;
  totalMs: number;
  best: boolean;
  worst: boolean;
};

export function stopwatchLaps(cumulativeLaps: number[]): StopwatchLap[] {
  const laps = cumulativeLaps.map((totalMs, index) => ({
    index: index + 1,
    totalMs,
    splitMs: totalMs - (index === 0 ? 0 : cumulativeLaps[index - 1]!),
  }));
  if (laps.length < 2) {
    return laps.map((lap) => ({ ...lap, best: false, worst: false }));
  }
  let bestIndex = 0;
  let worstIndex = 0;
  laps.forEach((lap, index) => {
    if (lap.splitMs < laps[bestIndex]!.splitMs) bestIndex = index;
    if (lap.splitMs > laps[worstIndex]!.splitMs) worstIndex = index;
  });
  return laps.map((lap, index) => ({
    ...lap,
    best: index === bestIndex,
    worst: index === worstIndex,
  }));
}

/* -------------------------------------------------------------------------- */
/* Countdown timer                                                            */
/* -------------------------------------------------------------------------- */

export type CountdownStatus = 'idle' | 'running' | 'paused' | 'finished';

export type CountdownState = {
  durationMs: number;
  remainingMs: number;
  endAt: number | null;
  status: CountdownStatus;
};

export function createCountdown(durationMs: number): CountdownState {
  const duration = Number.isFinite(durationMs) && durationMs > 0 ? durationMs : 0;
  return { durationMs: duration, remainingMs: duration, endAt: null, status: 'idle' };
}

export function countdownRemaining(state: CountdownState, now: number): number {
  if (state.status === 'running' && state.endAt !== null) return Math.max(0, state.endAt - now);
  return Math.max(0, state.remainingMs);
}

export function startCountdown(state: CountdownState, now: number): CountdownState {
  if (state.durationMs <= 0 || state.status === 'running') return state;
  const remaining = state.status === 'finished' || state.remainingMs <= 0 ? state.durationMs : state.remainingMs;
  return { ...state, status: 'running', endAt: now + remaining, remainingMs: remaining };
}

export function pauseCountdown(state: CountdownState, now: number): CountdownState {
  if (state.status !== 'running' || state.endAt === null) return state;
  const remaining = Math.max(0, state.endAt - now);
  if (remaining <= 0) return { ...state, status: 'finished', remainingMs: 0, endAt: null };
  return { ...state, status: 'paused', remainingMs: remaining, endAt: null };
}

export function tickCountdown(state: CountdownState, now: number): CountdownState {
  if (state.status !== 'running' || state.endAt === null) return state;
  const remaining = Math.max(0, state.endAt - now);
  if (remaining <= 0) return { ...state, status: 'finished', remainingMs: 0, endAt: null };
  if (remaining === state.remainingMs) return state;
  return { ...state, remainingMs: remaining };
}

export function resetCountdown(state: CountdownState): CountdownState {
  return createCountdown(state.durationMs);
}

/* -------------------------------------------------------------------------- */
/* Pomodoro                                                                   */
/* -------------------------------------------------------------------------- */

export type PomodoroPhase = 'focus' | 'shortBreak' | 'longBreak';
export type PomodoroStatus = 'idle' | 'running' | 'paused';

export const POMODORO_PHASE_LABELS: Record<PomodoroPhase, string> = {
  focus: 'Focus',
  shortBreak: 'Short break',
  longBreak: 'Long break',
};

export type PomodoroConfig = {
  focusMs: number;
  shortBreakMs: number;
  longBreakMs: number;
  /** A long break replaces the short break after this many focus sessions. */
  longBreakEvery: number;
};

export const DEFAULT_POMODORO_CONFIG: PomodoroConfig = {
  focusMs: 25 * 60_000,
  shortBreakMs: 5 * 60_000,
  longBreakMs: 15 * 60_000,
  longBreakEvery: 4,
};

export function normalizePomodoroConfig(config: PomodoroConfig): PomodoroConfig {
  const positive = (value: number, fallback: number) =>
    Number.isFinite(value) && value > 0 ? value : fallback;
  return {
    focusMs: positive(config.focusMs, DEFAULT_POMODORO_CONFIG.focusMs),
    shortBreakMs: positive(config.shortBreakMs, DEFAULT_POMODORO_CONFIG.shortBreakMs),
    longBreakMs: positive(config.longBreakMs, DEFAULT_POMODORO_CONFIG.longBreakMs),
    longBreakEvery:
      Number.isFinite(config.longBreakEvery) && config.longBreakEvery >= 1
        ? Math.floor(config.longBreakEvery)
        : DEFAULT_POMODORO_CONFIG.longBreakEvery,
  };
}

export type PomodoroState = {
  config: PomodoroConfig;
  phase: PomodoroPhase;
  remainingMs: number;
  endAt: number | null;
  status: PomodoroStatus;
  completedFocus: number;
};

export function pomodoroPhaseDuration(config: PomodoroConfig, phase: PomodoroPhase): number {
  if (phase === 'focus') return config.focusMs;
  if (phase === 'shortBreak') return config.shortBreakMs;
  return config.longBreakMs;
}

export function createPomodoro(config: PomodoroConfig = DEFAULT_POMODORO_CONFIG): PomodoroState {
  const normalized = normalizePomodoroConfig(config);
  return {
    config: normalized,
    phase: 'focus',
    remainingMs: normalized.focusMs,
    endAt: null,
    status: 'idle',
    completedFocus: 0,
  };
}

export function pomodoroRemaining(state: PomodoroState, now: number): number {
  if (state.status === 'running' && state.endAt !== null) return Math.max(0, state.endAt - now);
  return Math.max(0, state.remainingMs);
}

function nextPomodoroPhase(state: PomodoroState): PomodoroState {
  if (state.phase === 'focus') {
    const completedFocus = state.completedFocus + 1;
    const phase: PomodoroPhase =
      completedFocus % state.config.longBreakEvery === 0 ? 'longBreak' : 'shortBreak';
    return {
      ...state,
      phase,
      completedFocus,
      remainingMs: pomodoroPhaseDuration(state.config, phase),
      endAt: null,
      status: 'idle',
    };
  }
  return {
    ...state,
    phase: 'focus',
    remainingMs: state.config.focusMs,
    endAt: null,
    status: 'idle',
  };
}

export function startPomodoro(state: PomodoroState, now: number): PomodoroState {
  if (state.status === 'running') return state;
  const remaining =
    state.status === 'paused' && state.remainingMs > 0
      ? state.remainingMs
      : pomodoroPhaseDuration(state.config, state.phase);
  if (remaining <= 0) return state;
  return { ...state, status: 'running', endAt: now + remaining, remainingMs: remaining };
}

export function pausePomodoro(state: PomodoroState, now: number): PomodoroState {
  if (state.status !== 'running' || state.endAt === null) return state;
  const remaining = Math.max(0, state.endAt - now);
  if (remaining <= 0) return nextPomodoroPhase(state);
  return { ...state, status: 'paused', remainingMs: remaining, endAt: null };
}

export function tickPomodoro(state: PomodoroState, now: number): PomodoroState {
  if (state.status !== 'running' || state.endAt === null) return state;
  if (now < state.endAt) {
    const remaining = state.endAt - now;
    if (remaining === state.remainingMs) return state;
    return { ...state, remainingMs: remaining };
  }

  let current = state;
  let guard = 0;
  while (
    current.status === 'running' &&
    current.endAt !== null &&
    current.endAt <= now &&
    guard < 1000
  ) {
    const boundary = current.endAt;
    const next = nextPomodoroPhase(current);
    if (next.remainingMs <= 0) break;
    current = { ...next, status: 'running', endAt: boundary + next.remainingMs };
    guard += 1;
  }

  if (current.status === 'running' && current.endAt !== null) {
    return { ...current, remainingMs: Math.max(0, current.endAt - now) };
  }
  return current;
}

export function skipPomodoroPhase(state: PomodoroState): PomodoroState {
  if (state.phase === 'focus') {
    return {
      ...state,
      phase: 'shortBreak',
      remainingMs: state.config.shortBreakMs,
      endAt: null,
      status: 'idle',
    };
  }
  return {
    ...state,
    phase: 'focus',
    remainingMs: state.config.focusMs,
    endAt: null,
    status: 'idle',
  };
}

export function resetPomodoro(state: PomodoroState): PomodoroState {
  return createPomodoro(state.config);
}
