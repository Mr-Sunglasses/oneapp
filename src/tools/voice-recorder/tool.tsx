'use client';

import { Circle, LoaderCircle, Mic, Pause, Play, Square, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import meta from './meta';
import {
  chooseVoiceMimeType,
  createRecordingClock,
  describeVoiceError,
  errorName,
  formatElapsed,
  formatRecordingSize,
  MAX_RECORDING_MS,
  pauseRecordingClock,
  recordingElapsed,
  resumeRecordingClock,
  startRecordingClock,
  stopRecordingClock,
  voiceRecordingFilename,
  type RecordingClock,
} from './logic';
import { useCapabilities } from '@/lib/client/hooks';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

type Phase = 'idle' | 'requesting' | 'recording' | 'paused' | 'stopping';

type RecordingResult = {
  blob: Blob;
  file: File;
  url: string;
  mime: string;
  filename: string;
  durationMs: number;
  size: number;
};

export default function VoiceRecorderTool() {
  const capabilities = useCapabilities();
  const mountedRef = useRef(true);
  const sessionRef = useRef(0);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const clockRef = useRef<RecordingClock>(createRecordingClock());
  const tickerRef = useRef<number | null>(null);
  const urlRef = useRef<string | null>(null);

  const [phase, setPhase] = useState<Phase>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState<RecordingResult | null>(null);
  const [error, setError] = useState<string | null>(null);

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

  const revokeResultUrl = useCallback(() => {
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    }
  }, []);

  const clearResult = useCallback(() => {
    revokeResultUrl();
    setResult(null);
  }, [revokeResultUrl]);

  const stopRecording = useCallback(() => {
    clearTicker();
    if (clockRef.current.running) {
      clockRef.current = stopRecordingClock(clockRef.current, Date.now());
      setElapsed(recordingElapsed(clockRef.current, Date.now()));
    }
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === 'inactive') {
      recorderRef.current = null;
      stopStreamTracks();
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
      setError('Could not finish the recording. Check the microphone and try again.');
      setPhase('idle');
      return;
    }
    stopStreamTracks();
  }, [clearTicker, stopStreamTracks]);

  const startTicker = useCallback(() => {
    clearTicker();
    tickerRef.current = window.setInterval(() => {
      const now = Date.now();
      const value = recordingElapsed(clockRef.current, now);
      setElapsed(value);
      if (value >= MAX_RECORDING_MS) stopRecording();
    }, 200);
  }, [clearTicker, stopRecording]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      sessionRef.current += 1;
      if (tickerRef.current !== null) {
        window.clearInterval(tickerRef.current);
        tickerRef.current = null;
      }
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
      if (urlRef.current) {
        URL.revokeObjectURL(urlRef.current);
        urlRef.current = null;
      }
    };
  }, []);

  const startRecording = async () => {
    setError(null);
    if (!capabilities.mounted) return;
    if (!capabilities.secureContext) {
      setError('Microphone access needs HTTPS (or localhost). Open this page through a secure address and try again.');
      return;
    }
    if (!capabilities.camera || typeof navigator.mediaDevices?.getUserMedia !== 'function') {
      setError('This browser does not expose microphone access (getUserMedia). Try a current version of Chrome, Firefox, Safari or Edge.');
      return;
    }
    if (typeof window.MediaRecorder === 'undefined') {
      setError('This browser does not support in-browser recording (MediaRecorder). Try a current browser.');
      return;
    }

    const session = sessionRef.current + 1;
    sessionRef.current = session;
    const isCurrent = () => mountedRef.current && session === sessionRef.current;
    setPhase('requesting');
    let stream: MediaStream | null = null;

    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!isCurrent()) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;

      const preferredMime =
        typeof MediaRecorder.isTypeSupported === 'function'
          ? chooseVoiceMimeType((type) => MediaRecorder.isTypeSupported(type))
          : null;
      let recorder: MediaRecorder;
      try {
        recorder = preferredMime ? new MediaRecorder(stream, { mimeType: preferredMime }) : new MediaRecorder(stream);
      } catch {
        recorder = new MediaRecorder(stream);
      }
      const chosenMime = recorder.mimeType || preferredMime || 'audio/webm';

      recorderRef.current = recorder;
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onerror = () => {
        if (!mountedRef.current || session !== sessionRef.current) return;
        sessionRef.current += 1;
        clearTicker();
        recorderRef.current = null;
        chunksRef.current = [];
        stopStreamTracks();
        setError('Recording failed unexpectedly. Check the microphone and try again.');
        setPhase('idle');
      };
      recorder.onstop = () => {
        if (!mountedRef.current || session !== sessionRef.current) return;
        const chunks = chunksRef.current;
        chunksRef.current = [];
        recorderRef.current = null;
        stopStreamTracks();
        const mime = recorder.mimeType || chosenMime;
        const durationMs = recordingElapsed(clockRef.current, Date.now());
        if (chunks.length === 0) {
          setElapsed(0);
          setError('No audio was captured. Try recording again.');
          setPhase('idle');
          return;
        }
        const blob = new Blob(chunks, { type: mime });
        if (blob.size === 0) {
          setElapsed(0);
          setError('No audio was captured. Try recording again.');
          setPhase('idle');
          return;
        }
        const filename = voiceRecordingFilename(mime, new Date());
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
        setPhase('idle');
      };

      clearResult();
      clockRef.current = startRecordingClock(createRecordingClock(), Date.now());
      setElapsed(0);
      recorder.start(1000);
      setPhase('recording');
      startTicker();
    } catch (caught) {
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
        clockRef.current = createRecordingClock();
        setElapsed(0);
        setError(describeVoiceError(errorName(caught)));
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
      setError('Could not pause the recording. Try stopping instead.');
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
      setError('Could not resume the recording. Try stopping instead.');
    }
  };

  const isActive = phase === 'recording' || phase === 'paused';

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <DownloadButton
            data={result?.blob ?? null}
            filename={result?.filename ?? 'voice-recording.webm'}
            mime={result?.mime ?? 'audio/webm'}
            label="Download"
          />
          <ShareButton
            title="Voice recording"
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
          <div className="flex flex-col items-center gap-3 rounded-xl border border-border bg-muted/40 px-4 py-6">
            <Badge tone={phase === 'recording' ? 'danger' : phase === 'paused' ? 'warning' : 'neutral'}>
              {isActive ? (
                <Circle className={phase === 'recording' ? 'size-2.5 fill-current' : 'size-2.5'} aria-hidden="true" />
              ) : null}
              {phase === 'recording'
                ? 'Recording'
                : phase === 'paused'
                  ? 'Paused'
                  : phase === 'requesting'
                    ? 'Starting microphone'
                    : phase === 'stopping'
                      ? 'Saving recording'
                      : 'Ready'}
            </Badge>
            <p
              role="timer"
              aria-label={`Elapsed time ${formatElapsed(elapsed)}`}
              className="text-3xl font-semibold tracking-tight tabular-nums text-foreground"
            >
              {formatElapsed(elapsed)}
            </p>
            <p className="text-center text-xs leading-relaxed text-muted-foreground">
              Audio is recorded and kept on this device. Nothing is uploaded.
            </p>
          </div>

          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            {phase === 'idle' ? (
              <Button size="wide" className="w-full sm:flex-1" onClick={() => void startRecording()} disabled={!capabilities.mounted}>
                <Mic className="size-4" aria-hidden="true" />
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
              <audio controls src={result.url} className="w-full min-w-0" aria-label="Recorded audio preview" />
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
              Press Start recording to capture audio with your microphone. Your recording will appear here with
              playback, size and download controls.
            </EmptyState>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
