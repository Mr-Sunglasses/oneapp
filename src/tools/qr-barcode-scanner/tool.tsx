'use client';

import { Camera, CameraOff, ExternalLink, Flashlight, ImagePlus, LoaderCircle, ScanLine } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import meta from './meta';
import { BARCODE_FORMATS, formatBarcodeLabel, isProbablyUrl, mergeScanResults, type ScanResult } from './logic';
import { useCapabilities } from '@/lib/client/hooks';
import { useShell } from '@/components/shell/ShellContext';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { FileDropzone } from '@/components/tool/FileDropzone';
import { CopyButton } from '@/components/tool/CopyButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

const DETECT_INTERVAL_MS = 200;

type DetectorLike = {
  detect(source: ImageBitmapSource | HTMLVideoElement): Promise<Array<{ rawValue: string; format: string }>>;
};

async function createDetector(wasmBase: string): Promise<DetectorLike> {
  const native = (window as unknown as { BarcodeDetector?: new (options?: { formats?: string[] }) => DetectorLike }).BarcodeDetector;
  if (native) {
    try {
      const supported = await (native as unknown as { getSupportedFormats?: () => Promise<string[]> }).getSupportedFormats?.();
      const formats = supported ? BARCODE_FORMATS.filter((format) => supported.includes(format)) : [...BARCODE_FORMATS];
      return new native({ formats });
    } catch {
      // Fall through to the WASM ponyfill.
    }
  }
  const { BarcodeDetector, prepareZXingModule } = await import('barcode-detector/ponyfill');
  // Self-hosted WASM: the library otherwise fetches zxing_reader.wasm from a CDN,
  // which our connect-src 'self' policy blocks and which would break offline use.
  prepareZXingModule({
    overrides: {
      locateFile: (path, prefix) => (path.endsWith('.wasm') ? `${wasmBase}/zxing_reader.wasm` : prefix + path),
    },
  });
  return new BarcodeDetector({ formats: [...BARCODE_FORMATS] }) as unknown as DetectorLike;
}

export default function QrBarcodeScannerTool() {
  const capabilities = useCapabilities();
  const { config } = useShell();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectorRef = useRef<DetectorLike | null>(null);
  const scanningRef = useRef(false);
  const busyRef = useRef(false);
  const mountedRef = useRef(true);
  const sessionRef = useRef(0);
  const lastDetectRef = useRef(0);
  const frameHandleRef = useRef<{ video: HTMLVideoElement; handle: number } | null>(null);
  const timeoutRef = useRef<number | null>(null);
  const [results, setResults] = useState<ScanResult[]>([]);
  const [cameraOn, setCameraOn] = useState(false);
  const [starting, setStarting] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const [torchAvailable, setTorchAvailable] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const getDetector = useCallback(async () => {
    if (!detectorRef.current) detectorRef.current = await createDetector(`${config.basePath}/wasm`);
    return detectorRef.current;
  }, [config.basePath]);

  const addIncoming = useCallback((incoming: ScanResult[]) => {
    if (incoming.length === 0) return;
    setResults((current) => mergeScanResults(current, incoming));
  }, []);

  const cancelScheduledScan = useCallback(() => {
    const scheduled = frameHandleRef.current;
    if (scheduled) {
      (
        scheduled.video as HTMLVideoElement & { cancelVideoFrameCallback?: (handle: number) => void }
      ).cancelVideoFrameCallback?.call(scheduled.video, scheduled.handle);
      frameHandleRef.current = null;
    }
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  const stopCamera = useCallback(() => {
    sessionRef.current += 1;
    scanningRef.current = false;
    cancelScheduledScan();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    if (mountedRef.current) {
      setCameraOn(false);
      setTorchAvailable(false);
      setTorchOn(false);
      setStarting(false);
    }
  }, [cancelScheduledScan]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopCamera();
    };
  }, [stopCamera]);

  async function scanLoop(session: number): Promise<void> {
    const isActive = () => mountedRef.current && session === sessionRef.current && scanningRef.current;
    if (!isActive()) return;
    const video = videoRef.current;
    const detector = detectorRef.current;
    const now = Date.now();
    if (video && detector && video.readyState >= 2 && !busyRef.current && now - lastDetectRef.current >= DETECT_INTERVAL_MS) {
      busyRef.current = true;
      lastDetectRef.current = now;
      try {
        const found = await detector.detect(video);
        if (!isActive()) return;
        if (found.length > 0) {
          addIncoming(found.map((item) => ({ rawValue: item.rawValue, format: item.format })));
        }
      } catch {
        // A frame can fail while the camera is warming up; keep scanning.
      } finally {
        busyRef.current = false;
      }
    }
    if (!isActive() || !video) return;
    if (typeof video.requestVideoFrameCallback === 'function') {
      const handle = video.requestVideoFrameCallback(() => {
        frameHandleRef.current = null;
        void scanLoop(session);
      });
      frameHandleRef.current = { video, handle };
    } else {
      timeoutRef.current = window.setTimeout(() => {
        timeoutRef.current = null;
        void scanLoop(session);
      }, 180);
    }
  }

  const startCamera = async () => {
    setError(null);
    if (!capabilities.secureContext || !capabilities.camera) {
      setError('Camera access needs HTTPS and a browser with getUserMedia. You can still scan an image.');
      return;
    }
    const session = sessionRef.current + 1;
    sessionRef.current = session;
    const isCurrent = () => mountedRef.current && session === sessionRef.current;
    setStarting(true);
    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      if (!isCurrent()) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      await getDetector();
      if (!isCurrent()) {
        if (streamRef.current === stream) streamRef.current = null;
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const video = videoRef.current;
      if (!video) throw new Error('Video element missing');
      video.srcObject = stream;
      await video.play();
      if (!isCurrent()) {
        if (video.srcObject === stream) video.srcObject = null;
        if (streamRef.current === stream) streamRef.current = null;
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const track = stream.getVideoTracks()[0];
      const caps = track?.getCapabilities?.() as MediaTrackCapabilities & { torch?: boolean };
      setTorchAvailable(Boolean(caps?.torch));
      setTorchOn(false);
      setCameraOn(true);
      lastDetectRef.current = 0;
      scanningRef.current = true;
      void scanLoop(session);
    } catch (caught) {
      if (stream) {
        if (streamRef.current === stream) streamRef.current = null;
        stream.getTracks().forEach((track) => track.stop());
        const video = videoRef.current;
        if (video && video.srcObject === stream) video.srcObject = null;
      }
      if (isCurrent()) {
        scanningRef.current = false;
        cancelScheduledScan();
        setCameraOn(false);
        setTorchAvailable(false);
        setTorchOn(false);
        const name = caught instanceof DOMException ? caught.name : '';
        setError(
          name === 'NotAllowedError'
            ? 'Camera permission was denied. Allow it in the browser settings, or scan an image instead.'
            : name === 'NotFoundError'
              ? 'No camera was found on this device. Scan an image instead.'
              : 'Could not start the camera. Try an image instead.',
        );
      }
    } finally {
      if (isCurrent()) setStarting(false);
    }
  };

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({ advanced: [{ torch: next }] } as unknown as MediaTrackConstraints);
      setTorchOn(next);
    } catch {
      setError('This camera did not accept the torch setting.');
    }
  };

  const scanFiles = useCallback(
    async (files: File[]) => {
      const image = files.find((file) => file.type.startsWith('image/'));
      if (!image) {
        setError('Choose an image file (PNG, JPEG, WebP, GIF or AVIF).');
        return;
      }
      setError(null);
      setImageBusy(true);
      try {
        const detector = await getDetector();
        const bitmap = await createImageBitmap(image);
        try {
          const found = await detector.detect(bitmap);
          if (found.length === 0) {
            setError('No QR code or barcode was found in that image. Try a sharper, closer crop.');
          } else {
            addIncoming(found.map((item) => ({ rawValue: item.rawValue, format: item.format })));
          }
        } finally {
          bitmap.close();
        }
      } catch {
        setError('That image could not be read. Try a PNG or JPEG photo.');
      } finally {
        setImageBusy(false);
      }
    },
    [addIncoming, getDetector],
  );

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const files = Array.from(event.clipboardData?.files ?? []).filter((file) => file.type.startsWith('image/'));
      if (files.length > 0) {
        event.preventDefault();
        void scanFiles(files);
      }
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [scanFiles]);

  const combinedText = results.map((item) => item.rawValue).join('\n');

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={combinedText} label="Copy" />
          <ShareButton title="Scanned code" text={combinedText} label="Share" />
          <Button variant="outline" onClick={() => setResults([])} disabled={results.length === 0}>
            Clear
          </Button>
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Camera</h2>
          <div className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-xl border border-border bg-slate-950">
            <video ref={videoRef} playsInline muted className="size-full object-cover" aria-label="Camera preview" />
            {!cameraOn ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/85 p-4 text-center text-slate-200">
                <ScanLine className="size-8 text-slate-300" aria-hidden="true" />
                <p className="text-sm font-medium">Point the rear camera at a QR code or barcode</p>
                <p className="max-w-xs text-xs text-slate-400">Codes are recognised on this device. Nothing is uploaded.</p>
              </div>
            ) : (
              <div className="pointer-events-none absolute inset-6 rounded-xl border-2 border-white/70 shadow-[0_0_0_999px_rgba(2,6,23,0.28)]" aria-hidden="true" />
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {cameraOn ? (
              <Button variant="outline" onClick={stopCamera}>
                <CameraOff className="size-4" aria-hidden="true" />
                Stop camera
              </Button>
            ) : (
              <Button onClick={() => void startCamera()} disabled={starting || !capabilities.mounted}>
                {starting ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Camera className="size-4" aria-hidden="true" />}
                {starting ? 'Starting…' : 'Start camera'}
              </Button>
            )}
            {cameraOn && torchAvailable ? (
              <Button variant={torchOn ? 'default' : 'outline'} onClick={() => void toggleTorch()} aria-pressed={torchOn}>
                <Flashlight className="size-4" aria-hidden="true" />
                Torch
              </Button>
            ) : null}
          </div>
          {!capabilities.mounted ? null : !capabilities.secureContext ? (
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">Camera scanning needs HTTPS. Image scanning works without it.</p>
          ) : null}
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Image or paste</h2>
          <FileDropzone
            accept="image/*"
            onFiles={(files) => void scanFiles(files)}
            title={imageBusy ? 'Scanning image…' : 'Choose an image or take a photo'}
            hint="Or copy an image and press Ctrl/⌘+V anywhere on this page. Drag and drop works on desktop too."
            icon={imageBusy ? <LoaderCircle className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}
            compact
          />
          {error ? (
            <p role="alert" className="mt-3 rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title={results.length > 0 ? `Results (${results.length})` : 'Results'}
          actions={results.length > 0 ? <CopyButton value={combinedText} iconOnly label="Copy all results" variant="ghost" /> : null}
        >
          {results.length === 0 ? (
            <EmptyState>Scanned codes appear here. Start the camera, choose an image, or paste a screenshot.</EmptyState>
          ) : (
            <ul className="space-y-2">
              {results.map((result, index) => (
                <li key={`${result.format}-${result.rawValue}`} className="rounded-xl border border-border bg-background/60 p-3">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <Badge tone="primary">{formatBarcodeLabel(result.format)}</Badge>
                    <span className="text-xs text-muted-foreground">#{index + 1}</span>
                  </div>
                  <p className="text-sm leading-relaxed font-medium break-all text-foreground">{result.rawValue}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <CopyButton value={result.rawValue} label="Copy" variant="outline" />
                    {isProbablyUrl(result.rawValue) ? (
                      <a
                        href={result.rawValue}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring outline-none"
                      >
                        <ExternalLink className="size-4" aria-hidden="true" />
                        Open link
                      </a>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
