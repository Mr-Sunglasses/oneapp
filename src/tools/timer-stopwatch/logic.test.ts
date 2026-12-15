import { describe, expect, it } from 'vitest';
import {
  countdownRemaining,
  createCountdown,
  createPomodoro,
  createStopwatch,
  DEFAULT_POMODORO_CONFIG,
  formatCountdown,
  formatStopwatch,
  normalizePomodoroConfig,
  pauseCountdown,
  pausePomodoro,
  pauseStopwatch,
  POMODORO_PHASE_LABELS,
  pomodoroRemaining,
  recordStopwatchLap,
  resetCountdown,
  resetPomodoro,
  resetStopwatch,
  skipPomodoroPhase,
  startCountdown,
  startPomodoro,
  startStopwatch,
  stopwatchElapsed,
  stopwatchLaps,
  tickCountdown,
  tickPomodoro,
  type PomodoroConfig,
} from './logic';

describe('timer and stopwatch formatting', () => {
  it('formats stopwatch times with centiseconds', () => {
    expect(formatStopwatch(0)).toBe('00:00.00');
    expect(formatStopwatch(61_239)).toBe('01:01.23');
    expect(formatStopwatch(3_600_000)).toBe('01:00:00.00');
    expect(formatStopwatch(-5)).toBe('00:00.00');
    expect(formatStopwatch(Number.NaN)).toBe('00:00.00');
  });

  it('formats countdown times by rounding up to whole seconds', () => {
    expect(formatCountdown(0)).toBe('00:00');
    expect(formatCountdown(1)).toBe('00:01');
    expect(formatCountdown(999)).toBe('00:01');
    expect(formatCountdown(1000)).toBe('00:01');
    expect(formatCountdown(61_000)).toBe('01:01');
    expect(formatCountdown(90_000)).toBe('01:30');
    expect(formatCountdown(3_600_000)).toBe('01:00:00');
    expect(formatCountdown(3_661_000)).toBe('01:01:01');
    expect(formatCountdown(-100)).toBe('00:00');
  });
});

describe('stopwatch state machine', () => {
  it('starts, pauses, resumes and resets using timestamp deltas', () => {
    let state = createStopwatch();
    expect(stopwatchElapsed(state, 5000)).toBe(0);

    state = startStopwatch(state, 1000);
    expect(stopwatchElapsed(state, 3500)).toBe(2500);

    state = pauseStopwatch(state, 4000);
    expect(state.running).toBe(false);
    expect(state.accumulatedMs).toBe(3000);
    expect(stopwatchElapsed(state, 9000)).toBe(3000);

    state = startStopwatch(state, 9000);
    expect(stopwatchElapsed(state, 10_000)).toBe(4000);

    state = resetStopwatch();
    expect(state).toEqual({ running: false, startedAt: null, accumulatedMs: 0, laps: [] });
  });

  it('records laps only while running and splits them into durations', () => {
    let state = createStopwatch();
    state = recordStopwatchLap(state, 100);
    expect(state.laps).toEqual([]);

    state = startStopwatch(state, 0);
    state = recordStopwatchLap(state, 1000);
    state = recordStopwatchLap(state, 2500);
    state = recordStopwatchLap(state, 2500);
    expect(state.laps).toEqual([1000, 2500]);

    state = pauseStopwatch(state, 3000);
    state = recordStopwatchLap(state, 4000);
    expect(state.laps).toEqual([1000, 2500]);

    const laps = stopwatchLaps([1000, 2500, 6000]);
    expect(laps.map((lap) => lap.splitMs)).toEqual([1000, 1500, 3500]);
    expect(laps.map((lap) => lap.totalMs)).toEqual([1000, 2500, 6000]);
    expect(laps.map((lap) => lap.best)).toEqual([true, false, false]);
    expect(laps.map((lap) => lap.worst)).toEqual([false, false, true]);
    expect(stopwatchLaps([1000]).every((lap) => !lap.best && !lap.worst)).toBe(true);
  });
});

describe('countdown state machine', () => {
  it('runs a full start, pause, resume, finish and restart cycle', () => {
    let state = createCountdown(60_000);
    expect(state).toMatchObject({ status: 'idle', remainingMs: 60_000, endAt: null });

    state = startCountdown(state, 1000);
    expect(state).toMatchObject({ status: 'running', endAt: 61_000, remainingMs: 60_000 });

    state = tickCountdown(state, 11_000);
    expect(state.status).toBe('running');
    expect(state.remainingMs).toBe(50_000);
    expect(countdownRemaining(state, 11_000)).toBe(50_000);

    state = pauseCountdown(state, 11_000);
    expect(state).toMatchObject({ status: 'paused', remainingMs: 50_000, endAt: null });

    state = tickCountdown(state, 30_000);
    expect(state.remainingMs).toBe(50_000);

    state = startCountdown(state, 20_000);
    expect(state).toMatchObject({ status: 'running', endAt: 70_000 });

    expect(countdownRemaining(state, 25_000)).toBe(45_000);

    state = tickCountdown(state, 70_000);
    expect(state).toMatchObject({ status: 'finished', remainingMs: 0, endAt: null });

    state = startCountdown(state, 80_000);
    expect(state).toMatchObject({ status: 'running', endAt: 140_000, remainingMs: 60_000 });

    state = resetCountdown(state);
    expect(state).toMatchObject({ status: 'idle', remainingMs: 60_000, endAt: null });
  });

  it('rejects zero duration and ignores ticks while idle', () => {
    const empty = createCountdown(0);
    expect(startCountdown(empty, 1000)).toBe(empty);
    expect(tickCountdown(empty, 5000)).toBe(empty);
    const running = startCountdown(createCountdown(1000), 0);
    expect(pauseCountdown(running, 1000)).toMatchObject({ status: 'finished', remainingMs: 0 });
  });
});

describe('pomodoro state machine', () => {
  const config: PomodoroConfig = {
    focusMs: 1000,
    shortBreakMs: 500,
    longBreakMs: 2000,
    longBreakEvery: 4,
  };

  it('cycles focus, short breaks and a long break after four focus sessions', () => {
    let state = createPomodoro(config);
    expect(state).toMatchObject({ phase: 'focus', status: 'idle', completedFocus: 0, remainingMs: 1000 });

    state = startPomodoro(state, 0);
    expect(state).toMatchObject({ status: 'running', endAt: 1000 });

    state = tickPomodoro(state, 1000);
    expect(state).toMatchObject({ phase: 'shortBreak', status: 'running', completedFocus: 1, endAt: 1500, remainingMs: 500 });

    state = tickPomodoro(state, 1500);
    expect(state).toMatchObject({ phase: 'focus', status: 'running', completedFocus: 1, endAt: 2500 });

    state = tickPomodoro(state, 2500);
    state = tickPomodoro(state, 3000);
    state = tickPomodoro(state, 4000);
    state = tickPomodoro(state, 4500);
    state = tickPomodoro(state, 5500);
    expect(state).toMatchObject({ phase: 'longBreak', status: 'running', completedFocus: 4, endAt: 7500, remainingMs: 2000 });

    state = tickPomodoro(state, 7500);
    expect(state).toMatchObject({ phase: 'focus', status: 'running', completedFocus: 4, endAt: 8500 });
  });

  it('catches up across several phases after a long pause in ticking', () => {
    let state = createPomodoro(config);
    state = startPomodoro(state, 0);
    state = tickPomodoro(state, 7500);
    expect(state).toMatchObject({
      phase: 'focus',
      status: 'running',
      completedFocus: 4,
      endAt: 8500,
      remainingMs: 1000,
    });
  });

  it('pauses, resumes, skips and resets', () => {
    let state = startPomodoro(createPomodoro(config), 100);
    state = tickPomodoro(state, 600);
    expect(state.remainingMs).toBe(500);

    state = pausePomodoro(state, 600);
    expect(state).toMatchObject({ status: 'paused', remainingMs: 500, endAt: null });

    state = startPomodoro(state, 2000);
    expect(state).toMatchObject({ status: 'running', endAt: 2500 });

    const skippedFocus = skipPomodoroPhase(createPomodoro(config));
    expect(skippedFocus).toMatchObject({ phase: 'shortBreak', status: 'idle', completedFocus: 0, remainingMs: 500 });
    const skippedBreak = skipPomodoroPhase({ ...skippedFocus, completedFocus: 2 });
    expect(skippedBreak).toMatchObject({ phase: 'focus', status: 'idle', completedFocus: 2, remainingMs: 1000 });

    const reset = resetPomodoro({ ...state, completedFocus: 3, phase: 'longBreak' });
    expect(reset).toMatchObject({ phase: 'focus', status: 'idle', completedFocus: 0, remainingMs: 1000 });
    expect(pomodoroRemaining(startPomodoro(reset, 100), 300)).toBe(800);
  });

  it('normalizes invalid config values and exposes phase labels', () => {
    expect(normalizePomodoroConfig({ focusMs: 0, shortBreakMs: -5, longBreakMs: Number.NaN, longBreakEvery: 0 })).toEqual(
      DEFAULT_POMODORO_CONFIG,
    );
    expect(Object.keys(POMODORO_PHASE_LABELS)).toHaveLength(3);
  });
});
