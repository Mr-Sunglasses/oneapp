'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bell, Flag, Pause, Play, RotateCcw, SkipForward, X } from 'lucide-react';
import meta from './meta';
import {
  countdownRemaining,
  createCountdown,
  createPomodoro,
  createStopwatch,
  formatCountdown,
  formatStopwatch,
  pauseCountdown,
  pausePomodoro,
  pauseStopwatch,
  POMODORO_PHASE_LABELS,
  pomodoroPhaseDuration,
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
  type TimerMode,
} from './logic';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Segmented } from '@/components/ui/segmented';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Field } from '@/components/ui/label';

const COUNTDOWN_PRESETS = [1, 3, 5, 10, 15, 25] as const;
const MAX_COUNTDOWN_MS = 24 * 60 * 60 * 1000;
const TICK_INTERVAL_MS = 50;

function parseWholeNumber(text: string): number {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return Number.NaN;
  return Number(trimmed);
}

export default function TimerStopwatchTool() {
  const [mode, setMode] = useState<TimerMode>('countdown');
  const [now, setNow] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);

  const [countdown, setCountdown] = useState(() => createCountdown(5 * 60_000));
  const [stopwatch, setStopwatch] = useState(createStopwatch);
  const [pomodoro, setPomodoro] = useState(() => createPomodoro());

  const [customMinutes, setCustomMinutes] = useState('5');
  const [customSeconds, setCustomSeconds] = useState('0');
  const [customError, setCustomError] = useState('');

  const [focusMinutes, setFocusMinutes] = useState('25');
  const [shortBreakMinutes, setShortBreakMinutes] = useState('5');
  const [longBreakMinutes, setLongBreakMinutes] = useState('15');
  const [pomodoroError, setPomodoroError] = useState('');

  const audioRef = useRef<AudioContext | null>(null);
  const baseTitleRef = useRef('');

  const ensureAudio = useCallback(() => {
    if (typeof window === 'undefined') return;
    try {
      if (!audioRef.current) {
        const AudioCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtor) audioRef.current = new AudioCtor();
      }
      if (audioRef.current?.state === 'suspended') {
        void audioRef.current.resume().catch(() => {});
      }
    } catch {
      // Audio is optional; the visual alert still works.
    }
  }, []);

  const playBeep = useCallback(() => {
    try {
      const context = audioRef.current;
      if (!context) return;
      if (context.state === 'suspended') void context.resume().catch(() => {});
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = 660;
      const start = context.currentTime;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.5);
      oscillator.onended = () => {
        oscillator.disconnect();
        gain.disconnect();
      };
    } catch {
      // Ignore audio failures; the visual alert remains.
    }
  }, []);

  useEffect(() => {
    return () => {
      const context = audioRef.current;
      audioRef.current = null;
      if (context) void context.close().catch(() => {});
    };
  }, []);

  const anyRunning =
    countdown.status === 'running' || stopwatch.running || pomodoro.status === 'running';

  useEffect(() => {
    if (!anyRunning) return;
    const step = () => {
      const t = Date.now();
      setNow(t);
      setCountdown((previous) =>
        previous.status === 'running' && previous.endAt !== null && t >= previous.endAt
          ? tickCountdown(previous, t)
          : previous,
      );
      setPomodoro((previous) =>
        previous.status === 'running' && previous.endAt !== null && t >= previous.endAt
          ? tickPomodoro(previous, t)
          : previous,
      );
    };
    const timer = window.setInterval(step, TICK_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [anyRunning]);

  const previousCountdownStatus = useRef(countdown.status);
  useEffect(() => {
    const previous = previousCountdownStatus.current;
    previousCountdownStatus.current = countdown.status;
    if (previous === 'running' && countdown.status === 'finished') {
      setNotice('Countdown finished.');
      playBeep();
    }
  }, [countdown.status, playBeep]);

  const previousPomodoro = useRef({
    phase: pomodoro.phase,
    status: pomodoro.status,
    completedFocus: pomodoro.completedFocus,
  });
  useEffect(() => {
    const previous = previousPomodoro.current;
    previousPomodoro.current = {
      phase: pomodoro.phase,
      status: pomodoro.status,
      completedFocus: pomodoro.completedFocus,
    };
    const phaseChanged =
      previous.phase !== pomodoro.phase || previous.completedFocus !== pomodoro.completedFocus;
    if (previous.status === 'running' && pomodoro.status === 'running' && phaseChanged) {
      setNotice(
        previous.phase === 'focus'
          ? 'Focus session complete — take a break.'
          : 'Break finished — back to focus.',
      );
      playBeep();
    }
  }, [pomodoro.phase, pomodoro.status, pomodoro.completedFocus, playBeep]);

  useEffect(() => {
    baseTitleRef.current = document.title;
    return () => {
      document.title = baseTitleRef.current;
    };
  }, []);

  const runningTitle = useMemo(() => {
    if (mode === 'countdown' && countdown.status === 'running') {
      return formatCountdown(countdownRemaining(countdown, now));
    }
    if (mode === 'stopwatch' && stopwatch.running) {
      return formatCountdown(stopwatchElapsed(stopwatch, now));
    }
    if (mode === 'pomodoro' && pomodoro.status === 'running') {
      return `${formatCountdown(pomodoroRemaining(pomodoro, now))} ${POMODORO_PHASE_LABELS[pomodoro.phase]}`;
    }
    return '';
  }, [mode, countdown, stopwatch, pomodoro, now]);

  useEffect(() => {
    document.title = runningTitle ? `${runningTitle} · ${meta.name}` : meta.name;
  }, [runningTitle]);

  const countdownRunning = countdown.status === 'running';
  const countdownRemainingMs = countdownRemaining(countdown, now);
  const countdownProgress =
    countdown.durationMs > 0
      ? Math.min(100, Math.max(0, (countdownRemainingMs / countdown.durationMs) * 100))
      : 0;

  const toggleCountdown = () => {
    const t = Date.now();
    setNow(t);
    setNotice(null);
    if (countdownRunning) {
      setCountdown((previous) => pauseCountdown(previous, t));
    } else {
      ensureAudio();
      setCountdown((previous) => startCountdown(previous, t));
    }
  };

  const handleResetCountdown = () => {
    setNotice(null);
    setCountdown((previous) => resetCountdown(previous));
  };

  const applyPreset = (minutes: number) => {
    if (countdownRunning) return;
    setNotice(null);
    setCustomMinutes(String(minutes));
    setCustomSeconds('0');
    setCustomError('');
    setCountdown(createCountdown(minutes * 60_000));
  };

  const applyCustomCountdown = () => {
    if (countdownRunning) return;
    const minutes = parseWholeNumber(customMinutes);
    const seconds = parseWholeNumber(customSeconds);
    if (!Number.isFinite(minutes) || !Number.isFinite(seconds)) {
      setCustomError('Enter minutes and seconds as whole numbers.');
      return;
    }
    if (seconds > 59) {
      setCustomError('Seconds must be between 0 and 59.');
      return;
    }
    const totalMs = (minutes * 60 + seconds) * 1000;
    if (totalMs <= 0) {
      setCustomError('Enter a duration greater than zero.');
      return;
    }
    if (totalMs > MAX_COUNTDOWN_MS) {
      setCustomError('Keep the countdown at 24 hours or less.');
      return;
    }
    setCustomError('');
    setNotice(null);
    setCountdown(createCountdown(totalMs));
  };

  const elapsed = stopwatchElapsed(stopwatch, now);
  const laps = useMemo(() => stopwatchLaps(stopwatch.laps), [stopwatch.laps]);

  const toggleStopwatch = () => {
    const t = Date.now();
    setNow(t);
    if (stopwatch.running) {
      setStopwatch((previous) => pauseStopwatch(previous, t));
    } else {
      ensureAudio();
      setStopwatch((previous) => startStopwatch(previous, t));
    }
  };

  const handleLap = () => {
    const t = Date.now();
    setNow(t);
    setStopwatch((previous) => recordStopwatchLap(previous, t));
  };

  const handleResetStopwatch = () => {
    setNow(Date.now());
    setStopwatch(resetStopwatch());
  };

  const pomodoroRunning = pomodoro.status === 'running';
  const pomodoroRemainingMs = pomodoroRemaining(pomodoro, now);
  const pomodoroPhaseMs = pomodoroPhaseDuration(pomodoro.config, pomodoro.phase);
  const pomodoroProgress =
    pomodoroPhaseMs > 0
      ? Math.min(100, Math.max(0, (pomodoroRemainingMs / pomodoroPhaseMs) * 100))
      : 0;

  const togglePomodoro = () => {
    const t = Date.now();
    setNow(t);
    setNotice(null);
    if (pomodoroRunning) {
      setPomodoro((previous) => pausePomodoro(previous, t));
    } else {
      ensureAudio();
      setPomodoro((previous) => startPomodoro(previous, t));
    }
  };

  const handleSkipPomodoro = () => {
    setNow(Date.now());
    setNotice(null);
    setPomodoro((previous) => skipPomodoroPhase(previous));
  };

  const handleResetPomodoro = () => {
    setNow(Date.now());
    setNotice(null);
    setPomodoro((previous) => resetPomodoro(previous));
  };

  const applyPomodoroSettings = () => {
    if (pomodoroRunning) return;
    const focus = parseWholeNumber(focusMinutes);
    const shortBreak = parseWholeNumber(shortBreakMinutes);
    const longBreak = parseWholeNumber(longBreakMinutes);
    if (!Number.isFinite(focus) || !Number.isFinite(shortBreak) || !Number.isFinite(longBreak)) {
      setPomodoroError('Enter whole minutes for every phase.');
      return;
    }
    if (focus < 1 || shortBreak < 1 || longBreak < 1) {
      setPomodoroError('Every phase must be at least one minute.');
      return;
    }
    if (focus > 240 || shortBreak > 240 || longBreak > 240) {
      setPomodoroError('Keep each phase at 240 minutes or less.');
      return;
    }
    setPomodoroError('');
    setNotice(null);
    setNow(Date.now());
    setPomodoro(
      createPomodoro({
        focusMs: focus * 60_000,
        shortBreakMs: shortBreak * 60_000,
        longBreakMs: longBreak * 60_000,
        longBreakEvery: 4,
      }),
    );
  };

  let summary = '';
  if (mode === 'countdown') {
    summary = `Countdown: ${formatCountdown(countdownRemainingMs)}${
      countdown.status === 'finished' ? ' (finished)' : countdownRunning ? ' (running)' : ''
    }`;
  } else if (mode === 'stopwatch') {
    summary = [
      `Stopwatch: ${formatStopwatch(elapsed)}${stopwatch.running ? ' (running)' : ''}`,
      ...laps.map(
        (lap) =>
          `Lap ${lap.index}: ${formatStopwatch(lap.splitMs)} (total ${formatStopwatch(lap.totalMs)})`,
      ),
    ].join('\n');
  } else {
    summary = `Pomodoro (${POMODORO_PHASE_LABELS[pomodoro.phase]}): ${formatCountdown(pomodoroRemainingMs)} · Focus sessions completed: ${pomodoro.completedFocus}`;
  }

  const countdownStatusLabel =
    countdown.status === 'running'
      ? 'Running'
      : countdown.status === 'paused'
        ? 'Paused'
        : countdown.status === 'finished'
          ? 'Finished'
          : 'Ready';

  const stopwatchStatusLabel = stopwatch.running ? 'Running' : elapsed > 0 ? 'Paused' : 'Ready';

  const pomodoroStatusLabel =
    pomodoro.status === 'running' ? 'Running' : pomodoro.status === 'paused' ? 'Paused' : 'Ready';

  const outputTitle = mode === 'countdown' ? 'Countdown' : mode === 'stopwatch' ? 'Stopwatch' : 'Pomodoro';

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={summary} label="Copy time" />
          <ShareButton title="Timer and stopwatch" text={summary || undefined} label="Share" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <Segmented
            ariaLabel="Timer mode"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'countdown', label: 'Countdown' },
              { value: 'stopwatch', label: 'Stopwatch' },
              { value: 'pomodoro', label: 'Pomodoro' },
            ]}
          />
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">
            {mode === 'countdown' ? 'Timer settings' : mode === 'stopwatch' ? 'About this stopwatch' : 'Pomodoro settings'}
          </h2>

          {mode === 'countdown' ? (
            <div className="space-y-3">
              <div>
                <p className="mb-2 text-xs font-semibold text-muted-foreground">Quick presets</p>
                <div className="grid grid-cols-3 gap-2">
                  {COUNTDOWN_PRESETS.map((minutes) => {
                    const selected = countdown.durationMs === minutes * 60_000;
                    return (
                      <Button
                        key={minutes}
                        variant={selected ? 'default' : 'outline'}
                        onClick={() => applyPreset(minutes)}
                        disabled={countdownRunning}
                        aria-pressed={selected}
                        className="w-full font-mono"
                      >
                        {minutes} min
                      </Button>
                    );
                  })}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Minutes" htmlFor="timer-minutes">
                  <Input
                    id="timer-minutes"
                    value={customMinutes}
                    onChange={(event) => setCustomMinutes(event.target.value)}
                    inputMode="numeric"
                    enterKeyHint="next"
                    autoComplete="off"
                    className="font-mono"
                  />
                </Field>
                <Field label="Seconds" htmlFor="timer-seconds">
                  <Input
                    id="timer-seconds"
                    value={customSeconds}
                    onChange={(event) => setCustomSeconds(event.target.value)}
                    inputMode="numeric"
                    enterKeyHint="done"
                    autoComplete="off"
                    className="font-mono"
                  />
                </Field>
              </div>
              <Button
                variant="secondary"
                className="w-full"
                onClick={applyCustomCountdown}
                disabled={countdownRunning}
              >
                Set time
              </Button>
              {customError ? (
                <p role="alert" className="text-sm text-destructive">
                  {customError}
                </p>
              ) : null}
              <p className="text-xs leading-relaxed text-muted-foreground">
                Countdowns use an end timestamp rather than counting interval ticks, so they stay accurate in
                background tabs. Pause before changing the time.
              </p>
            </div>
          ) : null}

          {mode === 'stopwatch' ? (
            <p className="text-xs leading-relaxed text-muted-foreground">
              Measures elapsed time from timestamps with centisecond display. Press Lap while running to record
              splits; the fastest and slowest splits are marked once you have at least two laps.
            </p>
          ) : null}

          {mode === 'pomodoro' ? (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <Field label="Focus" htmlFor="pomodoro-focus">
                  <Input
                    id="pomodoro-focus"
                    value={focusMinutes}
                    onChange={(event) => setFocusMinutes(event.target.value)}
                    inputMode="numeric"
                    enterKeyHint="next"
                    autoComplete="off"
                    className="font-mono"
                  />
                </Field>
                <Field label="Short break" htmlFor="pomodoro-short">
                  <Input
                    id="pomodoro-short"
                    value={shortBreakMinutes}
                    onChange={(event) => setShortBreakMinutes(event.target.value)}
                    inputMode="numeric"
                    enterKeyHint="next"
                    autoComplete="off"
                    className="font-mono"
                  />
                </Field>
                <Field label="Long break" htmlFor="pomodoro-long">
                  <Input
                    id="pomodoro-long"
                    value={longBreakMinutes}
                    onChange={(event) => setLongBreakMinutes(event.target.value)}
                    inputMode="numeric"
                    enterKeyHint="done"
                    autoComplete="off"
                    className="font-mono"
                  />
                </Field>
              </div>
              <Button
                variant="secondary"
                className="w-full"
                onClick={applyPomodoroSettings}
                disabled={pomodoroRunning}
              >
                Apply settings
              </Button>
              {pomodoroError ? (
                <p role="alert" className="text-sm text-destructive">
                  {pomodoroError}
                </p>
              ) : null}
              <p className="text-xs leading-relaxed text-muted-foreground">
                Phase lengths are in minutes. A long break follows every 4 completed focus sessions. Pause before
                applying new settings.
              </p>
            </div>
          ) : null}
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel title={outputTitle}>
          {notice ? (
            <div
              role="status"
              className="mb-3 flex items-start justify-between gap-2 rounded-xl border border-primary/30 bg-primary/10 p-2 pl-3 text-sm font-medium text-foreground"
            >
              <span className="flex min-w-0 items-start gap-2 py-1.5">
                <Bell className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                <span className="min-w-0 break-words">{notice}</span>
              </span>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Dismiss alert"
                onClick={() => setNotice(null)}
              >
                <X className="size-4" aria-hidden="true" />
              </Button>
            </div>
          ) : null}

          {mode === 'countdown' ? (
            <div className="space-y-3">
              <div className="rounded-xl bg-primary/8 p-4 text-center">
                <p className="text-xs font-bold tracking-wider text-primary uppercase">Countdown</p>
                <p className="mt-2 font-mono text-4xl font-extrabold tracking-tight break-all tabular-nums sm:text-5xl">
                  {formatCountdown(countdownRemainingMs)}
                </p>
                <div className="mx-auto mt-3 h-2 max-w-sm overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${countdownProgress}%` }} />
                </div>
                <p className="mt-2 text-xs text-muted-foreground">{countdownStatusLabel}</p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button size="wide" className="col-span-2" onClick={toggleCountdown} disabled={countdown.durationMs <= 0}>
                  {countdownRunning ? (
                    <Pause className="size-4" aria-hidden="true" />
                  ) : (
                    <Play className="size-4" aria-hidden="true" />
                  )}
                  {countdownRunning
                    ? 'Pause'
                    : countdown.status === 'paused'
                      ? 'Resume'
                      : countdown.status === 'finished'
                        ? 'Restart'
                        : 'Start'}
                </Button>
                <Button variant="outline" className="col-span-2" onClick={handleResetCountdown}>
                  <RotateCcw className="size-4" aria-hidden="true" />
                  Reset
                </Button>
              </div>
            </div>
          ) : null}

          {mode === 'stopwatch' ? (
            <div className="space-y-3">
              <div className="rounded-xl bg-primary/8 p-4 text-center">
                <p className="text-xs font-bold tracking-wider text-primary uppercase">Stopwatch</p>
                <p className="mt-2 font-mono text-4xl font-extrabold tracking-tight break-all tabular-nums sm:text-5xl">
                  {formatStopwatch(elapsed)}
                </p>
                <p className="mt-2 text-xs text-muted-foreground">{stopwatchStatusLabel}</p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button size="wide" className="col-span-2" onClick={toggleStopwatch}>
                  {stopwatch.running ? (
                    <Pause className="size-4" aria-hidden="true" />
                  ) : (
                    <Play className="size-4" aria-hidden="true" />
                  )}
                  {stopwatch.running ? 'Pause' : elapsed > 0 ? 'Resume' : 'Start'}
                </Button>
                <Button variant="outline" onClick={handleLap} disabled={!stopwatch.running}>
                  <Flag className="size-4" aria-hidden="true" />
                  Lap
                </Button>
                <Button variant="outline" onClick={handleResetStopwatch}>
                  <RotateCcw className="size-4" aria-hidden="true" />
                  Reset
                </Button>
              </div>

              <div>
                <h3 className="mb-2 text-xs font-bold tracking-wide text-muted-foreground uppercase">Laps</h3>
                {laps.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border px-3 py-4 text-center text-sm text-muted-foreground">
                    Press Lap while running to record splits.
                  </p>
                ) : (
                  <ol className="max-h-64 space-y-1 overflow-y-auto pr-1">
                    {laps.map((lap) => (
                      <li
                        key={lap.index}
                        className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background/60 px-3 py-2"
                      >
                        <span className="flex min-w-0 items-center gap-1.5 text-sm font-semibold">
                          Lap {lap.index}
                          {lap.best ? <Badge tone="success">Best</Badge> : null}
                          {lap.worst ? <Badge tone="warning">Slowest</Badge> : null}
                        </span>
                        <span className="font-mono text-sm font-semibold tabular-nums">
                          {formatStopwatch(lap.splitMs)}
                          <span className="ml-2 text-xs font-normal text-muted-foreground">
                            {formatStopwatch(lap.totalMs)}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </div>
          ) : null}

          {mode === 'pomodoro' ? (
            <div className="space-y-3">
              <div className="rounded-xl bg-primary/8 p-4 text-center">
                <p className="text-xs font-bold tracking-wider text-primary uppercase">
                  {POMODORO_PHASE_LABELS[pomodoro.phase]}
                </p>
                <p className="mt-2 font-mono text-4xl font-extrabold tracking-tight break-all tabular-nums sm:text-5xl">
                  {formatCountdown(pomodoroRemainingMs)}
                </p>
                <div className="mx-auto mt-3 h-2 max-w-sm overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${pomodoroProgress}%` }} />
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  {pomodoroStatusLabel} · Focus sessions completed: {pomodoro.completedFocus}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button size="wide" className="col-span-2" onClick={togglePomodoro}>
                  {pomodoroRunning ? (
                    <Pause className="size-4" aria-hidden="true" />
                  ) : (
                    <Play className="size-4" aria-hidden="true" />
                  )}
                  {pomodoroRunning ? 'Pause' : pomodoro.status === 'paused' ? 'Resume' : 'Start'}
                </Button>
                <Button variant="outline" onClick={handleSkipPomodoro}>
                  <SkipForward className="size-4" aria-hidden="true" />
                  Skip
                </Button>
                <Button variant="outline" onClick={handleResetPomodoro}>
                  <RotateCcw className="size-4" aria-hidden="true" />
                  Reset
                </Button>
              </div>
            </div>
          ) : null}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
