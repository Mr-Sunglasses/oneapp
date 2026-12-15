'use client';

import { Circle, LoaderCircle, MonitorUp, Pause, Play, Square, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import meta from './meta';
import {
  chooseScreenMimeType,
  createRecordingClock,
  describeScreenError,
  errorName,
  formatElapsed,
  formatRecordingSize,
  MAX_SCREEN_RECORDING_MS,
  pauseRecordingClock,
  recordingElapsed,
  resumeRecordingClock,
  screenRecordingFilename,
  screenSupportStatus,
  shouldRetryScreenVideoOnly,
  startRecordingClock,
  stopRecordingClock,
  type RecordingClock,
} from './logic';
import { useCapabilities, useMediaQuery } from '@/lib/client/hooks';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

type Phase = 'idle' | 'requesting' | 'recording' | 'paused' | 'stopping';
type StopReason = 'user' | 'track' | 'limit';

type ScreenResult = {
  blob: Blob;
  file: File;
  url: string;
  mime: string;
  filename: string;
  durationMs: number;
  size: number;
};

type TrackEndedListener = {
  track: MediaStreamTrack;
  handler: () => void;
};

export default function ScreenRecorderTool() {
  const capabilities = useCapabilities();
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const liveVideoRef = useRef<HTMLVideoElement>(null);
  const mountedRef = useRef(true);
  const sessionRef = useRef(0);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const clockRef = useRef<RecordingClock>(createRecordingClock());
  const tickerRef = useRef<number | null>(null);
  const urlRef = useRef<string | null>(null);
  const trackEndedRef = useRef<TrackEndedListener | null>(null);
  const stopReasonRef = useRef<StopReason>('user');

  const [phase, setPhase] = useState<Phase>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState<ScreenResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const hasDisplayMedia =
    capabilities.mounted && typeof navigator.mediaDevices?.getDisplayMedia === 'function';
  const hasMediaRecorder =
    capabilities.mounted && typeof window !== 'undefined' && typeof window.MediaRecorder !== 'undefined';
  const support = screenSupportStatus({
    mounted: capabilities.mounted,
    secureContext: capabilities.secureContext,
    isDesktop,
    hasDisplayMedia,
    hasMediaRecorder,
  });

  const clearTicker = useCallback(() => {
    if (tickerRef.current !== null) {
      window.clearInterval(tickerRef.current);
      tickerRef.current = null;
    }
  }, []);

  const stopStreamTracks = useCallback(() => {
    const stream = streamRef.current;
    streamRef.current = null;
    if (stream) stream.getTracks().forEach((track) => track.stop());
  }, []);

  const clearLiveVideo = useCallback(() => {
    const video = liveVideoRef.current;
    if (video && video.srcObject) video.srcObject = null;
  }, []);

  const detachTrackEnded = useCallback(() => {
    const current = trackEndedRef.current;
    trackEndedRef.current = null;
    if (current) current.track.removeEventListener('ended', current.handler);
  }, []);

  const revokeResultUrl = useCallback(() => {
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    }
  }, []);

  const clearResult = useCallback(() => {
    revokeResultUrl();
    setResult(null);
    setInfo(null);
  }, [revokeResultUrl]);

  const stopRecording = useCallback(() => {
    clearTicker();
    detachTrackEnded();
    if (clockRef.current.running) {
      clockRef.current = stopRecordingClock(clockRef.current, Date.now());
      setElapsed(recordingElapsed(clockRef.current, Date.now()));
    }
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === 'inactive') {
      recorderRef.current = null;
      stopStreamTracks();
      clearLiveVideo();
      setPhase('idle');
      return;
    }
    setPhase('stopping');
    try {
      recorder.stop();
    } catch {
      recorderRef.current = null;
      chunksRef.current = [];
      stopStreamTracks();
      clearLiveVideo();
      setError('Could not finish the screen recording. Try again.');
      setPhase('idle');
      return;
    }
    stopStreamTracks();
    clearLiveVideo();
  }, [clearLiveVideo, clearTicker, detachTrackEnded, stopStreamTracks]);

  const startTicker = useCallback(() => {
    clearTicker();
    tickerRef.current = window.setInterval(() => {
      const now = Date.now();
      const value = recordingElapsed(clockRef.current, now);
      setElapsed(value);
      if (value >= MAX_SCREEN_RECORDING_MS) {
        stopReasonRef.current = 'limit';
        stopRecording();
      }
    }, 200);
  }, [clearTicker, stopRecording]);

  useEffect(() => {
    mountedRef.current = true;
    const liveVideoElement = liveVideoRef.current;
    return () => {
      mountedRef.current = false;
      sessionRef.current += 1;
      if (tickerRef.current !== null) {
        window.clearInterval(tickerRef.current);
        tickerRef.current = null;
      }
      const ended = trackEndedRef.current;
      trackEndedRef.current = null;
      if (ended) ended.track.removeEventListener('ended', ended.handler);
      const recorder = recorderRef.current;
      recorderRef.current = null;
      if (recorder) {
        recorder.ondataavailable = null;
        recorder.onstop = null;
        recorder.onerror = null;
        if (recorder.state !== 'inactive') {
          try {
            recorder.stop();
          } catch {
            // Already torn down.
          }
        }
      }
      chunksRef.current = [];
      const stream = streamRef.current;
      streamRef.current = null;
      if (stream) stream.getTracks().forEach((track) => track.stop());
      if (liveVideoElement && liveVideoElement.srcObject) liveVideoElement.srcObject = null;
      if (urlRef.current) {
        URL.revokeObjectURL(urlRef.current);
        urlRef.current = null;
      }
    };
  }, []);

  const startRecording = async () => {
    setError(null);
    setInfo(null);
    if (!capabilities.mounted) return;
    if (!capabilities.secureContext) {
      setError('Screen recording needs HTTPS (or localhost). Open this page through a secure address and try again.');
      return;
    }
    if (!window.matchMedia('(min-width: 1024px)').matches) {
      setError('Screen recording is available on desktop browsers only.');
      return;
    }
    if (
      typeof navigator.mediaDevices?.getDisplayMedia !== 'function' ||
      typeof window.MediaRecorder === 'undefined'
    ) {
      setError('This browser does not support screen recording (getDisplayMedia and MediaRecorder are required).');
      return;
    }

    const session = sessionRef.current + 1;
    sessionRef.current = session;
    const isCurrent = () => mountedRef.current && session === sessionRef.current;
    setPhase('requesting');
    let stream: MediaStream | null = null;

    try {
      try {
        stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      } catch (caught) {
        if (!isCurrent()) return;
        if (!shouldRetryScreenVideoOnly(errorName(caught))) throw caught;
        stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      }
      if (!isCurrent()) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;

      const live = liveVideoRef.current;
      if (live) {
        live.srcObject = stream;
        void live.play().catch(() => {});
      }

      const preferredMime =
        typeof MediaRecorder.isTypeSupported === 'function'
          ? chooseScreenMimeType((type) => MediaRecorder.isTypeSupported(type))
          : null;
      let recorder: MediaRecorder;
      try {
        recorder = preferredMime ? new MediaRecorder(stream, { mimeType: preferredMime }) : new MediaRecorder(stream);
      } catch {
        recorder = new MediaRecorder(stream);
      }
      const chosenMime = recorder.mimeType || preferredMime || 'video/webm';

      const videoTrack = stream.getVideoTracks()[0];
      if (!videoTrack) throw new Error('Screen track missing');

      recorderRef.current = recorder;
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onerror = () => {
        if (!mountedRef.current || session !== sessionRef.current) return;
        sessionRef.current += 1;
        clearTicker();
        detachTrackEnded();
        recorderRef.current = null;
        chunksRef.current = [];
        stopStreamTracks();
        clearLiveVideo();
        setError('Screen recording failed unexpectedly. Check that screen capture is allowed and try again.');
        setPhase('idle');
      };
      recorder.onstop = () => {
        if (!mountedRef.current || session !== sessionRef.current) return;
        const chunks = chunksRef.current;
        chunksRef.current = [];
        recorderRef.current = null;
        stopStreamTracks();
        clearLiveVideo();
        const mime = recorder.mimeType || chosenMime;
        const durationMs = recordingElapsed(clockRef.current, Date.now());
        if (chunks.length === 0) {
          setElapsed(0);
          setError('No screen video was captured. Try recording again.');
          setPhase('idle');
          return;
        }
        const blob = new Blob(chunks, { type: mime });
        if (blob.size === 0) {
          setElapsed(0);
          setError('No screen video was captured. Try recording again.');
          setPhase('idle');
          return;
        }
        const filename = screenRecordingFilename(mime, new Date());
        const url = URL.createObjectURL(blob);
        if (urlRef.current) URL.revokeObjectURL(urlRef.current);
        urlRef.current = url;
        setResult({
          blob,
          file: new File([blob], filename, { type: mime }),
          url,
          mime,
          filename,
          durationMs,
          size: blob.size,
        });
        setElapsed(0);
        if (stopReasonRef.current === 'track') {
          setInfo('Screen sharing ended, so the recording was stopped and saved.');
        } else if (stopReasonRef.current === 'limit') {
          setInfo('Recording stopped automatically at the 60-minute limit.');
        }
        stopReasonRef.current = 'user';
        setPhase('idle');
      };

      const onEnded = () => {
        if (!mountedRef.current || session !== sessionRef.current) return;
        stopReasonRef.current = 'track';
        stopRecording();
      };
      trackEndedRef.current = { track: videoTrack, handler: onEnded };
      videoTrack.addEventListener('ended', onEnded);

      clearResult();
      stopReasonRef.current = 'user';
      clockRef.current = startRecordingClock(createRecordingClock(), Date.now());
      setElapsed(0);
      recorder.start(1000);
      setPhase('recording');
      startTicker();
    } catch (caught) {
      detachTrackEnded();
      const recorder = recorderRef.current;
      if (recorder) {
        recorder.ondataavailable = null;
        recorder.onstop = null;
        recorder.onerror = null;
        recorderRef.current = null;
        if (recorder.state !== 'inactive') {
          try {
            recorder.stop();
          } catch {
            // Ignore teardown failure.
          }
        }
      }
      chunksRef.current = [];
      if (stream) {
        if (streamRef.current === stream) streamRef.current = null;
        stream.getTracks().forEach((track) => track.stop());
      }
      if (isCurrent()) {
        clearTicker();
        clearLiveVideo();
        clockRef.current = createRecordingClock();
        setElapsed(0);
        setError(describeScreenError(errorName(caught)));
        setPhase('idle');
      }
    }
  };

  const pauseRecording = () => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state !== 'recording') return;
    try {
      recorder.pause();
      clockRef.current = pauseRecordingClock(clockRef.current, Date.now());
      setElapsed(recordingElapsed(clockRef.current, Date.now()));
      clearTicker();
      setPhase('paused');
    } catch {
      setError('Could not pause the screen recording. Try stopping instead.');
    }
  };

  const resumeRecording = () => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state !== 'paused') return;
    try {
      recorder.resume();
      clockRef.current = resumeRecordingClock(clockRef.current, Date.now());
      setPhase('recording');
      startTicker();
    } catch {
      setError('Could not resume the screen recording. Try stopping instead.');
    }
  };

  const isActive = phase === 'recording' || phase === 'paused';
  const supportMessage =
    support === 'desktop-only'
      ? 'Screen recording is available on desktop browsers only. Open this tool on a computer to record your screen.'
      : support === 'insecure'
        ? 'Screen recording needs HTTPS (or localhost). Open this page through a secure address to continue.'
        : support === 'unsupported'
          ? 'This browser does not support screen recording. getDisplayMedia and MediaRecorder are required.'
          : null;

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <DownloadButton
            data={result?.blob ?? null}
            filename={result?.filename ?? 'screen-recording.webm'}
            mime={result?.mime ?? 'video/webm'}
            label="Download"
          />
          <ShareButton
            title="Screen recording"
            file={result?.file ?? null}
            filename={result?.filename}
            label="Share"
            disabled={!result}
          />
          <Button variant="outline" onClick={clearResult} disabled={!result || phase !== 'idle'}>
            <Trash2 className="size-4" aria-hidden="true" />
            Delete
          </Button>
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Recorder</h2>

          {supportMessage ? (
            <p role="status" className="mb-3 rounded-xl border border-border bg-muted/40 px-3 py-2 text-sm leading-relaxed text-foreground">
              {supportMessage}
            </p>
          ) : null}

          <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-xl border border-border bg-slate-950">
            <video
              ref={liveVideoRef}
              muted
              playsInline
              className="size-full object-contain"
              aria-label="Screen preview"
            />
            {!isActive ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/90 p-4 text-center text-slate-200">
                {phase === 'requesting' || phase === 'stopping' ? (
                  <LoaderCircle className="size-7 animate-spin text-slate-300" aria-hidden="true" />
                ) : (
                  <MonitorUp className="size-7 text-slate-300" aria-hidden="true" />
                )}
                <p className="text-sm font-medium">
                  {phase === 'requesting'
                    ? 'Choose a screen, window or tab…'
                    : phase === 'stopping'
                      ? 'Finishing recording…'
                      : 'Your screen preview appears here while recording'}
                </p>
                {phase === 'idle' ? (
                  <p className="max-w-xs text-xs leading-relaxed text-slate-400">
                    Capture stays in your browser and is never uploaded.
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="mt-3 flex flex-col items-center gap-2">
            <Badge tone={phase === 'recording' ? 'danger' : phase === 'paused' ? 'warning' : 'neutral'}>
              {isActive ? (
                <Circle className={phase === 'recording' ? 'size-2.5 fill-current' : 'size-2.5'} aria-hidden="true" />
              ) : null}
              {phase === 'recording'
                ? 'Recording'
                : phase === 'paused'
                  ? 'Paused'
                  : phase === 'requesting'
                    ? 'Waiting for screen'
                    : phase === 'stopping'
                      ? 'Saving recording'
                      : support === 'ready'
                        ? 'Ready'
                        : 'Unavailable'}
            </Badge>
            <p
              role="timer"
              aria-label={`Elapsed time ${formatElapsed(elapsed)}`}
              className="text-3xl font-semibold tracking-tight tabular-nums text-foreground"
            >
              {formatElapsed(elapsed)}
            </p>
          </div>

          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            {phase === 'idle' ? (
              <Button
                size="wide"
                className="w-full sm:flex-1"
                onClick={() => void startRecording()}
                disabled={support !== 'ready' || !capabilities.mounted}
              >
                <MonitorUp className="size-4" aria-hidden="true" />
                Start recording
              </Button>
            ) : null}
            {phase === 'requesting' ? (
              <Button size="wide" className="w-full" disabled>
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                Starting…
              </Button>
            ) : null}
            {isActive ? (
              <>
                <Button size="wide" variant="destructive" className="w-full sm:flex-1" onClick={stopRecording}>
                  <Square className="size-4 fill-current" aria-hidden="true" />
                  Stop
                </Button>
                {phase === 'recording' ? (
                  <Button size="wide" variant="outline" className="w-full sm:w-auto" onClick={pauseRecording}>
                    <Pause className="size-4" aria-hidden="true" />
                    Pause
                  </Button>
                ) : (
                  <Button size="wide" variant="outline" className="w-full sm:w-auto" onClick={resumeRecording}>
                    <Play className="size-4" aria-hidden="true" />
                    Resume
                  </Button>
                )}
              </>
            ) : null}
            {phase === 'stopping' ? (
              <Button size="wide" className="w-full" disabled>
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                Saving…
              </Button>
            ) : null}
          </div>

          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            Recording happens locally in your browser. Make sure you have permission to record anything or anyone
            shown on screen.
          </p>

          {info ? (
            <p role="status" className="mt-3 rounded-xl border border-border bg-muted/40 px-3 py-2 text-sm leading-relaxed text-foreground">
              {info}
            </p>
          ) : null}
          {error ? (
            <p role="alert" className="mt-3 rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel title="Recording">
          {result ? (
            <div className="space-y-3">
              <video
                controls
                muted
                playsInline
                src={result.url}
                className="aspect-video w-full rounded-xl border border-border bg-black object-contain"
                aria-label="Recorded screen preview"
              />
              <dl className="grid grid-cols-2 gap-2 text-sm">
                <div className="min-w-0 rounded-xl border border-border bg-background/60 p-3">
                  <dt className="text-xs text-muted-foreground">Duration</dt>
                  <dd className="font-semibold tabular-nums text-foreground">{formatElapsed(result.durationMs)}</dd>
                </div>
                <div className="min-w-0 rounded-xl border border-border bg-background/60 p-3">
                  <dt className="text-xs text-muted-foreground">File size</dt>
                  <dd className="font-semibold tabular-nums text-foreground">{formatRecordingSize(result.size)}</dd>
                </div>
              </dl>
              <p className="text-xs leading-relaxed break-all text-muted-foreground">
                {result.filename} · {result.mime}
              </p>
            </div>
          ) : (
            <EmptyState>
              Press Start recording to capture a screen, window or tab on desktop. Your recording will appear here with
              playback, size and download controls.
            </EmptyState>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
