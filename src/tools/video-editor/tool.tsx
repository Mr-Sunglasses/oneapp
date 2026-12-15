'use client';

import { Clapperboard, LoaderCircle, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import meta from './meta';
import {
  editableDuration,
  formatClock,
  formatSecondsInput,
  GIF_FPS_OPTIONS,
  gifFramePlan,
  outputName,
  parseTimeInput,
  resolveTrimRange,
  validateVideoFile,
  VIDEO_ACCEPT,
  VIDEO_OUTPUT_FORMAT_LIST,
  VIDEO_OUTPUT_FORMATS,
  type GifFps,
  type VideoAction,
  type VideoOutputFormat,
} from './logic';
import { formatBytes } from '@/lib/utils';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { FileDropzone } from '@/components/tool/FileDropzone';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Segmented } from '@/components/ui/segmented';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

type VideoMetadata = {
  duration: number;
  formatName: string;
  width: number;
  height: number;
  videoCodec: string | null;
  audioCodec: string | null;
  audioChannels: number | null;
  audioSampleRate: number | null;
  hasVideo: boolean;
  hasAudio: boolean;
};

type VideoResult = {
  blob: Blob;
  name: string;
  mime: string;
  action: VideoAction;
  formatLabel: string;
  duration: number;
  width: number | null;
  height: number | null;
  frames: number | null;
};

const ACTION_OPTIONS: { value: VideoAction; label: string }[] = [
  { value: 'video', label: 'Video' },
  { value: 'audio', label: 'Audio' },
  { value: 'gif', label: 'GIF' },
];

const ACTION_NOTES: Record<VideoAction, string> = {
  video: 'Trim and optionally mute the clip. Copy mode keeps the original encoding when possible.',
  audio: 'Extracts the trimmed audio track as a 16-bit WAV file and removes the video.',
  gif: 'Turns the trimmed clip into an animated GIF: at most 10 seconds, 150 frames and 480 px wide.',
};

const ACTION_LABELS: Record<VideoAction, { idle: string; busy: string }> = {
  video: { idle: 'Trim & export video', busy: 'Exporting video…' },
  audio: { idle: 'Extract audio (WAV)', busy: 'Extracting audio…' },
  gif: { idle: 'Create GIF', busy: 'Creating GIF…' },
};

function isNamedError(value: unknown, name: string): value is Error {
  return value instanceof Error && value.name === name;
}

export default function VideoEditorTool() {
  const [file, setFile] = useState<File | null>(null);
  const [fileNonce, setFileNonce] = useState(0);
  const [warning, setWarning] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [inspecting, setInspecting] = useState(false);
  const [metadata, setMetadata] = useState<VideoMetadata | null>(null);
  const [metadataError, setMetadataError] = useState<string | null>(null);

  const [startText, setStartText] = useState('0');
  const [endText, setEndText] = useState('');
  const [action, setAction] = useState<VideoAction>('video');
  const [format, setFormat] = useState<VideoOutputFormat>('mp4');
  const [mute, setMute] = useState(false);
  const [reencode, setReencode] = useState(false);
  const [fps, setFps] = useState<GifFps>(10);

  const [result, setResult] = useState<VideoResult | null>(null);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [outputUrl, setOutputUrl] = useState<string | null>(null);
  const [webCodecs, setWebCodecs] = useState(true);

  const inspectRef = useRef(0);
  const exportRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const hasWebCodecs =
      typeof (window as unknown as { VideoDecoder?: unknown }).VideoDecoder !== 'undefined' &&
      typeof (window as unknown as { VideoEncoder?: unknown }).VideoEncoder !== 'undefined' &&
      typeof (window as unknown as { AudioDecoder?: unknown }).AudioDecoder !== 'undefined';
    setWebCodecs(hasWebCodecs);
  }, []);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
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
    let cancelled = false;
    const request = ++inspectRef.current;
    setInspecting(true);
    setMetadata(null);
    setMetadataError(null);
    import('./engine')
      .then((engine) => engine.inspectVideo(file))
      .then((info) => {
        if (cancelled || request !== inspectRef.current) return;
        setMetadata(info);
        setStartText('0');
        setEndText(formatSecondsInput(editableDuration(info.duration)));
        if (!info.hasAudio) setAction((current) => (current === 'audio' ? 'video' : current));
      })
      .catch((caught: unknown) => {
        if (cancelled || request !== inspectRef.current) return;
        setMetadata(null);
        setMetadataError(
          isNamedError(caught, 'ExportError') && caught.message
            ? caught.message
            : 'Could not read this video. Try an MP4, WebM, MOV or MKV file.',
        );
      })
      .finally(() => {
        if (!cancelled && request === inspectRef.current) setInspecting(false);
      });
    return () => {
      cancelled = true;
    };
  }, [file, fileNonce]);

  const stopActiveExport = useCallback(() => {
    if (!abortRef.current) return;
    abortRef.current.abort();
    abortRef.current = null;
    exportRef.current += 1;
    setExporting(false);
    setProgress(0);
  }, []);

  const clearFeedback = useCallback(() => {
    setExportError(null);
    setExportNotice(null);
  }, []);

  const chooseFiles = useCallback((files: File[]) => {
    const next = files[0];
    if (!next) return;
    const check = validateVideoFile(next);
    if (!check.ok) {
      setFileError(check.error);
      setWarning(null);
      return;
    }
    abortRef.current?.abort();
    abortRef.current = null;
    exportRef.current += 1;
    inspectRef.current += 1;
    setFile(next);
    setFileNonce((value) => value + 1);
    setFileError(null);
    setWarning(check.warning ?? null);
    setMetadata(null);
    setMetadataError(null);
    setInspecting(true);
    setStartText('0');
    setEndText('');
    setAction('video');
    setFormat('mp4');
    setMute(false);
    setReencode(false);
    setFps(10);
    setResult(null);
    setExportError(null);
    setExportNotice(null);
    setExporting(false);
    setProgress(0);
  }, []);

  const removeVideo = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    exportRef.current += 1;
    inspectRef.current += 1;
    setFile(null);
    setFileNonce((value) => value + 1);
    setWarning(null);
    setFileError(null);
    setInspecting(false);
    setMetadata(null);
    setMetadataError(null);
    setStartText('0');
    setEndText('');
    setResult(null);
    setExportError(null);
    setExportNotice(null);
    setExporting(false);
    setProgress(0);
  }, []);

  const changeAction = (next: VideoAction) => {
    stopActiveExport();
    clearFeedback();
    setAction(next);
    setResult(null);
  };

  const maxTrim = metadata ? editableDuration(metadata.duration) : 0;
  const trim = metadata ? resolveTrimRange(startText, endText, metadata.duration) : null;
  const gifPlan = action === 'gif' && trim?.ok ? gifFramePlan(trim.start, trim.end, fps) : null;
  const trimError = trim && !trim.ok ? trim.error : null;
  const gifError = action === 'gif' && gifPlan && !gifPlan.ok ? gifPlan.error : null;
  const noAudioError = action === 'audio' && metadata && !metadata.hasAudio ? 'This video has no audio track to extract.' : null;
  const canGenerate = Boolean(file && metadata && !inspecting && !exporting && trim?.ok && !gifError && !noAudioError);
  const idleLabel = ACTION_LABELS[action].idle;
  const busyLabel = ACTION_LABELS[action].busy;

  const startSliderValue = Math.min(maxTrim, Math.max(0, parseTimeInput(startText) ?? 0));
  const endSliderValue = Math.min(maxTrim, Math.max(0, parseTimeInput(endText) ?? maxTrim));

  const handleGenerate = async () => {
    if (!file || !metadata || !trim?.ok) return;
    if (action === 'audio' && !metadata.hasAudio) {
      setExportError('This video has no audio track to extract.');
      return;
    }
    if (action === 'gif') {
      const plan = gifFramePlan(trim.start, trim.end, fps);
      if (!plan.ok) {
        setExportError(plan.error);
        return;
      }
    }
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const request = ++exportRef.current;
    const actionAtStart = action;
    const formatAtStart = format;
    setExporting(true);
    setProgress(0);
    setExportError(null);
    setExportNotice(null);
    setResult(null);
    try {
      const engine = await import('./engine');
      if (request !== exportRef.current) return;
      const outcome = await engine.exportVideo(
        {
          file,
          action: actionAtStart,
          start: trim.start,
          end: trim.end,
          format: formatAtStart,
          mute,
          reencode,
          fps,
        },
        {
          onProgress: (value) => {
            if (request === exportRef.current) setProgress(value);
          },
          signal: controller.signal,
        },
      );
      if (request !== exportRef.current) return;
      const formatLabel =
        actionAtStart === 'video'
          ? VIDEO_OUTPUT_FORMATS[formatAtStart].label
          : actionAtStart === 'audio'
            ? 'WAV'
            : 'GIF';
      setResult({
        blob: outcome.blob,
        mime: outcome.mime,
        name: outputName(file.name, actionAtStart, formatAtStart),
        action: actionAtStart,
        formatLabel,
        duration: trim.end - trim.start,
        width: outcome.width,
        height: outcome.height,
        frames: outcome.frames,
      });
      setProgress(1);
    } catch (caught) {
      if (request !== exportRef.current) return;
      if (isNamedError(caught, 'ExportCanceledError')) {
        setExportNotice('Export canceled.');
      } else if (isNamedError(caught, 'ExportError') && caught.message) {
        setExportError(caught.message);
      } else {
        setExportError(
          actionAtStart === 'gif'
            ? 'Could not create the GIF in this browser. Try another video or a shorter clip.'
            : actionAtStart === 'audio'
              ? 'Could not extract the audio in this browser. Try another file or browser.'
              : 'Could not export the video in this browser. Try MP4 in copy mode or a smaller clip.',
        );
      }
    } finally {
      if (request === exportRef.current) setExporting(false);
      if (abortRef.current === controller) abortRef.current = null;
    }
  };

  const cancelExport = () => {
    abortRef.current?.abort();
  };

  const videoSummary = metadata
    ? `${metadata.formatName}${metadata.videoCodec ? ` · ${metadata.videoCodec.toUpperCase()}` : ''}`
    : '';
  const audioSummary = metadata
    ? metadata.hasAudio
      ? [
          metadata.audioCodec?.toUpperCase() ?? 'Audio',
          metadata.audioChannels ? `${metadata.audioChannels} ch` : null,
        ]
          .filter(Boolean)
          .join(' · ')
      : 'No audio'
    : '';

  const outputFile = useMemo(
    () => (result ? new File([result.blob], result.name, { type: result.mime }) : null),
    [result],
  );
  const shareTitle = result?.action === 'audio' ? 'Extracted audio' : result?.action === 'gif' ? 'Animated GIF' : 'Edited video';

  const outputStats = result
    ? [
        { label: 'Output file', value: result.name, title: result.name, wide: true },
        { label: 'Size', value: formatBytes(result.blob.size) },
        { label: 'Duration', value: formatClock(result.duration) },
        ...(result.action === 'gif' && result.width && result.height
          ? [{ label: 'Dimensions', value: `${result.width} × ${result.height}` }]
          : []),
        ...(result.action === 'gif' && result.frames ? [{ label: 'Frames', value: String(result.frames) }] : []),
        { label: 'Format', value: result.formatLabel },
      ]
    : [];

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <DownloadButton data={result?.blob ?? null} filename={result?.name ?? 'video'} mime={result?.mime} label="Download" />
          <ShareButton title={shareTitle} file={outputFile} filename={result?.name} label="Share" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Video</h2>
          <FileDropzone
            accept={VIDEO_ACCEPT}
            onFiles={chooseFiles}
            compact={Boolean(file)}
            title={file ? file.name : 'Choose a video'}
            hint={
              file
                ? `${formatBytes(file.size)} · choose another to replace it`
                : 'MP4, WebM, MOV or MKV. Up to 500 MB.'
            }
            icon={<Clapperboard className="size-5" />}
          />
          {file ? (
            <div className="mt-2">
              <Button variant="ghost" onClick={removeVideo}>
                Remove video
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
          {!webCodecs ? (
            <p role="status" className="mt-3 rounded-xl border border-sky-500/25 bg-sky-500/8 px-3 py-2 text-sm leading-relaxed text-sky-900 dark:text-sky-200">
              WebCodecs is not available in this browser. Copying compatible MP4 tracks still works, but converting
              formats, extracting audio and GIF export need WebCodecs. Try a Chromium-based browser for full support.
            </p>
          ) : null}
          {file && inspecting ? (
            <div className="mt-4 flex min-h-24 items-center justify-center gap-2 rounded-xl border border-dashed border-border text-sm text-muted-foreground">
              <LoaderCircle className="size-5 animate-spin text-primary" aria-hidden="true" />
              Reading video details…
            </div>
          ) : null}
          {metadataError ? (
            <p role="alert" className="mt-3 rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive">
              {metadataError}
            </p>
          ) : null}
          {metadata ? (
            <>
              <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
                <div className="min-w-0 rounded-xl border border-border bg-background/60 p-3">
                  <dt className="text-xs text-muted-foreground">Duration</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums">{formatClock(metadata.duration)}</dd>
                </div>
                <div className="min-w-0 rounded-xl border border-border bg-background/60 p-3">
                  <dt className="text-xs text-muted-foreground">Dimensions</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums">
                    {metadata.width} × {metadata.height}
                  </dd>
                </div>
                <div className="min-w-0 rounded-xl border border-border bg-background/60 p-3">
                  <dt className="text-xs text-muted-foreground">Video</dt>
                  <dd className="mt-0.5 truncate font-semibold" title={videoSummary}>
                    {videoSummary}
                  </dd>
                </div>
                <div className="min-w-0 rounded-xl border border-border bg-background/60 p-3">
                  <dt className="text-xs text-muted-foreground">Audio</dt>
                  <dd className="mt-0.5 truncate font-semibold" title={audioSummary}>
                    {audioSummary}
                  </dd>
                </div>
              </dl>
              {originalUrl ? (
                <div className="mt-3 overflow-hidden rounded-xl border border-border bg-black">
                  <video
                    controls
                    playsInline
                    preload="metadata"
                    src={originalUrl}
                    className="max-h-56 w-full"
                    aria-label="Original video preview"
                  />
                </div>
              ) : null}
            </>
          ) : null}
        </section>

        {metadata ? (
          <section className="rounded-xl border border-border bg-card p-4">
            <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Edit</h2>
            <Segmented ariaLabel="What to make" value={action} onChange={changeAction} options={ACTION_OPTIONS} />
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{ACTION_NOTES[action]}</p>

            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <p className="text-sm font-semibold">Trim</p>
                <span className="rounded-lg bg-muted px-2 py-0.5 text-xs tabular-nums text-muted-foreground">
                  Clip {formatClock(metadata.duration)}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="min-w-0 space-y-1.5">
                  <label htmlFor="video-start" className="block text-xs font-semibold text-muted-foreground">
                    Start (seconds)
                  </label>
                  <Input
                    id="video-start"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={maxTrim}
                    step={0.1}
                    value={startText}
                    disabled={exporting}
                    onChange={(event) => {
                      stopActiveExport();
                      clearFeedback();
                      setStartText(event.target.value);
                    }}
                  />
                  <input
                    type="range"
                    aria-label="Start time slider"
                    min={0}
                    max={maxTrim > 0 ? maxTrim : 1}
                    step={0.05}
                    value={startSliderValue}
                    disabled={exporting || maxTrim <= 0}
                    onChange={(event) => {
                      stopActiveExport();
                      clearFeedback();
                      setStartText(formatSecondsInput(Number(event.target.value)));
                    }}
                    className="h-11 w-full cursor-pointer accent-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-40"
                  />
                </div>
                <div className="min-w-0 space-y-1.5">
                  <label htmlFor="video-end" className="block text-xs font-semibold text-muted-foreground">
                    End (seconds)
                  </label>
                  <Input
                    id="video-end"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={maxTrim}
                    step={0.1}
                    value={endText}
                    disabled={exporting}
                    onChange={(event) => {
                      stopActiveExport();
                      clearFeedback();
                      setEndText(event.target.value);
                    }}
                  />
                  <input
                    type="range"
                    aria-label="End time slider"
                    min={0}
                    max={maxTrim > 0 ? maxTrim : 1}
                    step={0.05}
                    value={endSliderValue}
                    disabled={exporting || maxTrim <= 0}
                    onChange={(event) => {
                      stopActiveExport();
                      clearFeedback();
                      setEndText(formatSecondsInput(Number(event.target.value)));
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
            </div>

            <div className="mt-4 space-y-4">
              {action === 'video' ? (
                <>
                  <Field label="Output format" htmlFor="video-format" hint={VIDEO_OUTPUT_FORMATS[format].note}>
                    <Select
                      id="video-format"
                      value={format}
                      disabled={exporting}
                      onChange={(event) => {
                        stopActiveExport();
                        clearFeedback();
                        setFormat(event.target.value === 'webm' ? 'webm' : 'mp4');
                      }}
                    >
                      {VIDEO_OUTPUT_FORMAT_LIST.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.label}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <div className="flex min-h-11 items-center justify-between gap-3">
                    <div className="min-w-0">
                      <label htmlFor="video-mute" className="block text-sm font-semibold text-foreground">
                        Mute audio
                      </label>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {metadata.hasAudio ? 'Remove the audio track from the output.' : 'This video has no audio track.'}
                      </p>
                    </div>
                    <Switch
                      id="video-mute"
                      aria-label="Mute audio"
                      checked={mute}
                      disabled={!metadata.hasAudio || exporting}
                      onCheckedChange={(checked) => {
                        stopActiveExport();
                        clearFeedback();
                        setMute(checked);
                      }}
                    />
                  </div>
                  <div className="flex min-h-11 items-center justify-between gap-3">
                    <div className="min-w-0">
                      <label htmlFor="video-reencode" className="block text-sm font-semibold text-foreground">
                        Re-encode video
                      </label>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        Exact trim and container changes. Slower; copy mode is faster and cuts at keyframes.
                      </p>
                    </div>
                    <Switch
                      id="video-reencode"
                      aria-label="Re-encode video for exact trim"
                      checked={reencode}
                      disabled={exporting}
                      onCheckedChange={(checked) => {
                        stopActiveExport();
                        clearFeedback();
                        setReencode(checked);
                      }}
                    />
                  </div>
                </>
              ) : action === 'audio' ? (
                <>
                  <div className="rounded-xl border border-border bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">
                    The trimmed audio is saved as 16-bit PCM WAV and the video track is removed. Your browser must be
                    able to decode the source audio track.
                  </div>
                  {noAudioError ? (
                    <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive">
                      {noAudioError}
                    </p>
                  ) : null}
                </>
              ) : (
                <>
                  <Field label="Frame rate" htmlFor="video-gif-fps" hint="Width is capped at 480 px. Up to 10 seconds and 150 frames.">
                    <Select
                      id="video-gif-fps"
                      value={String(fps)}
                      disabled={exporting}
                      onChange={(event) => {
                        const next = Number(event.target.value);
                        stopActiveExport();
                        clearFeedback();
                        setFps(next === 5 ? 5 : next === 15 ? 15 : 10);
                      }}
                    >
                      {GIF_FPS_OPTIONS.map((option) => (
                        <option key={option} value={option}>
                          {option} fps{option === 10 ? ' — balanced' : option === 5 ? ' — smaller file' : ' — smoother'}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  {gifPlan?.ok ? (
                    <p className="text-xs text-muted-foreground">
                      {gifPlan.frameCount} frames · {gifPlan.delayMs} ms per frame
                    </p>
                  ) : null}
                  {gifError ? (
                    <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive">
                      {gifError}
                    </p>
                  ) : null}
                </>
              )}
            </div>

            <Button className="mt-4 w-full" onClick={() => void handleGenerate()} disabled={!canGenerate}>
              {exporting ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}
              {exporting ? busyLabel : idleLabel}
            </Button>
            {exporting ? (
              <div className="mt-3 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span role="status" className="flex items-center gap-1.5">
                    <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                    {busyLabel}
                  </span>
                  <span className="tabular-nums">{Math.round(progress * 100)}%</span>
                </div>
                <div
                  role="progressbar"
                  aria-label="Export progress"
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
                <Button variant="outline" className="w-full" onClick={cancelExport}>
                  Cancel
                </Button>
              </div>
            ) : null}
            <p className="mt-3 rounded-xl border border-border bg-muted/40 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
              Everything runs on this device; nothing is uploaded. Large files need more memory, especially on phones.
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
                <Badge tone="primary">{result.formatLabel}</Badge>
                <Badge tone="neutral">{formatClock(result.duration)}</Badge>
              </>
            ) : null
          }
        >
          {exportError ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              {exportError}
            </div>
          ) : !file ? (
            <EmptyState>Choose a video to trim, mute, convert, extract audio or turn into a GIF.</EmptyState>
          ) : inspecting || (file && !metadata && !metadataError) ? (
            <div className="flex min-h-40 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border text-sm text-muted-foreground">
              <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
              Reading video details…
            </div>
          ) : !metadata ? (
            <EmptyState>This video could not be read. Choose another file or try MP4, WebM, MOV or MKV.</EmptyState>
          ) : exporting ? (
            <div className="flex min-h-40 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border text-sm text-muted-foreground">
              <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
              Working on your video…
            </div>
          ) : !result ? (
            <EmptyState>
              {exportNotice ? `${exportNotice} ` : ''}Set the trim range and options on the left, then press{' '}
              <span className="font-semibold text-foreground">{idleLabel}</span>. The result appears here.
            </EmptyState>
          ) : (
            <div className="space-y-3">
              <div className="overflow-hidden rounded-xl border border-border bg-muted/40 p-2">
                {outputUrl ? (
                  result.mime.startsWith('video/') ? (
                    <video
                      controls
                      playsInline
                      src={outputUrl}
                      className="max-h-80 w-full rounded-lg bg-black"
                      aria-label="Exported video preview"
                    />
                  ) : result.mime.startsWith('audio/') ? (
                    <audio controls src={outputUrl} className="w-full" aria-label="Extracted audio preview" />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={outputUrl} alt="GIF preview" className="max-h-80 w-full rounded-lg object-contain" />
                  )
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
