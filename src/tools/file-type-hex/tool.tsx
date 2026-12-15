'use client';

import { FileSearch, LoaderCircle, TriangleAlert } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import meta from './meta';
import {
  detectFileType,
  formatHexDump,
  formatHexRowsText,
  formatPlainHex,
  HEX_PREVIEW_BYTES,
  previewLength,
  summarizeFileType,
  validateHexFile,
  type TypeSummary,
} from './logic';
import { formatBytes } from '@/lib/utils';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { FileDropzone } from '@/components/tool/FileDropzone';
import { CopyButton } from '@/components/tool/CopyButton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

type Analysis = {
  file: File;
  bytes: Uint8Array<ArrayBuffer>;
  totalSize: number;
  truncated: boolean;
  summary: TypeSummary;
};

const PREVIEW_KB = HEX_PREVIEW_BYTES / 1024;
const INITIAL_VISIBLE_ROWS = 256;
const VISIBLE_ROW_CHUNK = 256;

export default function FileTypeHexTool() {
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [visibleRowCount, setVisibleRowCount] = useState(INITIAL_VISIBLE_ROWS);
  const selectionRef = useRef(0);

  const onFiles = async (files: File[]) => {
    const next = files[0];
    if (!next) return;
    const seq = ++selectionRef.current;
    setError(null);
    setAnalysis(null);
    setBusy(true);
    try {
      const check = validateHexFile(next);
      if (!check.ok) {
        setError(check.error);
        return;
      }
      const buffer = await next.slice(0, previewLength(next.size)).arrayBuffer();
      if (seq !== selectionRef.current) return;
      const bytes = new Uint8Array(buffer);
      const detected = await detectFileType(bytes);
      if (seq !== selectionRef.current) return;
      setAnalysis({
        file: next,
        bytes,
        totalSize: next.size,
        truncated: check.truncated,
        summary: summarizeFileType(bytes, detected),
      });
      setVisibleRowCount(INITIAL_VISIBLE_ROWS);
    } catch {
      if (seq !== selectionRef.current) return;
      setError('Could not read that file. It may have been moved or be inaccessible.');
    } finally {
      if (seq === selectionRef.current) setBusy(false);
    }
  };

  const rows = useMemo(() => (analysis ? formatHexDump(analysis.bytes) : []), [analysis]);
  const visibleRows = useMemo(() => rows.slice(0, visibleRowCount), [rows, visibleRowCount]);
  const hasMoreRows = rows.length > visibleRows.length;
  const rawHex = useMemo(() => (analysis ? formatPlainHex(analysis.bytes) : ''), [analysis]);
  const dumpText = useMemo(() => formatHexRowsText(rows), [rows]);

  return (
    <ToolShell meta={meta}>
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">File</h2>
          <FileDropzone
            onFiles={(files) => void onFiles(files)}
            title={analysis ? 'Choose a different file' : 'Choose a file'}
            hint="Any file up to 50 MB. The first 64 KB is identified and shown as hex. Nothing is uploaded."
            icon={<FileSearch className="size-5" />}
            compact
          />
          {analysis ? (
            <p className="mt-3 flex min-w-0 items-center gap-2 rounded-xl border border-border bg-background/60 px-3 py-2 text-sm">
              <FileSearch className="size-4 shrink-0 text-primary" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate font-semibold" title={analysis.file.name}>{analysis.file.name}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{formatBytes(analysis.totalSize)}</span>
            </p>
          ) : null}
          {busy ? (
            <p role="status" className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              Reading and identifying the file…
            </p>
          ) : null}
          {error ? (
            <p role="alert" className="mt-3 rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </section>

        {analysis ? (
          <>
            <section className="rounded-xl border border-border bg-card p-4">
              <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">File info</h2>
              <dl className="grid min-w-0 gap-2 text-sm sm:grid-cols-2">
                <div className="min-w-0 rounded-xl border border-border bg-background/60 px-3 py-2">
                  <dt className="text-xs text-muted-foreground">Detected type</dt>
                  <dd className="font-semibold">{analysis.summary.label}</dd>
                </div>
                <div className="min-w-0 rounded-xl border border-border bg-background/60 px-3 py-2">
                  <dt className="text-xs text-muted-foreground">Extension</dt>
                  <dd className="font-semibold break-all">{analysis.summary.ext ?? '—'}</dd>
                </div>
                <div className="min-w-0 rounded-xl border border-border bg-background/60 px-3 py-2">
                  <dt className="text-xs text-muted-foreground">MIME type</dt>
                  <dd className="font-semibold break-all">{analysis.summary.mime ?? '—'}</dd>
                </div>
                <div className="min-w-0 rounded-xl border border-border bg-background/60 px-3 py-2">
                  <dt className="text-xs text-muted-foreground">File size</dt>
                  <dd className="font-semibold">{formatBytes(analysis.totalSize)}</dd>
                </div>
              </dl>
              <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{analysis.summary.note}</p>
              {analysis.truncated ? (
                <p
                  role="status"
                  className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200"
                >
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  Showing the first {PREVIEW_KB} KB of {formatBytes(analysis.totalSize)}. Type detection also uses only
                  this preview.
                </p>
              ) : null}
            </section>
          </>
        ) : null}
      </div>

      <div className="min-w-0">
        <OutputPanel title="Hex viewer" actions={analysis ? <Badge tone="success">Ready</Badge> : null}>
          {analysis ? (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <CopyButton value={rawHex} label="Copy hex" disabled={rawHex.length === 0} />
                <CopyButton value={dumpText} label="Copy dump" disabled={dumpText.length === 0} />
              </div>
              {rows.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border px-3 py-6 text-center text-sm text-muted-foreground">
                  Empty file — no bytes to display.
                </p>
              ) : (
                <div
                  role="region"
                  aria-label="Hex dump"
                  tabIndex={0}
                  className="max-h-[30rem] overflow-auto rounded-xl border border-border bg-background/60 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  <table className="w-full min-w-[36rem] border-collapse font-mono text-xs">
                    <caption className="sr-only">
                      Hex dump of the first {formatBytes(analysis.bytes.byteLength)}
                    </caption>
                    <thead className="sticky top-0 bg-card text-left text-muted-foreground">
                      <tr>
                        <th scope="col" className="border-b border-border px-3 py-2 font-semibold">Offset</th>
                        <th scope="col" className="border-b border-border px-3 py-2 font-semibold">Hex</th>
                        <th scope="col" className="border-b border-border px-3 py-2 font-semibold">ASCII</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleRows.map((row) => (
                        <tr key={row.offset} className="align-top">
                          <th
                            scope="row"
                            className="border-b border-border/50 px-3 py-1 text-left font-normal whitespace-nowrap text-muted-foreground"
                          >
                            {row.offsetLabel}
                          </th>
                          <td className="border-b border-border/50 px-3 py-1 whitespace-pre text-foreground">{row.hex}</td>
                          <td className="border-b border-border/50 px-3 py-1 whitespace-pre text-foreground">{row.ascii}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {hasMoreRows ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">
                    Showing the first {visibleRows.length} of {rows.length} rows.
                  </p>
                  <Button variant="secondary" onClick={() => setVisibleRowCount((current) => current + VISIBLE_ROW_CHUNK)}>
                    Show more ({Math.min(VISIBLE_ROW_CHUNK, rows.length - visibleRows.length)} more)
                  </Button>
                </div>
              ) : null}
              <p className="text-xs text-muted-foreground">
                Showing {formatBytes(analysis.bytes.byteLength)}
                {analysis.truncated ? ` of ${formatBytes(analysis.totalSize)}` : ''} · {rows.length}{' '}
                {rows.length === 1 ? 'row' : 'rows'}
              </p>
            </div>
          ) : (
            <EmptyState>
              Choose a file to identify its type from its magic bytes and inspect the first 64 KB as a hex and ASCII
              dump.
            </EmptyState>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
