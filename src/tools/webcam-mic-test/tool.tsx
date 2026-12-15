'use client';

import { Camera, LoaderCircle, Mic, MicOff, Square, VideoOff, Volume2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import meta from './meta';
import {
  buildDeviceOptions,
  computeAudioLevel,
  describeDeviceError,
  errorName,
  formatVideoTrackInfo,
  stopMediaStream,
  type DeviceOption,
} from './logic';
import { useCapabilities } from '@/lib/client/hooks';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel } from '@/components/tool/OutputPanel';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Field } from '@/components/ui/label';
import { Select } from '@/components/ui/select';

export default function WebcamMicTestTool() {
  const capabilities = useCapabilities();
  const mountedRef = useRef(true);
  const cameraVideoRef = useRef<HTMLVideoElement>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const cameraSessionRef = useRef(0);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micSessionRef = useRef(0);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const rafRef = useRef<number | null>(null);

  const [cameraOn, setCameraOn] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [videoInfo, setVideoInfo] = useState<{ label: string; summary: string } | null>(null);
  const [videoDevices, setVideoDevices] = useState<DeviceOption[]>([]);
  const [selectedVideoId, setSelectedVideoId] = useState('');

  const [micOn, setMicOn] = useState(false);
  const [micStarting, setMicStarting] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState(0);
  const [signalDetected, setSignalDetected] = useState(false);
  const [audioDevices, setAudioDevices] = useState<DeviceOption[]>([]);
  const [selectedAudioId, setSelectedAudioId] = useState('');

  const releaseCamera = useCallback(() => {
    const stream = cameraStreamRef.current;
    cameraStreamRef.current = null;
    stopMediaStream(stream);
    const video = cameraVideoRef.current;
    if (video) video.srcObject = null;
  }, []);

  const releaseMicrophone = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const source = sourceRef.current;
    sourceRef.current = null;
    if (source) {
      try {
        source.disconnect();
      } catch {
        // Already disconnected.
      }
    }
    analyserRef.current = null;
    const context = audioContextRef.current;
    audioContextRef.current = null;
    if (context) {
      try {
        void context.close().catch(() => {});
      } catch {
        // Already closed.
      }
    }
    const stream = micStreamRef.current;
    micStreamRef.current = null;
    stopMediaStream(stream);
  }, []);

  const refreshDevices = useCallback(async () => {
    if (!mountedRef.current || typeof navigator.mediaDevices?.enumerateDevices !== 'function') return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      if (!mountedRef.current) return;
      setVideoDevices(buildDeviceOptions(devices, 'videoinput'));
      setAudioDevices(buildDeviceOptions(devices, 'audioinput'));
    } catch {
      // Labels can be hidden before permission is granted; keep the current lists.
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const mediaDevices = navigator.mediaDevices;
    const onDeviceChange = () => {
      void refreshDevices();
    };
    mediaDevices?.addEventListener?.('devicechange', onDeviceChange);
    return () => {
      mountedRef.current = false;
      cameraSessionRef.current += 1;
      micSessionRef.current += 1;
      mediaDevices?.removeEventListener?.('devicechange', onDeviceChange);
      releaseCamera();
      releaseMicrophone();
    };
  }, [refreshDevices, releaseCamera, releaseMicrophone]);

  const stopCamera = useCallback(() => {
    cameraSessionRef.current += 1;
    releaseCamera();
    setCameraOn(false);
    setCameraStarting(false);
    setVideoInfo(null);
  }, [releaseCamera]);

  const stopMicrophone = useCallback(() => {
    micSessionRef.current += 1;
    releaseMicrophone();
    setMicOn(false);
    setMicStarting(false);
    setMicLevel(0);
    setSignalDetected(false);
  }, [releaseMicrophone]);

  const stopAll = useCallback(() => {
    cameraSessionRef.current += 1;
    micSessionRef.current += 1;
    releaseCamera();
    releaseMicrophone();
    setCameraOn(false);
    setCameraStarting(false);
    setCameraError(null);
    setVideoInfo(null);
    setMicOn(false);
    setMicStarting(false);
    setMicError(null);
    setMicLevel(0);
    setSignalDetected(false);
  }, [releaseCamera, releaseMicrophone]);

  const startCamera = async (deviceId?: string) => {
    setCameraError(null);
    if (!capabilities.mounted) return;
    if (!capabilities.secureContext) {
      setCameraError('Camera access needs HTTPS (or localhost). Open this page through a secure address and try again.');
      return;
    }
    if (!capabilities.camera || typeof navigator.mediaDevices?.getUserMedia !== 'function') {
      setCameraError('This browser does not expose camera access (getUserMedia). Try a current version of Chrome, Firefox, Safari or Edge.');
      return;
    }

    const session = cameraSessionRef.current + 1;
    cameraSessionRef.current = session;
    const isCurrent = () => mountedRef.current && session === cameraSessionRef.current;
    releaseCamera();
    setCameraStarting(true);
    setCameraOn(false);
    setVideoInfo(null);
    let stream: MediaStream | null = null;

    try {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: deviceId
            ? { deviceId: { exact: deviceId }, width: { ideal: 1280 } }
            : { width: { ideal: 1280 } },
        });
      } catch (caught) {
        const name = errorName(caught);
        if (deviceId && (name === 'OverconstrainedError' || name === 'NotFoundError')) {
          if (!isCurrent()) return;
          stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
        } else {
          throw caught;
        }
      }
      if (!isCurrent()) {
        stopMediaStream(stream);
        return;
      }
      cameraStreamRef.current = stream;
      const video = cameraVideoRef.current;
      if (video) {
        video.srcObject = stream;
        void video.play().catch(() => {});
      }
      const track = stream.getVideoTracks()[0];
      const settings = track?.getSettings?.() ?? {};
      if (settings.deviceId) setSelectedVideoId(settings.deviceId);
      setVideoInfo({
        label: track?.label?.trim() || 'Camera',
        summary: formatVideoTrackInfo({
          width: settings.width,
          height: settings.height,
          frameRate: settings.frameRate,
        }),
      });
      setCameraOn(true);
      await refreshDevices();
    } catch (caught) {
      if (stream) {
        if (cameraStreamRef.current === stream) cameraStreamRef.current = null;
        stopMediaStream(stream);
        const video = cameraVideoRef.current;
        if (video && video.srcObject === stream) video.srcObject = null;
      }
      if (isCurrent()) {
        setCameraOn(false);
        setVideoInfo(null);
        setCameraError(describeDeviceError(errorName(caught), 'camera'));
      }
    } finally {
      if (isCurrent()) setCameraStarting(false);
    }
  };

  const startMicrophone = async (deviceId?: string) => {
    setMicError(null);
    if (!capabilities.mounted) return;
    if (!capabilities.secureContext) {
      setMicError('Microphone access needs HTTPS (or localhost). Open this page through a secure address and try again.');
      return;
    }
    if (!capabilities.camera || typeof navigator.mediaDevices?.getUserMedia !== 'function') {
      setMicError('This browser does not expose microphone access (getUserMedia). Try a current version of Chrome, Firefox, Safari or Edge.');
      return;
    }
    const AudioCtor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) {
      setMicError('This browser does not support live audio level metering (Web Audio API).');
      return;
    }

    const session = micSessionRef.current + 1;
    micSessionRef.current = session;
    const isCurrent = () => mountedRef.current && session === micSessionRef.current;
    releaseMicrophone();
    setMicStarting(true);
    setMicOn(false);
    setMicLevel(0);
    setSignalDetected(false);
    let stream: MediaStream | null = null;

    try {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: false,
          audio: deviceId ? { deviceId: { exact: deviceId } } : true,
        });
      } catch (caught) {
        const name = errorName(caught);
        if (deviceId && (name === 'OverconstrainedError' || name === 'NotFoundError')) {
          if (!isCurrent()) return;
          stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        } else {
          throw caught;
        }
      }
      if (!isCurrent()) {
        stopMediaStream(stream);
        return;
      }
      micStreamRef.current = stream;
      const context = new AudioCtor();
      audioContextRef.current = context;
      if (context.state === 'suspended') {
        await context.resume().catch(() => {});
        if (!isCurrent()) return;
        if (context.state === 'suspended') {
          releaseMicrophone();
          setMicOn(false);
          setMicError('Could not start audio processing. Check that this site is allowed to use audio, then try again.');
          return;
        }
      }
      const source = context.createMediaStreamSource(stream);
      sourceRef.current = source;
      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.6;
      source.connect(analyser);
      analyserRef.current = analyser;

      const buffer = new Float32Array(analyser.fftSize);
      let lastUpdate = 0;
      const tick = (timestamp: number) => {
        if (!mountedRef.current || session !== micSessionRef.current) return;
        const currentAnalyser = analyserRef.current;
        if (!currentAnalyser) return;
        currentAnalyser.getFloatTimeDomainData(buffer);
        const level = computeAudioLevel(buffer);
        if (lastUpdate === 0 || timestamp - lastUpdate >= 80) {
          lastUpdate = timestamp;
          setMicLevel(level.percent);
          setSignalDetected(level.signalDetected);
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);

      const track = stream.getAudioTracks()[0];
      const settings = track?.getSettings?.() ?? {};
      if (settings.deviceId) setSelectedAudioId(settings.deviceId);
      setMicOn(true);
      await refreshDevices();
    } catch (caught) {
      if (isCurrent()) {
        releaseMicrophone();
        setMicOn(false);
        setMicLevel(0);
        setSignalDetected(false);
        setMicError(describeDeviceError(errorName(caught), 'microphone'));
      } else if (stream && micStreamRef.current !== stream) {
        stopMediaStream(stream);
      }
    } finally {
      if (isCurrent()) setMicStarting(false);
    }
  };

  const handleVideoDeviceChange = (value: string) => {
    setSelectedVideoId(value);
    if (cameraOn) void startCamera(value || undefined);
  };

  const handleAudioDeviceChange = (value: string) => {
    setSelectedAudioId(value);
    if (micOn) void startMicrophone(value || undefined);
  };

  const selectedAudioLabel =
    audioDevices.find((device) => device.value === selectedAudioId)?.label ?? 'Default microphone';

  return (
    <ToolShell
      meta={meta}
      actions={
        <Button
          variant="outline"
          onClick={stopAll}
          disabled={!cameraOn && !micOn && !cameraStarting && !micStarting}
        >
          <Square className="size-4 fill-current" aria-hidden="true" />
          Stop all
        </Button>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <div className="mb-3 flex min-h-8 flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold tracking-wide text-muted-foreground uppercase">Camera</h2>
            <Badge tone={cameraOn ? 'success' : 'neutral'}>
              {cameraOn ? 'Camera live' : cameraStarting ? 'Starting…' : 'Off'}
            </Badge>
          </div>

          <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-xl border border-border bg-slate-950">
            <video
              ref={cameraVideoRef}
              muted
              playsInline
              autoPlay
              className="size-full object-cover"
              aria-label="Webcam preview"
            />
            {!cameraOn ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/90 p-4 text-center text-slate-200">
                {cameraStarting ? (
                  <LoaderCircle className="size-7 animate-spin text-slate-300" aria-hidden="true" />
                ) : (
                  <Camera className="size-7 text-slate-300" aria-hidden="true" />
                )}
                <p className="text-sm font-medium">
                  {cameraStarting ? 'Waiting for camera permission…' : 'Camera preview appears here'}
                </p>
                {!cameraStarting ? (
                  <p className="max-w-xs text-xs leading-relaxed text-slate-400">
                    Video stays on this device and is never uploaded.
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>

          {cameraOn && videoInfo ? (
            <div className="mt-3 space-y-2">
              <div className="flex flex-wrap gap-1.5">
                <Badge tone="info">{videoInfo.summary}</Badge>
              </div>
              <p className="text-xs leading-relaxed break-words text-muted-foreground">{videoInfo.label}</p>
            </div>
          ) : null}

          {videoDevices.length > 0 ? (
            <Field label="Camera device" htmlFor="webcam-mic-camera" className="mt-3">
              <Select
                id="webcam-mic-camera"
                value={selectedVideoId}
                onChange={(event) => handleVideoDeviceChange(event.target.value)}
              >
                <option value="">Default camera</option>
                {videoDevices.map((device) => (
                  <option key={device.value} value={device.value}>
                    {device.label}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}

          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            {cameraOn ? (
              <Button size="wide" variant="outline" className="w-full" onClick={stopCamera}>
                <VideoOff className="size-4" aria-hidden="true" />
                Stop camera
              </Button>
            ) : (
              <Button
                size="wide"
                className="w-full"
                onClick={() => void startCamera(selectedVideoId || undefined)}
                disabled={cameraStarting || !capabilities.mounted}
              >
                {cameraStarting ? (
                  <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Camera className="size-4" aria-hidden="true" />
                )}
                {cameraStarting ? 'Starting…' : 'Test camera'}
              </Button>
            )}
          </div>

          {cameraError ? (
            <p role="alert" className="mt-3 rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive">
              {cameraError}
            </p>
          ) : null}
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <div className="mb-3 flex min-h-8 flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold tracking-wide text-muted-foreground uppercase">Microphone</h2>
            <Badge tone={micOn ? (signalDetected ? 'success' : 'info') : 'neutral'} aria-live="polite">
              {micOn
                ? signalDetected
                  ? 'Signal detected'
                  : 'Listening'
                : micStarting
                  ? 'Starting…'
                  : 'Off'}
            </Badge>
          </div>

          <div className="rounded-xl border border-border bg-muted/40 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium text-foreground">Input level</span>
              <span className="text-sm font-semibold tabular-nums text-foreground">
                {micOn ? `${micLevel}%` : '—'}
              </span>
            </div>
            <div
              role="progressbar"
              aria-label="Microphone level"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={micLevel}
              className="mt-3 h-3 w-full overflow-hidden rounded-full bg-muted"
            >
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-75"
                style={{ width: `${micLevel}%` }}
              />
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs leading-relaxed text-muted-foreground">
                {micOn ? 'Speak or make a sound to move the meter.' : 'Start the microphone to see live input levels.'}
              </p>
              {micOn && signalDetected ? (
                <Badge tone="success">
                  <Volume2 className="size-3.5" aria-hidden="true" />
                  Signal detected
                </Badge>
              ) : null}
            </div>
          </div>

          {audioDevices.length > 0 ? (
            <Field label="Microphone device" htmlFor="webcam-mic-microphone" className="mt-3">
              <Select
                id="webcam-mic-microphone"
                value={selectedAudioId}
                onChange={(event) => handleAudioDeviceChange(event.target.value)}
              >
                <option value="">Default microphone</option>
                {audioDevices.map((device) => (
                  <option key={device.value} value={device.value}>
                    {device.label}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}

          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            {micOn ? (
              <Button size="wide" variant="outline" className="w-full" onClick={stopMicrophone}>
                <MicOff className="size-4" aria-hidden="true" />
                Stop microphone
              </Button>
            ) : (
              <Button
                size="wide"
                className="w-full"
                onClick={() => void startMicrophone(selectedAudioId || undefined)}
                disabled={micStarting || !capabilities.mounted}
              >
                {micStarting ? (
                  <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Mic className="size-4" aria-hidden="true" />
                )}
                {micStarting ? 'Starting…' : 'Test microphone'}
              </Button>
            )}
          </div>

          {micError ? (
            <p role="alert" className="mt-3 rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive">
              {micError}
            </p>
          ) : null}
        </section>

        <p className="rounded-xl border border-border bg-muted/40 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
          Camera and microphone access need HTTPS (or localhost) and permission from your browser. Video and audio stay
          on this device and are never uploaded or recorded.
        </p>
      </div>

      <div className="min-w-0">
        <OutputPanel title="Device status">
          <div className="space-y-3">
            <div className="min-w-0 rounded-xl border border-border bg-background/60 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-foreground">Camera</h3>
                <Badge tone={cameraOn ? 'success' : 'neutral'}>
                  {cameraOn ? 'Live' : cameraStarting ? 'Starting…' : 'Not active'}
                </Badge>
              </div>
              <p className="mt-1 text-xs leading-relaxed break-words text-muted-foreground">
                {cameraOn && videoInfo
                  ? `${videoInfo.label} · ${videoInfo.summary}`
                  : 'Start the camera to check your webcam preview and stream details.'}
              </p>
            </div>

            <div className="min-w-0 rounded-xl border border-border bg-background/60 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-foreground">Microphone</h3>
                <Badge tone={micOn ? (signalDetected ? 'success' : 'info') : 'neutral'}>
                  {micOn ? (signalDetected ? 'Signal detected' : 'Listening') : micStarting ? 'Starting…' : 'Not active'}
                </Badge>
              </div>
              <p className="mt-1 text-xs leading-relaxed break-words text-muted-foreground">
                {micOn
                  ? `${selectedAudioLabel} · ${micLevel}% input level`
                  : 'Start the microphone to watch the live input level meter.'}
              </p>
            </div>

            <p className="text-xs leading-relaxed text-muted-foreground">
              Stop all ends both streams immediately. Leaving this page also releases the camera and microphone.
            </p>
          </div>
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
