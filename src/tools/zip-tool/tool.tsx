'use client';

import {
  Archive,
  ArrowDown,
  ArrowUp,
  Download,
  FileArchive,
  LoaderCircle,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import meta from './meta';
import {
  addZipItems,
  COMPRESSION_LEVELS,
  createZipArchive,
  DEFAULT_ARCHIVE_NAME,
  DEFAULT_COMPRESSION_LEVEL,
  extractZipArchive,
  FILE_KIND_LABELS,
  guessFileKind,
  guessMimeType,
  moveZipItem,
  removeZipItem,
  totalZipBytes,
  validateZipArchive,
  type ArchiveEntryInfo,
  type ArchiveEntryInput,
  type CompressionLevel,
  type ExtractedZipFile,
  type ZipItem,
} from './logic';
import { downloadBlob } from '@/lib/client/share';
import { formatBytes } from '@/lib/utils';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { FileDropzone } from '@/components/tool/FileDropzone';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Segmented } from '@/components/ui/segmented';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Field } from '@/components/ui/label';

type Mode = 'create' | 'extract';
type StoredItem = ZipItem & { file: File };

type ArchiveResult = {
  blob: Blob;
  name: string;
  size: number;
  entries: ArchiveEntryInfo[];
};

type ExtractResult = {
  files: ExtractedZipFile[];
  totalBytes: number;
  directories: number;
};

let itemSequence = 0;

export default function ZipToolTool() {
  const [mode, setMode] = useState<Mode>('create');

  const [items, setItems] = useState<StoredItem[]>([]);
  const [level, setLevel] = useState<CompressionLevel>(DEFAULT_COMPRESSION_LEVEL);
  const [createErrors, setCreateErrors] = useState<string[]>([]);
  const [createWarnings, setCreateWarnings] = useState<string[]>([]);
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [archiveResult, setArchiveResult] = useState<ArchiveResult | null>(null);
  const [renamedEntries, setRenamedEntries] = useState<Array<{ from: string; to: string }>>([]);

  const [zipFile, setZipFile] = useState<File | null>(null);
  const [extractFileError, setExtractFileError] = useState<string | null>(null);
  const [extractWarning, setExtractWarning] = useState<string | null>(null);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [extractResult, setExtractResult] = useState<ExtractResult | null>(null);

  const filesMapRef = useRef(new Map<string, File>());
  const requestRef = useRef(0);

  useEffect(() => {
    const filesMap = filesMapRef.current;
    return () => {
      requestRef.current += 1;
      filesMap.clear();
    };
  }, []);

  const switchMode = (next: Mode) => {
    if (next === mode) return;
    requestRef.current += 1;
    setCreating(false);
    setExtracting(false);
    setMode(next);
    setCreateError(null);
    setExtractError(null);
  };

  const onCreateFiles = (files: File[]) => {
    if (files.length === 0) return;
    requestRef.current += 1;
    setCreating(false);
    setCreateError(null);
    setArchiveResult(null);
    setRenamedEntries([]);

    const incoming = files.map((file) => {
      itemSequence += 1;
      const id = `zip-${Date.now()}-${itemSequence}`;
      filesMapRef.current.set(id, file);
      return { id, file };
    });
    const merged = addZipItems(items, incoming);
    const keptIds = new Set(merged.items.map((item) => item.id));
    for (const id of [...filesMapRef.current.keys()]) {
      if (incoming.some((entry) => entry.id === id) && !keptIds.has(id)) filesMapRef.current.delete(id);
    }
    setItems(
      merged.items
        .map((item) => ({ ...item, file: filesMapRef.current.get(item.id)! }))
        .filter((item) => item.file),
    );
    setCreateErrors(merged.errors);
    setCreateWarnings(merged.warnings);
  };

  const removeItem = (id: string) => {
    filesMapRef.current.delete(id);
    setItems((current) => removeZipItem(current, id));
    setArchiveResult(null);
    setRenamedEntries([]);
    setCreateError(null);
  };

  const moveItem = (id: string, direction: -1 | 1) => {
    setItems((current) => moveZipItem(current, id, direction));
    setArchiveResult(null);
    setRenamedEntries([]);
    setCreateError(null);
  };

  const buildArchive = async () => {
    if (items.length === 0 || creating) return;
    const requestId = ++requestRef.current;
    setCreating(true);
    setCreateError(null);
    setArchiveResult(null);
    setRenamedEntries([]);
    try {
      const entries: ArchiveEntryInput[] = [];
      for (const item of items) {
        const file = filesMapRef.current.get(item.id);
        if (!file) throw new Error('Missing file');
        entries.push({ name: item.name, data: new Uint8Array(await file.arrayBuffer()) });
        if (requestId !== requestRef.current) return;
      }
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 0);
      });
      if (requestId !== requestRef.current) return;
      const built = createZipArchive(entries, level);
      const blob = new Blob([built.bytes], { type: 'application/zip' });
      setRenamedEntries(
        built.entries
          .map((entry, index) => ({ from: items[index]?.name ?? entry.name, to: entry.name }))
          .filter((entry) => entry.from !== entry.to),
      );
      setArchiveResult({ blob, name: DEFAULT_ARCHIVE_NAME, size: blob.size, entries: built.entries });
    } catch {
      if (requestId !== requestRef.current) return;
      setCreateError('Could not read one of the selected files. Try selecting the files again.');
    } finally {
      if (requestId === requestRef.current) setCreating(false);
    }
  };

  const onZipFile = (files: File[]) => {
    const next = files[0];
    if (!next) return;
    requestRef.current += 1;
    setExtracting(false);
    setExtractError(null);
    setExtractResult(null);
    setExtractFileError(null);
    setExtractWarning(null);
    const check = validateZipArchive(next);
    if (!check.ok) {
      setZipFile(null);
      setExtractFileError(check.error);
      return;
    }
    setZipFile(next);
    setExtractWarning(check.warning ?? null);
  };

  const runExtract = async () => {
    if (!zipFile || extracting) return;
    const requestId = ++requestRef.current;
    setExtracting(true);
    setExtractError(null);
    setExtractResult(null);
    try {
      const data = new Uint8Array(await zipFile.arrayBuffer());
      if (requestId !== requestRef.current) return;
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 0);
      });
      if (requestId !== requestRef.current) return;
      const parsed = extractZipArchive(data);
      if (!parsed.ok) {
        setExtractError(parsed.error);
        return;
      }
      setExtractResult({ files: parsed.files, totalBytes: parsed.totalBytes, directories: parsed.directories });
    } catch {
      if (requestId !== requestRef.current) return;
      setExtractError('Not a valid ZIP archive. It may be damaged or use an unsupported compression method.');
    } finally {
      if (requestId === requestRef.current) setExtracting(false);
    }
  };

  const downloadExtracted = (entry: ExtractedZipFile) => {
    const blob = new Blob([entry.data], { type: guessMimeType(entry.path) });
    downloadBlob(blob, entry.name);
  };

  const archiveFile = useMemo(
    () => (archiveResult ? new File([archiveResult.blob], archiveResult.name, { type: 'application/zip' }) : null),
    [archiveResult],
  );

  const selectedTotal = totalZipBytes(items);

  return (
    <ToolShell
      meta={meta}
      actions={
        mode === 'create' ? (
          <>
            <DownloadButton
              data={archiveResult?.blob ?? null}
              filename={archiveResult?.name ?? DEFAULT_ARCHIVE_NAME}
              mime="application/zip"
              label="Download ZIP"
            />
            <ShareButton
              title="ZIP archive"
              file={archiveFile}
              filename={archiveResult?.name}
              label="Share"
            />
          </>
        ) : undefined
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Mode</h2>
          <Segmented
            options={[
              { value: 'create', label: 'Create' },
              { value: 'extract', label: 'Extract' },
            ]}
            value={mode}
            onChange={switchMode}
            ariaLabel="ZIP tool mode"
          />
        </section>

        {mode === 'create' ? (
          <>
            <section className="rounded-xl border border-border bg-card p-4">
              <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Files to archive</h2>
              <FileDropzone
                multiple
                onFiles={onCreateFiles}
                title={items.length > 0 ? 'Add more files' : 'Choose files'}
                hint="Select one or more files. Up to 100 files / 100 MB. Files are compressed on this device."
                icon={<FileArchive className="size-5" />}
                compact
              />
              {createErrors.length > 0 || createWarnings.length > 0 ? (
                <div className="mt-3 space-y-2">
                  {createErrors.map((message) => (
                    <p
                      key={message}
                      role="alert"
                      className="rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive"
                    >
                      {message}
                    </p>
                  ))}
                  {createWarnings.map((message) => (
                    <p
                      key={message}
                      role="status"
                      className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200"
                    >
                      <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                      {message}
                    </p>
                  ))}
                </div>
              ) : null}
              <Field
                label="Compression level"
                htmlFor="zip-compression"
                hint="Higher levels make smaller archives but take longer, especially on a phone."
                className="mt-3"
              >
                <Select
                  id="zip-compression"
                  value={String(level)}
                  onChange={(event) => {
                    setLevel(Number(event.target.value) as CompressionLevel);
                    setArchiveResult(null);
                    setRenamedEntries([]);
                    setCreateError(null);
                  }}
                  disabled={creating}
                >
                  {COMPRESSION_LEVELS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </Field>
            </section>

            <section className="rounded-xl border border-border bg-card p-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold tracking-wide text-muted-foreground uppercase">Selected files</h2>
                <span className="text-xs text-muted-foreground">
                  {items.length} files · {formatBytes(selectedTotal)}
                </span>
              </div>
              {items.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border px-3 py-6 text-center text-sm text-muted-foreground">
                  No files selected yet.
                </p>
              ) : (
                <div
                  role="region"
                  aria-label="Selected files"
                  tabIndex={0}
                  className="max-h-[20rem] overflow-y-auto rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  <ol className="space-y-2">
                    {items.map((item, index) => (
                      <li
                        key={item.id}
                        className="flex min-w-0 items-center gap-2 rounded-xl border border-border bg-background/60 p-2"
                      >
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-bold text-primary tabular-nums">
                          {index + 1}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold" title={item.name}>{item.name}</span>
                          <span className="text-xs text-muted-foreground">{formatBytes(item.size)}</span>
                        </span>
                        <div className="flex shrink-0 items-center">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => moveItem(item.id, -1)}
                            disabled={index === 0 || creating}
                            aria-label={`Move ${item.name} up`}
                          >
                            <ArrowUp className="size-4" aria-hidden="true" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => moveItem(item.id, 1)}
                            disabled={index === items.length - 1 || creating}
                            aria-label={`Move ${item.name} down`}
                          >
                            <ArrowDown className="size-4" aria-hidden="true" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => removeItem(item.id)}
                            disabled={creating}
                            aria-label={`Remove ${item.name}`}
                            className="text-muted-foreground hover:text-destructive"
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
              <Button size="wide" className="mt-3 w-full" onClick={() => void buildArchive()} disabled={items.length === 0 || creating}>
                {creating ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Archive className="size-4" aria-hidden="true" />}
                {creating ? 'Creating ZIP…' : items.length === 0 ? 'Add files to create a ZIP' : `Create ZIP (${items.length} files)`}
              </Button>
              <p className="mt-2 text-center text-xs text-muted-foreground">
                Compression happens on this device; nothing is uploaded. Duplicate file names are renamed automatically.
              </p>
            </section>
          </>
        ) : (
          <section className="rounded-xl border border-border bg-card p-4">
            <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">ZIP archive</h2>
            <FileDropzone
              accept=".zip,application/zip,application/x-zip-compressed"
              onFiles={onZipFile}
              title={zipFile ? 'Choose a different ZIP' : 'Choose a ZIP'}
              hint="One ZIP up to 100 MB. Files are extracted on this device; nothing is uploaded."
              icon={<FileArchive className="size-5" />}
              compact
            />
            {zipFile ? (
              <p className="mt-3 flex min-w-0 items-center gap-2 rounded-xl border border-border bg-background/60 px-3 py-2 text-sm">
                <FileArchive className="size-4 shrink-0 text-primary" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate font-semibold" title={zipFile.name}>{zipFile.name}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{formatBytes(zipFile.size)}</span>
              </p>
            ) : null}
            {extractWarning ? (
              <p
                role="status"
                className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200"
              >
                <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {extractWarning}
              </p>
            ) : null}
            {extractFileError ? (
              <p role="alert" className="mt-3 rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive">
                {extractFileError}
              </p>
            ) : null}
            <Button size="wide" className="mt-3 w-full" onClick={() => void runExtract()} disabled={!zipFile || extracting}>
              {extracting ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <FileArchive className="size-4" aria-hidden="true" />}
              {extracting ? 'Extracting…' : 'Extract ZIP'}
            </Button>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              Safety limits: up to 1,000 files, 100 MB per file and 200 MB total uncompressed. Nothing is written to disk
              until you download a file.
            </p>
          </section>
        )}
      </div>

      <div className="min-w-0">
        <OutputPanel
          title={mode === 'create' ? 'ZIP archive' : 'Extracted files'}
          actions={
            mode === 'create'
              ? archiveResult
                ? <Badge tone="success">Ready</Badge>
                : null
              : extractResult
                ? <Badge tone="success">Ready</Badge>
                : null
          }
        >
          {mode === 'create' ? (
            createError ? (
              <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
                {createError}
              </div>
            ) : creating ? (
              <div
                role="status"
                className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border text-sm text-muted-foreground"
              >
                <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
                Reading files and building the ZIP…
              </div>
            ) : !archiveResult ? (
              <EmptyState>
                Add files, choose a compression level, then press Create ZIP. The finished archive can be downloaded or
                shared from here.
              </EmptyState>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-col items-center gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/8 px-4 py-6 text-center">
                  <span className="flex size-12 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                    <FileArchive className="size-6" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-base font-bold text-foreground">Your ZIP is ready</p>
                    <p className="mt-0.5 truncate text-sm text-muted-foreground">{archiveResult.name}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {archiveResult.entries.length} files · {formatBytes(archiveResult.size)}
                    </p>
                  </div>
                  <DownloadButton
                    data={archiveResult.blob}
                    filename={archiveResult.name}
                    mime="application/zip"
                    variant="default"
                    label="Download ZIP"
                  />
                </div>
                <div
                  role="region"
                  aria-label="Files in ZIP"
                  tabIndex={0}
                  className="max-h-[18rem] overflow-y-auto rounded-xl border border-border bg-background/60 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  <ul className="divide-y divide-border/60">
                    {archiveResult.entries.map((entry, index) => (
                      <li key={`${index}-${entry.name}`} className="flex min-w-0 items-center gap-2 px-3 py-2 text-sm">
                        <span className="min-w-0 flex-1 truncate" title={entry.name}>{entry.name}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">{formatBytes(entry.size)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                {renamedEntries.length > 0 ? (
                  <p
                    role="status"
                    className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200"
                  >
                    <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 break-words">
                      {renamedEntries.length === 1
                        ? `A file name was adjusted so ZIP entries stay unique: ${renamedEntries[0]!.from} → ${renamedEntries[0]!.to}.`
                        : `${renamedEntries.length} file names were adjusted so ZIP entries stay unique: ${renamedEntries
                            .slice(0, 3)
                            .map((entry) => `${entry.from} → ${entry.to}`)
                            .join(', ')}${renamedEntries.length > 3 ? ', …' : ''}.`}
                    </span>
                  </p>
                ) : null}
                <p className="text-xs leading-relaxed text-muted-foreground">
                  The archive was built on this device. Nothing was uploaded.
                </p>
              </div>
            )
          ) : extractError ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              {extractError}
            </div>
          ) : extracting ? (
            <div
              role="status"
              className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border text-sm text-muted-foreground"
            >
              <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
              Checking limits and extracting files…
            </div>
          ) : !extractResult ? (
            <EmptyState>
              Choose a ZIP archive, then press Extract ZIP. Each file appears here with its type, size and a download
              button.
            </EmptyState>
          ) : extractResult.files.length === 0 ? (
            <div className="space-y-3">
              <p className="rounded-xl border border-dashed border-border px-3 py-6 text-center text-sm text-muted-foreground">
                This archive is empty — no files to extract.
              </p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                The archive was read on this device. Nothing was uploaded.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <p className="font-semibold text-foreground">
                  {extractResult.files.length} {extractResult.files.length === 1 ? 'file' : 'files'}
                </p>
                <p className="text-xs text-muted-foreground">{formatBytes(extractResult.totalBytes)} total</p>
              </div>
              <div
                role="region"
                aria-label="Files in archive"
                tabIndex={0}
                className="max-h-[26rem] overflow-y-auto rounded-xl border border-border bg-background/60 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                <ul className="divide-y divide-border/60">
                  {extractResult.files.map((entry, index) => {
                    const kindLabel = FILE_KIND_LABELS[guessFileKind(entry.path)];
                    return (
                      <li key={`${index}-${entry.path}`} className="flex min-w-0 items-center gap-2 p-2 pe-1">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold" title={entry.path}>{entry.path}</span>
                          <span className="text-xs text-muted-foreground">
                            {kindLabel} · {formatBytes(entry.size)}
                          </span>
                        </span>
                        <Button
                          variant="outline"
                          size="icon"
                          onClick={() => downloadExtracted(entry)}
                          aria-label={`Download ${entry.name}`}
                          title={`Download ${entry.name}`}
                          className="shrink-0"
                        >
                          <Download className="size-4" aria-hidden="true" />
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Files were extracted on this device. Downloads use a file type guessed from each file extension. Nothing
                was uploaded.
              </p>
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
