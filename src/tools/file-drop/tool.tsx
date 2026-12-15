'use client';

import { FileText, LoaderCircle, Trash2, TriangleAlert, Upload } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import meta from './meta';
import {
  FILE_DROP_EXPIRY_OPTIONS,
  fileDropApiError,
  type FileDropExpiryHours,
} from './logic';
import { formatBytes } from '@/lib/utils';
import { useShell } from '@/components/shell/ShellContext';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { FileDropzone } from '@/components/tool/FileDropzone';
import { CopyButton } from '@/components/tool/CopyButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Field } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

type UploadResult = {
  shareUrl: string;
  filename: string;
  size: number;
  expiresAt: number;
};

async function readJson(response: Response): Promise<Record<string, unknown> | null> {
  try {
    const data: unknown = await response.json();
    return data && typeof data === 'object' && !Array.isArray(data) ? (data as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function formatDateTime(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '';
  return new Date(value).toLocaleString();
}

export default function FileDropTool() {
  const { config } = useShell();
  const [file, setFile] = useState<File | null>(null);
  const [expiryHours, setExpiryHours] = useState<FileDropExpiryHours>(24);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<UploadResult | null>(null);

  const chooseFiles = (files: File[]) => {
    const next = files[0];
    if (!next) return;
    setFile(next);
    setError('');
    setResult(null);
  };

  const upload = async () => {
    if (!file || busy) return;
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('expiryHours', String(expiryHours));
      const response = await fetch(`${config.basePath}/api/file-drop/upload`, {
        method: 'POST',
        body: form,
      });
      const data = await readJson(response);
      if (!response.ok) {
        const serverError = typeof data?.error === 'string' ? data.error : undefined;
        setError(fileDropApiError(response.status, serverError));
        return;
      }
      if (
        !data ||
        data.ok !== true ||
        typeof data.id !== 'string' ||
        typeof data.url !== 'string' ||
        typeof data.filename !== 'string' ||
        typeof data.size !== 'number' ||
        typeof data.expiresAt !== 'number'
      ) {
        setError(typeof data?.error === 'string' ? data.error : 'Could not upload the file. Try again shortly.');
        return;
      }
      const shareUrl = `${window.location.origin}${data.url.startsWith('/') ? data.url : `/${data.url}`}`;
      setResult({
        shareUrl,
        filename: data.filename,
        size: data.size,
        expiresAt: data.expiresAt,
      });
      setFile(null);
    } catch {
      setError('Could not reach the OneApp server. File uploads need a connection.');
    } finally {
      setBusy(false);
    }
  };

  let actions: ReactNode = null;
  if (result) {
    actions = (
      <>
        <CopyButton value={result.shareUrl} label="Copy link" />
        <ShareButton title="File download link" text={result.shareUrl} label="Share link" />
      </>
    );
  }

  return (
    <ToolShell meta={meta} actions={actions}>
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Upload a file</h2>
          <FileDropzone
            onFiles={chooseFiles}
            title="Choose one file to upload"
            hint="Expires automatically. The server enforces its configured size limit."
            icon={<Upload className="size-5" />}
            compact
          />

          {file ? (
            <div className="mt-3 flex min-w-0 items-center gap-2 rounded-xl border border-border bg-background/60 p-2">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <FileText className="size-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold" title={file.name}>
                  {file.name || 'file'}
                </span>
                <span className="text-xs text-muted-foreground">{formatBytes(file.size)}</span>
              </span>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => {
                  setFile(null);
                  setError('');
                }}
                disabled={busy}
                aria-label="Remove selected file"
                className="text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </Button>
            </div>
          ) : null}

          <div className="mt-3">
            <Field label="Expires after" htmlFor="file-drop-expiry">
              <Select
                id="file-drop-expiry"
                value={String(expiryHours)}
                onChange={(event) => {
                  const next = Number(event.target.value);
                  if (FILE_DROP_EXPIRY_OPTIONS.some((option) => option.hours === next)) {
                    setExpiryHours(next as FileDropExpiryHours);
                  }
                }}
                disabled={busy}
              >
                {FILE_DROP_EXPIRY_OPTIONS.map((option) => (
                  <option key={option.hours} value={String(option.hours)}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <Button size="wide" className="mt-4 w-full" onClick={() => void upload()} disabled={!file || busy}>
            {busy ? (
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Upload className="size-4" aria-hidden="true" />
            )}
            {busy ? 'Uploading…' : 'Upload file'}
          </Button>
          {error ? (
            <div
              role="alert"
              className="mt-3 flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/8 p-3 text-sm text-destructive"
            >
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span className="break-words">{error}</span>
            </div>
          ) : null}
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            Files are uploaded unencrypted and stored on this server. Anyone with the download link can fetch the file
            until it expires, after which it is deleted automatically.
          </p>
          {!config.serverTools ? (
            <p className="mt-2 text-center text-xs text-muted-foreground">Server tools are turned off on this instance.</p>
          ) : null}
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title="Download link"
          actions={result ? <Badge tone="success">Uploaded</Badge> : null}
        >
          {result ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-primary/30 bg-primary/8 p-3">
                <p className="text-xs font-semibold text-muted-foreground uppercase">Download link</p>
                <p className="mt-1 font-mono text-sm leading-relaxed break-all text-foreground">{result.shareUrl}</p>
              </div>
              <div className="rounded-xl border border-border bg-background/60 p-3 text-sm">
                <p className="truncate font-semibold text-foreground" title={result.filename}>
                  {result.filename}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {formatBytes(result.size)} · Expires {formatDateTime(result.expiresAt)}
                </p>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Anyone with this link can download the file until it expires. The file is not encrypted.
              </p>
            </div>
          ) : (
            <EmptyState>Choose one file, pick when it should expire, then press Upload file. The download link appears here.</EmptyState>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
