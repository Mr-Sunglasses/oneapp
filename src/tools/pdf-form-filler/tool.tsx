'use client';

import * as Comlink from 'comlink';
import { FilePen, FileText, LoaderCircle, Lock, RotateCcw, Save, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import meta from './meta';
import {
  changedValues,
  filledCount,
  groupByPage,
  isFillable,
  missingRequired,
  outputPdfName,
  unsupportedCharacters,
  validatePdfFile,
  type FieldValue,
  type FormField,
  type InspectResult,
} from './logic';
import { readSharedInput } from '@/lib/client/share-in';
import { SHARE_QUERY_KEY, isValidShareId, shareFileKind } from '@/lib/share-in';
import { cn, formatBytes } from '@/lib/utils';
import { useShell } from '@/components/shell/ShellContext';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { FileDropzone } from '@/components/tool/FileDropzone';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';

type WorkerApi = {
  inspect(data: ArrayBuffer): Promise<InspectResult>;
  fill(data: ArrayBuffer, values: Record<string, FieldValue>, flatten: boolean): Promise<{ ok: true; bytes: ArrayBuffer } | { ok: false; unsupported: string[] }>;
};

type Result = { blob: Blob; name: string; flattened: boolean; changed: number };

function readError(caught: unknown): string {
  const message = caught instanceof Error ? caught.message.toLowerCase() : '';
  if (message.includes('encrypt') || message.includes('password')) return 'This PDF is password-protected. Unlock it first with the Protect or unlock PDF tool.';
  return 'Could not read that PDF. It may be damaged or not a real PDF.';
}

function FieldInput({ field, value, onChange, disabled }: { field: FormField; value: FieldValue; onChange: (value: FieldValue) => void; disabled: boolean }) {
  const id = `pff-${field.name}`;
  const off = disabled || !isFillable(field);
  if (field.kind === 'checkbox') {
    return (
      <div className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-border bg-background/60 px-3 py-2">
        <label htmlFor={id} className="min-w-0 text-sm font-semibold break-words">{field.label}{field.required ? <span className="text-destructive"> *</span> : null}</label>
        <Switch id={id} checked={value === true} onCheckedChange={(checked) => onChange(checked)} disabled={off} aria-label={field.label} />
      </div>
    );
  }
  const labelEl = (
    <label htmlFor={id} className="mb-1.5 block text-sm font-semibold break-words">
      {field.label}
      {field.required ? <span className="text-destructive"> *</span> : null}
      {field.readOnly ? <span className="ml-1 text-xs font-normal text-muted-foreground">(read-only)</span> : null}
    </label>
  );
  if (field.kind === 'radio') {
    return (
      <fieldset className="rounded-xl border border-border bg-background/60 p-3">
        <legend className="px-1 text-sm font-semibold">{field.label}{field.required ? <span className="text-destructive"> *</span> : null}</legend>
        <div className="flex flex-wrap gap-1.5">
          {field.options.map((option) => (
            <button key={option} type="button" disabled={off} aria-pressed={value === option} onClick={() => onChange(value === option ? '' : option)} className={cn('min-h-11 min-w-11 rounded-lg border px-3 text-sm font-semibold disabled:opacity-50', value === option ? 'border-primary bg-primary/10' : 'border-border text-muted-foreground')}>
              {option}
            </button>
          ))}
        </div>
      </fieldset>
    );
  }
  if ((field.kind === 'dropdown' || field.kind === 'optionlist') && field.multiselect) {
    const selected = Array.isArray(value) ? value : [];
    return (
      <fieldset className="rounded-xl border border-border bg-background/60 p-3">
        <legend className="px-1 text-sm font-semibold">{field.label}{field.required ? <span className="text-destructive"> *</span> : null}</legend>
        <div className="flex flex-wrap gap-1.5">
          {field.options.map((option) => {
            const on = selected.includes(option);
            return (
              <button key={option} type="button" disabled={off} aria-pressed={on} onClick={() => onChange(on ? selected.filter((s) => s !== option) : [...selected, option])} className={cn('min-h-11 min-w-11 rounded-lg border px-3 text-sm font-semibold disabled:opacity-50', on ? 'border-primary bg-primary/10' : 'border-border text-muted-foreground')}>
                {option}
              </button>
            );
          })}
        </div>
      </fieldset>
    );
  }
  if (field.kind === 'dropdown' || field.kind === 'optionlist') {
    const current = typeof value === 'string' ? value : '';
    if (field.editable) {
      return (
        <div>
          {labelEl}
          <Input id={id} list={`${id}-options`} value={current} onChange={(event) => onChange(event.target.value)} disabled={off} />
          <datalist id={`${id}-options`}>{field.options.map((option) => <option key={option} value={option} />)}</datalist>
        </div>
      );
    }
    return (
      <div>
        {labelEl}
        <Select id={id} value={current} onChange={(event) => onChange(event.target.value)} disabled={off}>
          <option value="">—</option>
          {field.options.map((option) => <option key={option} value={option}>{option}</option>)}
        </Select>
      </div>
    );
  }
  if (field.kind === 'signature' || field.kind === 'button') {
    return (
      <div className="rounded-xl border border-dashed border-border px-3 py-2 text-sm text-muted-foreground">
        <span className="font-semibold text-foreground">{field.label}</span> · {field.kind === 'signature' ? 'Signature field: use the Sign PDF tool to add a signature.' : 'Button (not fillable).'}
      </div>
    );
  }
  const text = typeof value === 'string' ? value : '';
  const bad = unsupportedCharacters(text);
  const hint = bad.length > 0 ? `Can't be drawn with the PDF's standard font: ${bad.slice(0, 8).join(' ')}` : field.maxLength ? `${text.length} / ${field.maxLength}` : null;
  return (
    <div>
      {labelEl}
      {field.multiline ? (
        <Textarea id={id} value={text} onChange={(event) => onChange(event.target.value)} disabled={off} rows={3} maxLength={field.maxLength ?? undefined} aria-invalid={bad.length > 0 || undefined} />
      ) : (
        <Input id={id} value={text} onChange={(event) => onChange(event.target.value)} disabled={off} maxLength={field.maxLength ?? undefined} aria-invalid={bad.length > 0 || undefined} className={cn(bad.length > 0 && 'border-destructive')} />
      )}
      {hint ? <p className={cn('mt-1 text-xs', bad.length > 0 ? 'text-destructive' : 'text-muted-foreground')}>{hint}</p> : null}
    </div>
  );
}

export default function PdfFormFillerTool() {
  const { config } = useShell();
  const [file, setFile] = useState<File | null>(null);
  const [info, setInfo] = useState<InspectResult | null>(null);
  const [values, setValues] = useState<Record<string, FieldValue>>({});
  const [flatten, setFlatten] = useState(false);
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const apiRef = useRef<Comlink.Remote<WorkerApi> | null>(null);
  const seqRef = useRef(0);
  const sharedLoadedRef = useRef(false);

  useEffect(() => () => {
    apiRef.current?.[Comlink.releaseProxy]?.();
    workerRef.current?.terminate();
  }, []);

  const getApi = useCallback(() => {
    if (!apiRef.current) {
      const worker = new Worker(new URL('./worker.ts', import.meta.url));
      workerRef.current = worker;
      apiRef.current = Comlink.wrap<WorkerApi>(worker);
    }
    return apiRef.current;
  }, []);

  const loadFile = useCallback(async (next: File) => {
    const seq = ++seqRef.current;
    setFileError(null);
    setError(null);
    setResult(null);
    setInfo(null);
    setValues({});
    const check = validatePdfFile(next);
    if (!check.ok) {
      setFile(null);
      setFileError(check.error);
      return;
    }
    setFile(next);
    setReading(true);
    try {
      const data = await next.arrayBuffer();
      const inspected = await getApi().inspect(Comlink.transfer(data, [data]));
      if (seq !== seqRef.current) return;
      setInfo(inspected);
      setValues(Object.fromEntries(inspected.fields.map((field) => [field.name, field.value])));
    } catch (caught) {
      if (seq !== seqRef.current) return;
      setFile(null);
      setFileError(readError(caught));
    } finally {
      if (seq === seqRef.current) setReading(false);
    }
  }, [getApi]);

  useEffect(() => {
    if (sharedLoadedRef.current) return;
    sharedLoadedRef.current = true;
    const id = new URLSearchParams(window.location.search).get(SHARE_QUERY_KEY);
    if (!id) return;
    if (!isValidShareId(id)) {
      setShareNote('The shared PDF link is not valid. Choose a PDF instead.');
      return;
    }
    readSharedInput(id, config.basePath)
      .then((shared) => {
        const pdf = shared?.files.find((item) => shareFileKind(item) === 'pdf');
        if (!pdf) {
          setShareNote(shared ? 'The shared files did not include a PDF.' : 'The shared PDF is no longer available. Choose a PDF instead.');
          return;
        }
        setShareNote(`Loaded ${pdf.name} from the share sheet.`);
        void loadFile(pdf);
      })
      .catch(() => setShareNote('The shared PDF is no longer available. Choose a PDF instead.'));
  }, [config.basePath, loadFile]);

  const fields = useMemo(() => info?.fields ?? [], [info]);
  const changes = useMemo(() => changedValues(fields, values), [fields, values]);
  const changeCount = Object.keys(changes).length;
  const missing = missingRequired(fields, values);
  const fillable = fields.filter(isFillable).length;
  const filled = filledCount(fields, values);
  const hasBadChars = Object.values(changes).some((value) => typeof value === 'string' && unsupportedCharacters(value).length > 0);
  const canSave = Boolean(file) && !busy && !hasBadChars && (changeCount > 0 || flatten);

  const setValue = (name: string, value: FieldValue) => {
    setValues((current) => ({ ...current, [name]: value }));
    setResult(null);
    setError(null);
  };

  const save = async () => {
    if (!file || !canSave) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const data = await file.arrayBuffer();
      const out = await getApi().fill(Comlink.transfer(data, [data]), changes, flatten);
      if (!out.ok) {
        setError(`These fields contain characters the PDF's standard font can't draw: ${out.unsupported.join(', ')}.`);
        return;
      }
      setResult({ blob: new Blob([out.bytes], { type: 'application/pdf' }), name: outputPdfName(file.name, flatten), flattened: flatten, changed: changeCount });
    } catch {
      setError('Could not save the form. This PDF may use features the browser cannot write.');
    } finally {
      setBusy(false);
    }
  };

  const outputFile = useMemo(() => (result ? new File([result.blob], result.name, { type: 'application/pdf' }) : null), [result]);
  const saveLabel = busy ? 'Saving…' : flatten ? 'Save locked copy' : 'Save filled PDF';

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <DownloadButton data={result?.blob ?? null} filename={result?.name ?? 'form.pdf'} mime="application/pdf" label="Download" />
          <ShareButton title="Filled form" file={outputFile} filename={result?.name} label="Share" />
          <Button variant="secondary" onClick={() => void save()} disabled={!canSave}>
            {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Save className="size-4" aria-hidden="true" />}
            {saveLabel}
          </Button>
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <FileDropzone
            accept="application/pdf,.pdf"
            onFiles={(files) => { if (files[0]) void loadFile(files[0]); }}
            title={file ? 'Choose a different PDF' : 'Choose a fillable PDF'}
            hint="Up to 50 MB. The form is read and filled on this device."
            icon={<FilePen className="size-5" />}
            compact
          />
          {shareNote ? <p role="status" className="mt-2 text-xs text-muted-foreground">{shareNote}</p> : null}
          {file ? (
            <p className="mt-3 flex min-w-0 items-center gap-2 rounded-xl border border-border bg-background/60 px-3 py-2 text-sm">
              <FileText className="size-4 shrink-0 text-primary" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate font-semibold" title={file.name}>{file.name}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{formatBytes(file.size)}{info ? ` · ${info.pageCount} page${info.pageCount === 1 ? '' : 's'}` : ''}</span>
            </p>
          ) : null}
          {reading ? (
            <p role="status" className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              Reading form fields…
            </p>
          ) : null}
          {fileError ? <p role="alert" className="mt-3 rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive">{fileError}</p> : null}
          {info && fields.length === 0 ? (
            <p role="status" className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {info.hasXfa
                ? 'This form uses XFA (a dynamic Adobe format) with no standard fields, so a browser cannot fill it. Open it in Adobe Acrobat Reader instead.'
                : 'This PDF has no fillable fields, so there is nothing to fill in. If it is a scanned or flat form, print it and fill it by hand, or use the Sign PDF tool to place a signature.'}
            </p>
          ) : null}
          {info?.truncated ? <p className="mt-2 text-xs text-muted-foreground">Only the first 1,000 fields are shown.</p> : null}
        </section>

        {groupByPage(fields).map((group) => (
          <section key={group.page ?? 'unknown'} aria-label={group.page ? `Page ${group.page}` : 'Other fields'} className="rounded-xl border border-border bg-card p-4">
            <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">{group.page ? `Page ${group.page}` : 'Other fields'}</h2>
            <div className="space-y-3">
              {group.fields.map((field) => (
                <FieldInput key={field.name} field={field} value={values[field.name] ?? field.value} onChange={(value) => setValue(field.name, value)} disabled={busy} />
              ))}
            </div>
          </section>
        ))}
      </div>

      <div className="min-w-0">
        <OutputPanel title="Filled form" actions={result ? <Badge tone="success">Ready</Badge> : null}>
          {!info || fields.length === 0 ? (
            <EmptyState>Choose a fillable PDF form. Its fields appear here, grouped by page, ready to fill in on your phone.</EmptyState>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl border border-border bg-background/60 p-3"><p className="text-xs text-muted-foreground">Filled</p><p className="mt-1 text-lg font-bold tabular-nums">{filled} / {fillable}</p></div>
                <div className="rounded-xl border border-border bg-background/60 p-3"><p className="text-xs text-muted-foreground">Unsaved changes</p><p className="mt-1 text-lg font-bold tabular-nums">{changeCount}</p></div>
              </div>
              {missing.length > 0 ? (
                <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200">
                  Required and still empty: {missing.slice(0, 6).join(', ')}{missing.length > 6 ? ` and ${missing.length - 6} more` : ''}.
                </p>
              ) : null}
              <div className="flex items-start justify-between gap-3 rounded-xl border border-border bg-background/60 p-3">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-sm font-semibold"><Lock className="size-4 text-primary" aria-hidden="true" />Lock the form (flatten)</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Turns the answers into ordinary page content so they can no longer be edited. Use this when sending a final copy.</p>
                </div>
                <Switch checked={flatten} onCheckedChange={(checked) => { setFlatten(checked); setResult(null); }} aria-label="Lock the form (flatten)" />
              </div>
              {info.hasXfa ? <p className="text-xs leading-relaxed text-muted-foreground">This PDF also contains XFA data. It is removed on save so every viewer shows your answers.</p> : null}
              <div className="flex gap-2">
                <Button variant="outline" disabled={busy || changeCount === 0} onClick={() => { setValues(Object.fromEntries(fields.map((f) => [f.name, f.value]))); setResult(null); }}>
                  <RotateCcw className="size-4" aria-hidden="true" />
                  Reset
                </Button>
                <Button className="flex-1" onClick={() => void save()} disabled={!canSave}>
                  {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Save className="size-4" aria-hidden="true" />}
                  {saveLabel}
                </Button>
              </div>
              {error ? <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-3 text-sm text-destructive">{error}</div> : null}
              {result ? (
                <div className="flex flex-col items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/8 px-4 py-5 text-center">
                  <p className="font-bold">{result.flattened ? 'Locked copy saved' : 'Filled PDF saved'}</p>
                  <p className="max-w-full truncate text-sm text-muted-foreground">{result.name} · {formatBytes(result.blob.size)}</p>
                  <DownloadButton data={result.blob} filename={result.name} mime="application/pdf" variant="default" label="Download PDF" />
                  <p className="text-xs text-muted-foreground">The original file was not changed. Nothing was uploaded.</p>
                </div>
              ) : null}
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
