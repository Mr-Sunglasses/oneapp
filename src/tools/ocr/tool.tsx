'use client';

import { LoaderCircle, ScanText, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import meta from './meta';
import {
  confidenceInfo,
  formatOcrText,
  ocrErrorMessage,
  ocrOutputName,
  ocrStats,
  ocrStatusLabel,
  OCR_MODEL_NOTE,
  progressToPercent,
  validateOcrFile,
} from './logic';
import { formatBytes } from '@/lib/utils';
import { useShell } from '@/components/shell/ShellContext';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { FileDropzone } from '@/components/tool/FileDropzone';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';

type OcrWorker = {
  recognize(image: File): Promise<{ data: { text: string; confidence: number } }>;
  terminate(): Promise<unknown>;
};

type OcrResult = { text: string; confidence: number | null };

export default function OcrTool() {
  const { config } = useShell();
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [result, setResult] = useState<OcrResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const requestRef = useRef(0);
  const workerRef = useRef<OcrWorker | null>(null);

  const stopCurrent = useCallback(() => {
    requestRef.current += 1;
    const active = workerRef.current;
    workerRef.current = null;
    if (active) {
      active.terminate().catch(() => {
        // The worker may already be gone after a cancel or unmount.
      });
    }
    setBusy(false);
    setProgress(0);
    setStatus('');
  }, []);

  useEffect(() => {
    return () => {
      requestRef.current += 1;
      const active = workerRef.current;
      workerRef.current = null;
      if (active) {
        active.terminate().catch(() => {
          // Unmount cleanup: nothing left to report.
        });
      }
    };
  }, []);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const chooseFiles = useCallback(
    (files: File[]) => {
      const next = files[0];
      if (!next) return;
      stopCurrent();
      const check = validateOcrFile(next);
      if (!check.ok) {
        setFile(null);
        setResult(null);
        setError(check.error);
        setWarning(null);
        return;
      }
      setFile(next);
      setResult(null);
      setError(null);
      setWarning(check.warning ?? null);
    },
    [stopCurrent],
  );

  const removeFile = () => {
    stopCurrent();
    setFile(null);
    setResult(null);
    setError(null);
    setWarning(null);
  };

  const extractText = async () => {
    if (!file || busy) return;
    const request = ++requestRef.current;
    setBusy(true);
    setError(null);
    setResult(null);
    setProgress(0);
    setStatus('Loading OCR engine…');
    let worker: OcrWorker | null = null;
    try {
      const { createWorker } = await import('tesseract.js');
      if (request !== requestRef.current) return;
      const created = await createWorker('eng', 1, {
        workerPath: `${config.basePath}/ocr/worker.min.js`,
        corePath: `${config.basePath}/ocr/core`,
        langPath: `${config.basePath}/ocr`,
        workerBlobURL: false,
        logger: (message) => {
          if (request !== requestRef.current) return;
          if (message.status === 'recognizing text' && typeof message.progress === 'number') {
            setProgress(progressToPercent(message.progress));
            setStatus('Reading text…');
          } else if (typeof message.status === 'string' && message.status.length > 0) {
            setStatus(ocrStatusLabel(message.status));
          }
        },
      });
      if (request !== requestRef.current) {
        await created.terminate().catch(() => undefined);
        return;
      }
      worker = created;
      workerRef.current = created;
      setStatus('Reading text…');
      const { data } = await created.recognize(file);
      if (request !== requestRef.current) return;
      setProgress(100);
      setResult({
        text: formatOcrText(data.text),
        confidence:
          typeof data.confidence === 'number' && Number.isFinite(data.confidence) ? data.confidence : null,
      });
    } catch (caught) {
      if (request !== requestRef.current) return;
      setResult(null);
      setError(ocrErrorMessage(caught));
    } finally {
      if (worker) {
        if (workerRef.current === worker) workerRef.current = null;
        await worker.terminate().catch(() => undefined);
      }
      if (request === requestRef.current) setBusy(false);
    }
  };

  const outputName = useMemo(() => (file ? ocrOutputName(file.name) : 'extracted-text.txt'), [file]);
  const confidence = result ? confidenceInfo(result.confidence) : null;
  const stats = result ? ocrStats(result.text) : null;
  const hasText = Boolean(result?.text);

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={result?.text ?? ''} label="Copy" />
          <DownloadButton
            data={result?.text || null}
            filename={outputName}
            mime="text/plain;charset=utf-8"
            label="TXT"
          />
          <ShareButton
            title="Extracted text"
            text={result?.text || undefined}
            filename={outputName}
            label="Share"
          />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Image</h2>
          <FileDropzone
            accept="image/*"
            onFiles={chooseFiles}
            title={file ? file.name : 'Choose an image'}
            hint={
              file
                ? `${formatBytes(file.size)} · choose another to replace it`
                : 'PNG, JPEG, WebP or BMP photos and screenshots. Up to 25 MB. Everything runs on this device.'
            }
            icon={<ScanText className="size-5" />}
          />
          {file ? (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <p className="min-w-0 truncate text-xs text-muted-foreground">
                {file.name} · {formatBytes(file.size)}
              </p>
              <Button variant="ghost" onClick={removeFile}>
                Remove image
              </Button>
            </div>
          ) : null}
          {previewUrl ? (
            <div className="mt-3 overflow-hidden rounded-xl border border-border bg-muted/40 p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt="Selected image preview"
                className="mx-auto max-h-48 w-auto max-w-full rounded-lg object-contain"
              />
            </div>
          ) : null}
          {warning ? (
            <p
              role="status"
              className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200"
            >
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {warning}
            </p>
          ) : null}

          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{OCR_MODEL_NOTE}</p>
          <Button className="mt-3 w-full" size="wide" onClick={() => void extractText()} disabled={!file || busy}>
            {busy ? (
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <ScanText className="size-4" aria-hidden="true" />
            )}
            {busy ? `Extracting… ${progress}%` : 'Extract text'}
          </Button>
          {busy ? (
            <Button variant="secondary" className="mt-2 w-full" onClick={stopCurrent}>
              Cancel
            </Button>
          ) : null}
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title="Extracted text"
          actions={
            result && confidence ? (
              <>
                <Badge tone={confidence.tone}>{confidence.label}</Badge>
                {stats ? (
                  <span className="text-xs text-muted-foreground">
                    {stats.characters} characters · {stats.words} words
                  </span>
                ) : null}
              </>
            ) : null
          }
        >
          {error ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              {error}
            </div>
          ) : busy ? (
            <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
              <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
              <p role="status">{status || 'Preparing OCR engine…'}</p>
              <div
                className="h-2 w-full max-w-56 overflow-hidden rounded-full bg-muted"
                role="progressbar"
                aria-label="OCR progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progress}
              >
                <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${progress}%` }} />
              </div>
              <span className="text-xs tabular-nums">{progress}%</span>
              <p className="max-w-sm text-center text-xs leading-relaxed">
                The English model loads on the first run and is cached for next time.
              </p>
            </div>
          ) : !file ? (
            <EmptyState>Choose an image on the left, then press Extract text to read the words in it.</EmptyState>
          ) : !result ? (
            <EmptyState>Press Extract text on the left. The recognised words appear here as editable text.</EmptyState>
          ) : (
            <div className="space-y-3">
              {hasText ? (
                <Textarea
                  readOnly
                  rows={10}
                  value={result.text}
                  aria-label="Extracted text"
                  className="min-h-56 font-mono text-sm"
                />
              ) : (
                <div
                  role="status"
                  className="rounded-xl border border-dashed border-border p-4 text-sm leading-relaxed text-muted-foreground"
                >
                  No readable text was found in this image. Try a sharper, straight-on photo with good lighting and
                  strong contrast.
                </div>
              )}
              <p className="text-xs leading-relaxed text-muted-foreground">
                Check names, numbers and punctuation before relying on the text.
              </p>
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
