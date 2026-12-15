'use client';

import * as Comlink from 'comlink';
import { AudioLines, LoaderCircle, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import meta from './meta';
import {
  AUDIO_ACCEPT,
  AUDIO_FORMATS,
  AUDIO_FORMAT_LIST,
  audioFileSizeError,
  audioOutputName,
  channelLabel,
  downsamplePeaks,
  editableDuration,
  formatClock,
  formatSampleRate,
  formatSecondsInput,
  isAudioFormatAvailable,
  parseTimeInput,
  resolveTrimRange,
  trimToSampleRange,
  validateAudioDuration,
  validateAudioFile,
  WAVEFORM_BUCKETS,
  type AudioFormat,
} from './logic';
import { formatBytes } from '@/lib/utils';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { FileDropzone } from '@/components/tool/FileDropzone';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Select } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

type DecodedAudio = {
  buffer: AudioBuffer;
  duration: number;
  channels: number;
  sampleRate: number;
  peaks: number[];
};

type AudioResult = {
  blob: Blob;
  name: string;
  mime: string;
  format: AudioFormat;
  duration: number;
  channels: number;
  sampleRate: number;
};

type FormatCapabilities = {
  mp3: boolean;
  ogg: boolean;
  flac: boolean;
};

type WavEncoderWorkerApi = {
  encodeWav(channels: Float32Array[], sampleRate: number): Promise<ArrayBuffer>;
};

function isNamedError(value: unknown, name: string): value is Error {
  return value instanceof Error && value.name === name;
}

function Waveform({
  peaks,
  startFraction,
  endFraction,
}: {
  peaks: number[];
  startFraction: number;
  endFraction: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext('2d');
    if (!context) return;
    const width = canvas.width;
    const height = canvas.height;
    context.clearRect(0, 0, width, height);
    const color = window.getComputedStyle(canvas).color || '#64748b';
    context.fillStyle = color;
    const count = peaks.length;
    if (count === 0) return;
    const barWidth = width / count;
    for (let index = 0; index < count; index++) {
      const fraction = (index + 0.5) / count;
      const inside = fraction >= startFraction && fraction <= endFraction;
      context.globalAlpha = inside ? 1 : 0.25;
      const amplitude = Math.max(0, Math.min(1, peaks[index] ?? 0));
      const barHeight = Math.max(1, amplitude * (height - 2));
      context.fillRect(index * barWidth + 0.5, height - barHeight - 1, Math.max(1, barWidth - 1), barHeight);
    }
    context.globalAlpha = 1;
  }, [peaks, startFraction, endFraction]);

  return (
    <canvas
      ref={canvasRef}
      width={480}
      height={64}
      role="img"
      aria-label="Audio waveform preview"
      className="h-16 w-full rounded-lg border border-border bg-muted/40 text-primary"
    />
  );
}

export default function AudioEditorTool() {
  const [file, setFile] = useState<File | null>(null);
  const [fileNonce, setFileNonce] = useState(0);
  const [warning, setWarning] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [inspecting, setInspecting] = useState(false);
  const [decoded, setDecoded] = useState<DecodedAudio | null>(null);

  const [startText, setStartText] = useState('0');
  const [endText, setEndText] = useState('');
  const [format, setFormat] = useState<AudioFormat>('wav');

  const [result, setResult] = useState<AudioResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [outputUrl, setOutputUrl] = useState<string | null>(null);
  const [capabilities, setCapabilities] = useState<FormatCapabilities>({ mp3: false, ogg: false, flac: false });
  const [probed, setProbed] = useState(false);

  const inspectRef = useRef(0);
  const generateRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const encoderWorkerRef = useRef<Worker | null>(null);
  const encoderApiRef = useRef<Comlink.Remote<WavEncoderWorkerApi> | null>(null);

  useEffect(() => {
    let active = true;
    import('./engine')
      .then((engine) => engine.probeAudioFormats())
      .then((caps) => {
        if (!active) return;
        setCapabilities(caps);
        setProbed(true);
      })
      .catch(() => {
        if (!active) return;
        setCapabilities({ mp3: false, ogg: false, flac: false });
        setProbed(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      encoderApiRef.current?.[Comlink.releaseProxy]?.();
      encoderWorkerRef.current?.terminate();
      encoderWorkerRef.current = null;
      encoderApiRef.current = null;
    };
  }, []);

  const getWavEncoder = useCallback(() => {
    if (!encoderApiRef.current) {
      const worker = new Worker(new URL('./worker.ts', import.meta.url));
      encoderWorkerRef.current = worker;
      encoderApiRef.current = Comlink.wrap<WavEncoderWorkerApi>(worker);
    }
    return encoderApiRef.current;
  }, []);

  useEffect(() => {
    if (!file) {
      setOriginalUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setOriginalUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    if (!result) {
      setOutputUrl(null);
      return;
    }
    const url = URL.createObjectURL(result.blob);
    setOutputUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [result]);

  useEffect(() => {
    if (!file) return;
    const request = ++inspectRef.current;
    let cancelled = false;
    let context: AudioContext | null = null;
    setInspecting(true);
    setDecoded(null);
    setFileError(null);
    setStartText('0');
    setEndText('');

    const decode = async () => {
      try {
        if (typeof AudioContext === 'undefined') {
          throw new Error('Web Audio is not available.');
        }
        // Defensive size cap before reading/decoding the whole file into memory.
        const sizeError = audioFileSizeError(file.size);
        if (sizeError) {
          setFileError(sizeError);
          return;
        }
        // When the container exposes its duration, reject over-long files before
        // decodeAudioData allocates the full PCM buffer.
        let containerDuration: number | null = null;
        try {
          const engine = await import('./engine');
          containerDuration = await engine.readAudioDurationFromMetadata(file);
        } catch {
          containerDuration = null;
        }
        if (cancelled || request !== inspectRef.current) return;
        if (containerDuration !== null) {
          const metadataError = validateAudioDuration(containerDuration);
          if (metadataError) {
            setFileError(metadataError);
            return;
          }
        }
        context = new AudioContext();
        const data = await file.arrayBuffer();
        const buffer = await context.decodeAudioData(data);
        if (cancelled || request !== inspectRef.current) return;
        const duration = buffer.duration;
        const durationError = validateAudioDuration(duration);
        if (durationError) {
          setFileError(durationError);
          return;
        }
        const maxEnd = editableDuration(duration);
        if (maxEnd <= 0) {
          setFileError('This audio clip is too short to edit.');
          return;
        }
        const channelData = Array.from({ length: buffer.numberOfChannels }, (_, index) => buffer.getChannelData(index));
        const peaks = downsamplePeaks(channelData, WAVEFORM_BUCKETS);
        setDecoded({ buffer, duration, channels: buffer.numberOfChannels, sampleRate: buffer.sampleRate, peaks });
        setStartText('0');
        setEndText(formatSecondsInput(maxEnd));
      } catch {
        if (cancelled || request !== inspectRef.current) return;
        setFileError('This browser could not decode this audio file. Try WAV, MP3, OGG, M4A or FLAC.');
      } finally {
        if (!cancelled && request === inspectRef.current) setInspecting(false);
        if (context && context.state !== 'closed') {
          await context.close().catch(() => {});
        }
      }
    };
    void decode();
    return () => {
      cancelled = true;
      if (context && context.state !== 'closed') {
        void context.close().catch(() => {});
      }
    };
  }, [file, fileNonce]);

  const chooseFiles = useCallback((files: File[]) => {
    const next = files[0];
    if (!next) return;
    const check = validateAudioFile(next);
    if (!check.ok) {
      setFileError(check.error);
      setWarning(null);
      return;
    }
    abortRef.current?.abort();
    abortRef.current = null;
    generateRef.current += 1;
    inspectRef.current += 1;
    setFile(next);
    setFileNonce((value) => value + 1);
    setFileError(null);
    setWarning(check.warning ?? null);
    setDecoded(null);
    setInspecting(true);
    setStartText('0');
    setEndText('');
    setResult(null);
    setActionError(null);
    setActionNotice(null);
    setBusy(false);
    setProgress(0);
  }, []);

  const removeAudio = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    generateRef.current += 1;
    inspectRef.current += 1;
    setFile(null);
    setFileNonce((value) => value + 1);
    setWarning(null);
    setFileError(null);
    setInspecting(false);
    setDecoded(null);
    setStartText('0');
    setEndText('');
    setResult(null);
    setActionError(null);
    setActionNotice(null);
    setBusy(false);
    setProgress(0);
  }, []);

  const availability: Partial<Record<AudioFormat, boolean>> = {
    wav: true,
    mp3: capabilities.mp3,
    ogg: capabilities.ogg,
    flac: capabilities.flac,
  };
  const formatAvailable = isAudioFormatAvailable(format, availability);
  const formatInfo = AUDIO_FORMATS[format];
  const maxTrim = decoded ? editableDuration(decoded.duration) : 0;
  const trim = decoded ? resolveTrimRange(startText, endText, decoded.duration) : null;
  const trimError = trim && !trim.ok ? trim.error : null;
  const canGenerate = Boolean(file && decoded && !inspecting && !busy && trim?.ok && formatAvailable);
  const startSliderValue = Math.min(maxTrim, Math.max(0, parseTimeInput(startText) ?? 0));
  const endSliderValue = Math.min(maxTrim, Math.max(0, parseTimeInput(endText) ?? maxTrim));
  const startFraction = trim?.ok && decoded ? Math.max(0, Math.min(1, trim.start / decoded.duration)) : 0;
  const endFraction = trim?.ok && decoded ? Math.max(0, Math.min(1, trim.end / decoded.duration)) : 1;
  const unavailableFormats = probed
    ? AUDIO_FORMAT_LIST.filter((info) => info.id !== 'wav' && !isAudioFormatAvailable(info.id, availability)).map(
        (info) => info.label,
      )
    : [];
  const busyLabel = format === 'wav' ? 'Encoding WAV…' : `Converting to ${formatInfo.label}…`;

  const handleGenerate = async () => {
    if (!file || !decoded || !trim?.ok) return;
    if (!formatAvailable) {
      setActionError(`This browser cannot encode ${formatInfo.label} audio. Choose WAV instead.`);
      return;
    }
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const request = ++generateRef.current;
    const formatAtStart = format;
    setBusy(true);
    setProgress(0);
    setActionError(null);
    setActionNotice(null);
    setResult(null);
    try {
      let blob: Blob;
      let mime: string;
      if (formatAtStart === 'wav') {
        const range = trimToSampleRange(trim.start, trim.end, decoded.sampleRate, decoded.buffer.length);
        if (range.endSample <= range.startSample) {
          throw new Error('The selected range is too short.');
        }
        // Copy only the selected trim range, then transfer those buffers to the
        // worker so the original decoded channels stay reusable in the UI.
        const channels = Array.from({ length: decoded.channels }, (_, index) =>
          decoded.buffer.getChannelData(index).slice(range.startSample, range.endSample),
        );
        const buffer = await getWavEncoder().encodeWav(
          Comlink.transfer(channels, channels.map((channel) => channel.buffer as ArrayBuffer)),
          decoded.sampleRate,
        );
        if (request !== generateRef.current) return;
        mime = AUDIO_FORMATS.wav.mime;
        blob = new Blob([buffer], { type: mime });
      } else {
        const engine = await import('./engine');
        if (request !== generateRef.current) return;
        const converted = await engine.exportCompressedAudio({
          file,
          format: formatAtStart,
          start: trim.start,
          end: trim.end,
          onProgress: (value) => {
            if (request === generateRef.current) setProgress(value);
          },
          signal: controller.signal,
        });
        if (request !== generateRef.current) return;
        blob = converted.blob;
        mime = converted.mime;
      }
      if (request !== generateRef.current) return;
      setResult({
        blob,
        mime,
        name: audioOutputName(file.name, formatAtStart),
        format: formatAtStart,
        duration: trim.end - trim.start,
        channels: decoded.channels,
        sampleRate: decoded.sampleRate,
      });
      setProgress(1);
    } catch (caught) {
      if (request !== generateRef.current) return;
      if (isNamedError(caught, 'ExportCanceledError')) {
        setActionNotice('Conversion canceled.');
      } else if (isNamedError(caught, 'ExportError') && caught.message) {
        setActionError(caught.message);
      } else {
        setActionError(
          formatAtStart === 'wav'
            ? 'Could not encode the WAV file. Try a shorter clip.'
            : `Could not convert to ${AUDIO_FORMATS[formatAtStart].label} in this browser. Choose WAV instead.`,
        );
      }
    } finally {
      if (request === generateRef.current) setBusy(false);
      if (abortRef.current === controller) abortRef.current = null;
    }
  };

  const cancelConversion = () => {
    abortRef.current?.abort();
  };

  const outputFile = useMemo(
    () => (result ? new File([result.blob], result.name, { type: result.mime }) : null),
    [result],
  );

  const outputStats = result
    ? [
        { label: 'Output file', value: result.name, title: result.name, wide: true },
        { label: 'Size', value: formatBytes(result.blob.size) },
        { label: 'Duration', value: formatClock(result.duration) },
        { label: 'Format', value: AUDIO_FORMATS[result.format].label },
        { label: 'Audio', value: `${channelLabel(result.channels)} · ${formatSampleRate(result.sampleRate)}` },
      ]
    : [];

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <DownloadButton data={result?.blob ?? null} filename={result?.name ?? 'audio'} mime={result?.mime} label="Download" />
          <ShareButton title="Converted audio" file={outputFile} filename={result?.name} label="Share" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Audio</h2>
          <FileDropzone
            accept={AUDIO_ACCEPT}
            onFiles={chooseFiles}
            compact={Boolean(file)}
            title={file ? file.name : 'Choose an audio file'}
            hint={
              file
                ? `${formatBytes(file.size)} · choose another to replace it`
                : 'MP3, WAV, OGG, M4A, AAC or FLAC. Up to 100 MB.'
            }
            icon={<AudioLines className="size-5" />}
          />
          {file ? (
            <div className="mt-2">
              <Button variant="ghost" onClick={removeAudio}>
                Remove audio
              </Button>
            </div>
          ) : null}
          {fileError ? (
            <p role="alert" className="mt-3 rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive">
              {fileError}
            </p>
          ) : null}
          {warning ? (
            <p role="status" className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {warning}
            </p>
          ) : null}
          {file && inspecting ? (
            <div className="mt-4 flex min-h-24 items-center justify-center gap-2 rounded-xl border border-dashed border-border text-sm text-muted-foreground">
              <LoaderCircle className="size-5 animate-spin text-primary" aria-hidden="true" />
              Reading audio…
            </div>
          ) : null}
          {decoded ? (
            <>
              <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
                <div className="min-w-0 rounded-xl border border-border bg-background/60 p-3">
                  <dt className="text-xs text-muted-foreground">Duration</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums">{formatClock(decoded.duration)}</dd>
                </div>
                <div className="min-w-0 rounded-xl border border-border bg-background/60 p-3">
                  <dt className="text-xs text-muted-foreground">Channels</dt>
                  <dd className="mt-0.5 font-semibold">{channelLabel(decoded.channels)}</dd>
                </div>
                <div className="min-w-0 rounded-xl border border-border bg-background/60 p-3">
                  <dt className="text-xs text-muted-foreground">Sample rate</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums">{formatSampleRate(decoded.sampleRate)}</dd>
                </div>
                <div className="min-w-0 rounded-xl border border-border bg-background/60 p-3">
                  <dt className="text-xs text-muted-foreground">Source size</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums">{formatBytes(file?.size ?? 0)}</dd>
                </div>
              </dl>
              {originalUrl ? (
                <div className="mt-3">
                  <audio controls preload="metadata" src={originalUrl} className="w-full" aria-label="Original audio preview" />
                </div>
              ) : null}
            </>
          ) : null}
        </section>

        {decoded ? (
          <section className="rounded-xl border border-border bg-card p-4">
            <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Trim & convert</h2>
            <div className="mb-4">
              <Waveform peaks={decoded.peaks} startFraction={startFraction} endFraction={endFraction} />
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                Waveform preview — brighter bars are inside the trim range.
              </p>
            </div>

            <div className="mb-1.5 flex items-center justify-between gap-2">
              <p className="text-sm font-semibold">Trim</p>
              <span className="rounded-lg bg-muted px-2 py-0.5 text-xs tabular-nums text-muted-foreground">
                Clip {formatClock(decoded.duration)}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0 space-y-1.5">
                <label htmlFor="audio-start" className="block text-xs font-semibold text-muted-foreground">
                  Start (seconds)
                </label>
                <Input
                  id="audio-start"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={maxTrim}
                  step={0.1}
                  value={startText}
                  disabled={busy}
                  onChange={(event) => {
                    setStartText(event.target.value);
                    setActionError(null);
                    setActionNotice(null);
                  }}
                />
                <input
                  type="range"
                  aria-label="Start time slider"
                  min={0}
                  max={maxTrim > 0 ? maxTrim : 1}
                  step={0.05}
                  value={startSliderValue}
                  disabled={busy || maxTrim <= 0}
                  onChange={(event) => {
                    setStartText(formatSecondsInput(Number(event.target.value)));
                    setActionError(null);
                    setActionNotice(null);
                  }}
                  className="h-11 w-full cursor-pointer accent-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-40"
                />
              </div>
              <div className="min-w-0 space-y-1.5">
                <label htmlFor="audio-end" className="block text-xs font-semibold text-muted-foreground">
                  End (seconds)
                </label>
                <Input
                  id="audio-end"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={maxTrim}
                  step={0.1}
                  value={endText}
                  disabled={busy}
                  onChange={(event) => {
                    setEndText(event.target.value);
                    setActionError(null);
                    setActionNotice(null);
                  }}
                />
                <input
                  type="range"
                  aria-label="End time slider"
                  min={0}
                  max={maxTrim > 0 ? maxTrim : 1}
                  step={0.05}
                  value={endSliderValue}
                  disabled={busy || maxTrim <= 0}
                  onChange={(event) => {
                    setEndText(formatSecondsInput(Number(event.target.value)));
                    setActionError(null);
                    setActionNotice(null);
                  }}
                  className="h-11 w-full cursor-pointer accent-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-40"
                />
              </div>
            </div>
            {trimError ? (
              <p role="alert" className="mt-2 text-xs text-destructive">
                {trimError}
              </p>
            ) : null}

            <div className="mt-4">
              <Field label="Output format" htmlFor="audio-format" hint={formatInfo.note}>
                <Select
                  id="audio-format"
                  value={format}
                  disabled={busy}
                  onChange={(event) => {
                    const value = event.target.value;
                    setFormat(value === 'mp3' || value === 'ogg' || value === 'flac' ? value : 'wav');
                    setActionError(null);
                    setActionNotice(null);
                  }}
                >
                  {AUDIO_FORMAT_LIST.map((info) => {
                    const available = isAudioFormatAvailable(info.id, availability);
                    const suffix =
                      info.id !== 'wav' && !probed ? ' (checking…)' : !available ? ' (not supported here)' : '';
                    return (
                      <option key={info.id} value={info.id} disabled={!available}>
                        {info.label}
                        {suffix}
                      </option>
                    );
                  })}
                </Select>
              </Field>
              {probed && unavailableFormats.length > 0 ? (
                <p className="mt-2 rounded-xl border border-border bg-muted/40 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
                  Your browser cannot encode {unavailableFormats.join(', ')}. WAV always works.
                </p>
              ) : null}
              {!formatAvailable ? (
                <p role="alert" className="mt-2 text-xs text-destructive">
                  This browser cannot encode {formatInfo.label} audio. Choose WAV instead.
                </p>
              ) : null}
            </div>

            <Button className="mt-4 w-full" onClick={() => void handleGenerate()} disabled={!canGenerate}>
              {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}
              {busy ? 'Converting…' : 'Trim & convert'}
            </Button>
            {busy ? (
              <div className="mt-3 space-y-2">
                <p role="status" className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                  {busyLabel}
                </p>
                {format !== 'wav' ? (
                  <>
                    <div
                      role="progressbar"
                      aria-label="Conversion progress"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(progress * 100)}
                      className="h-2 w-full overflow-hidden rounded-full bg-muted"
                    >
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${Math.max(0, Math.min(100, progress * 100))}%` }}
                      />
                    </div>
                    <Button variant="outline" className="w-full" onClick={cancelConversion}>
                      Cancel
                    </Button>
                  </>
                ) : null}
              </div>
            ) : null}
            <p className="mt-3 rounded-xl border border-border bg-muted/40 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
              Your audio stays on this device. WAV is encoded locally as 16-bit PCM; compressed formats need audio
              encoding support in your browser.
            </p>
          </section>
        ) : null}
      </div>

      <div className="min-w-0">
        <OutputPanel
          title="Output"
          actions={
            result ? (
              <>
                <Badge tone="primary">{AUDIO_FORMATS[result.format].label}</Badge>
                <Badge tone="neutral">{formatClock(result.duration)}</Badge>
              </>
            ) : null
          }
        >
          {actionError ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              {actionError}
            </div>
          ) : !file ? (
            <EmptyState>Choose an audio file to trim and convert it to WAV, MP3, OGG or FLAC.</EmptyState>
          ) : inspecting || (file && !decoded && !fileError) ? (
            <div className="flex min-h-40 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border text-sm text-muted-foreground">
              <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
              Reading audio…
            </div>
          ) : !decoded ? (
            <EmptyState>This audio could not be decoded. Choose another WAV, MP3, OGG, M4A or FLAC file.</EmptyState>
          ) : busy ? (
            <div className="flex min-h-40 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border text-sm text-muted-foreground">
              <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
              Working on your audio…
            </div>
          ) : !result ? (
            <EmptyState>
              {actionNotice ? `${actionNotice} ` : ''}Adjust the trim range, choose a format and press{' '}
              <span className="font-semibold text-foreground">Trim &amp; convert</span>. The finished audio appears here.
            </EmptyState>
          ) : (
            <div className="space-y-3">
              <div className="overflow-hidden rounded-xl border border-border bg-muted/40 p-2">
                {outputUrl ? (
                  <audio controls src={outputUrl} className="w-full" aria-label="Converted audio preview" />
                ) : null}
              </div>
              <dl className="grid grid-cols-2 gap-2 text-sm">
                {outputStats.map((stat) => (
                  <div
                    key={stat.label}
                    className={`min-w-0 rounded-xl border border-border bg-background/60 p-3 ${stat.wide ? 'col-span-2' : ''}`}
                  >
                    <dt className="text-xs text-muted-foreground">{stat.label}</dt>
                    <dd className="mt-0.5 truncate font-semibold" title={stat.title}>
                      {stat.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
