'use client';

import * as Comlink from 'comlink';
import { Eraser, LoaderCircle, Sparkles, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import meta from './meta';
import {
  CODE_LANGUAGE_INFO,
  CODE_LANGUAGE_LIST,
  isCodeLanguage,
  normalizePrintWidth,
  normalizeTabWidth,
  outputFilename,
  PRINT_WIDTHS,
  TAB_WIDTHS,
  utf8ByteLength,
  validateCodeInput,
  type CodeFormatterWorkerApi,
  type CodeLanguage,
  type PrintWidth,
  type TabWidth,
} from './logic';
import { useDebouncedValue, usePastedInput } from '@/lib/client/hooks';
import { formatBytes } from '@/lib/utils';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CodeEditor } from '@/components/tool/CodeEditor';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { PasteButton } from '@/components/tool/PasteButton';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Field } from '@/components/ui/label';

export default function CodeFormatterTool() {
  const prefill = usePastedInput();
  const [input, setInput] = useState('');
  const [language, setLanguage] = useState<CodeLanguage>('javascript');
  const [tabWidth, setTabWidth] = useState<TabWidth>(2);
  const [printWidth, setPrintWidth] = useState<PrintWidth>(80);
  const [output, setOutput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const apiRef = useRef<Comlink.Remote<CodeFormatterWorkerApi> | null>(null);
  const requestRef = useRef(0);

  useEffect(() => {
    if (prefill !== null) setInput(prefill);
  }, [prefill]);

  useEffect(() => {
    return () => {
      apiRef.current?.[Comlink.releaseProxy]?.();
      workerRef.current?.terminate();
      workerRef.current = null;
      apiRef.current = null;
    };
  }, []);

  const getApi = useCallback(() => {
    if (!apiRef.current) {
      const worker = new Worker(new URL('./worker.ts', import.meta.url));
      workerRef.current = worker;
      apiRef.current = Comlink.wrap<CodeFormatterWorkerApi>(worker);
    }
    return apiRef.current;
  }, []);

  const debouncedInput = useDebouncedValue(input, 300);

  useEffect(() => {
    if (!debouncedInput.trim()) {
      requestRef.current += 1;
      setOutput('');
      setError(null);
      setWarning(null);
      setBusy(false);
      return;
    }

    const validation = validateCodeInput(debouncedInput);
    if (!validation.ok) {
      requestRef.current += 1;
      setOutput('');
      setError(validation.error);
      setWarning(null);
      setBusy(false);
      return;
    }

    setWarning(validation.warning ?? null);
    const request = ++requestRef.current;
    setBusy(true);
    setError(null);
    getApi()
      .format(debouncedInput, language, { tabWidth, printWidth })
      .then((result) => {
        if (request !== requestRef.current) return;
        if (result.ok) {
          setOutput(result.output);
          setError(null);
        } else {
          setOutput('');
          setError(result.error);
        }
      })
      .catch(() => {
        if (request !== requestRef.current) return;
        setOutput('');
        setError('Formatting failed in the background worker. Try reloading the page.');
      })
      .finally(() => {
        if (request === requestRef.current) setBusy(false);
      });
  }, [debouncedInput, language, tabWidth, printWidth, getApi]);

  const info = CODE_LANGUAGE_INFO[language];
  const editorLanguage = language === 'json' ? 'json' : 'text';
  const working = busy || input !== debouncedInput;
  const status = !input.trim()
    ? { label: 'Waiting for code', tone: 'neutral' as const }
    : working
      ? { label: 'Formatting…', tone: 'info' as const }
      : error
        ? { label: 'Could not format', tone: 'danger' as const }
        : output
          ? { label: 'Formatted', tone: 'success' as const }
          : { label: 'Waiting for code', tone: 'neutral' as const };

  const errorAlert = error ? (
    <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4">
      <p className="text-sm font-semibold text-destructive">Could not format this code</p>
      <pre className="mt-1 max-w-full overflow-x-auto text-sm leading-relaxed whitespace-pre-wrap break-words text-destructive/90">{error}</pre>
    </div>
  ) : null;

  const loadingState = (
    <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border text-sm text-muted-foreground">
      <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
      Formatting in a background worker…
    </div>
  );

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={output} label="Copy code" />
          <DownloadButton data={output || null} filename={outputFilename(language)} mime={info.mime} label="Download" />
          <ShareButton title={`Formatted ${info.label}`} text={output || undefined} label="Share" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Input code</h2>
            <div className="flex flex-wrap items-center gap-2">
              <PasteButton onPaste={(value) => setInput(value)} label="Paste" />
              <Button variant="ghost" onClick={() => setInput(CODE_LANGUAGE_INFO[language].sample)}>
                <Sparkles className="size-4" aria-hidden="true" />
                Example
              </Button>
              <Button variant="ghost" size="icon" onClick={() => setInput('')} disabled={!input} aria-label="Clear input">
                <Eraser className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
          <CodeEditor
            value={input}
            onChange={setInput}
            language={editorLanguage}
            ariaLabel={`${info.label} input`}
            minHeight={260}
          />
          {warning ? (
            <p
              role="status"
              className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200"
            >
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {warning}
            </p>
          ) : null}
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Options</h2>
          <div className="space-y-3">
            <Field label="Language" htmlFor="code-language" hint="Formatted locally with Prettier in a background worker.">
              <Select
                id="code-language"
                value={language}
                onChange={(event) => {
                  if (isCodeLanguage(event.target.value)) setLanguage(event.target.value);
                }}
              >
                {CODE_LANGUAGE_LIST.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Indentation" htmlFor="code-tab-width">
                <Select
                  id="code-tab-width"
                  value={String(tabWidth)}
                  onChange={(event) => setTabWidth(normalizeTabWidth(Number(event.target.value)))}
                >
                  {TAB_WIDTHS.map((item) => (
                    <option key={item} value={item}>
                      {item} spaces
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Print width" htmlFor="code-print-width">
                <Select
                  id="code-print-width"
                  value={String(printWidth)}
                  onChange={(event) => setPrintWidth(normalizePrintWidth(Number(event.target.value)))}
                >
                  {PRINT_WIDTHS.map((item) => (
                    <option key={item} value={item}>
                      {item} characters
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          </div>
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title="Formatted output"
          actions={
            <>
              <Badge tone={status.tone} aria-live="polite">
                {working ? <LoaderCircle className="size-3 animate-spin" aria-hidden="true" /> : null}
                {status.label}
              </Badge>
              {output ? <Badge>{formatBytes(utf8ByteLength(output))}</Badge> : null}
            </>
          }
        >
          {!input.trim() ? (
            <EmptyState>Paste or type code on the left, choose its language, and the formatted result appears here.</EmptyState>
          ) : error && !working ? (
            errorAlert
          ) : !output && working ? (
            loadingState
          ) : error ? (
            errorAlert
          ) : output ? (
            <div className="space-y-2">
              <CodeEditor value={output} readOnly language={editorLanguage} ariaLabel={`Formatted ${info.label} output`} minHeight={360} />
              {working ? (
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground" role="status">
                  <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                  Updating for new input or options…
                </p>
              ) : null}
            </div>
          ) : (
            loadingState
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
