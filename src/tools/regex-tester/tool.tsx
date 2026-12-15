'use client';

import * as Comlink from 'comlink';
import { LoaderCircle } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import meta from './meta';
import {
  describeRegexMatches,
  isRegexTimeoutError,
  REGEX_TIMEOUT_MS,
  regexTimeoutResult,
  regexWorkerErrorResult,
  type RegexResult,
  type RegexTesterWorkerApi,
} from './logic';
import { useDebouncedValue } from '@/lib/client/hooks';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';

const DEBOUNCE_MS = 200;

export default function RegexTesterTool() {
  const [pattern, setPattern] = useState('\\b\\w+@\\w+\\.\\w+\\b');
  const [flags, setFlags] = useState('gi');
  const [text, setText] = useState('Contact hello@example.com or support@oneapp.dev for help.');
  const [result, setResult] = useState<RegexResult | null>(null);
  const [busy, setBusy] = useState(true);
  const workerRef = useRef<Worker | null>(null);
  const apiRef = useRef<Comlink.Remote<RegexTesterWorkerApi> | null>(null);
  const requestRef = useRef(0);

  const disposeWorker = useCallback(() => {
    requestRef.current += 1;
    const api = apiRef.current;
    const worker = workerRef.current;
    apiRef.current = null;
    workerRef.current = null;
    if (api) {
      try {
        api[Comlink.releaseProxy]();
      } catch {
        // The worker may already be gone; terminating below cleans it up.
      }
    }
    worker?.terminate();
  }, []);

  useEffect(() => disposeWorker, [disposeWorker]);

  const getApi = useCallback(() => {
    if (!apiRef.current) {
      const worker = new Worker(new URL('./worker.ts', import.meta.url));
      workerRef.current = worker;
      apiRef.current = Comlink.wrap<RegexTesterWorkerApi>(worker);
    }
    return apiRef.current;
  }, []);

  const debouncedPattern = useDebouncedValue(pattern, DEBOUNCE_MS);
  const debouncedFlags = useDebouncedValue(flags, DEBOUNCE_MS);
  const debouncedText = useDebouncedValue(text, DEBOUNCE_MS);
  const pendingInput = pattern !== debouncedPattern || flags !== debouncedFlags || text !== debouncedText;

  useEffect(() => {
    const request = ++requestRef.current;
    setBusy(true);
    let finished = false;

    const timeout = setTimeout(() => {
      if (finished || request !== requestRef.current) return;
      finished = true;
      disposeWorker();
      setResult(regexTimeoutResult());
      setBusy(false);
    }, REGEX_TIMEOUT_MS);

    const finish = (next: RegexResult) => {
      if (finished || request !== requestRef.current) return;
      finished = true;
      clearTimeout(timeout);
      setResult(next);
      setBusy(false);
    };

    let api: Comlink.Remote<RegexTesterWorkerApi>;
    try {
      api = getApi();
    } catch {
      clearTimeout(timeout);
      finished = true;
      setResult(regexWorkerErrorResult());
      setBusy(false);
      return;
    }

    api
      .testRegex(debouncedPattern, debouncedFlags, debouncedText)
      .then(finish)
      .catch(() => finish(regexWorkerErrorResult()));

    return () => {
      clearTimeout(timeout);
    };
  }, [debouncedPattern, debouncedFlags, debouncedText, getApi, disposeWorker]);

  const working = busy || pendingInput;
  const summary = result?.ok ? describeRegexMatches(result.matches) : '';

  const statusBadge = working ? (
    <Badge tone="info" aria-live="polite">
      <LoaderCircle className="size-3 animate-spin" aria-hidden="true" />
      Checking…
    </Badge>
  ) : result?.ok ? (
    <Badge tone={result.matches.length ? 'success' : 'neutral'}>
      {result.matches.length} match{result.matches.length === 1 ? '' : 'es'}
    </Badge>
  ) : (
    <Badge tone="danger">{result && isRegexTimeoutError(result.error) ? 'Timed out' : 'Invalid'}</Badge>
  );

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={summary} label="Copy matches" disabled={!result?.ok} />
          <ShareButton title="Regex matches" text={summary || undefined} label="Share" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_7rem]">
            <Field label="Pattern" htmlFor="regex-pattern">
              <Input
                id="regex-pattern"
                value={pattern}
                onChange={(event) => setPattern(event.target.value)}
                className="font-mono"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
              />
            </Field>
            <Field label="Flags" htmlFor="regex-flags">
              <Input
                id="regex-flags"
                value={flags}
                onChange={(event) => setFlags(event.target.value)}
                placeholder="gi"
                className="font-mono"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
              />
            </Field>
          </div>
          <div className="mt-3">
            <Field label="Test text" htmlFor="regex-text">
              <Textarea
                id="regex-text"
                value={text}
                onChange={(event) => setText(event.target.value)}
                rows={9}
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                className="font-mono"
              />
            </Field>
          </div>
        </section>
      </div>
      <div className="min-w-0">
        <OutputPanel title="Matches" actions={statusBadge}>
          {!result && working ? (
            <div
              role="status"
              className="flex min-h-36 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border text-sm text-muted-foreground"
            >
              <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
              Checking the pattern in a background worker…
            </div>
          ) : result && !result.ok ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              {result.error}
            </div>
          ) : result && result.ok && result.matches.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">No matches.</p>
          ) : result && result.ok ? (
            <>
              {result.truncated ? (
                <p role="status" className="mb-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
                  Showing the first 10,000 matches. Refine the pattern or test text to see the rest.
                </p>
              ) : null}
              <ol className="space-y-2">
                {result.matches.map((match, index) => (
                  <li key={`${match.index}-${index}`} className="rounded-xl border border-border bg-background/60 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <code className="min-w-0 font-mono text-sm font-semibold break-all">{match.value || '(empty match)'}</code>
                      <span className="shrink-0 text-xs text-muted-foreground">@{match.index}</span>
                    </div>
                    {match.groups.length > 0 ? (
                      <p className="mt-1 font-mono text-xs text-muted-foreground">
                        Groups: {match.groups.map((group) => group ?? '—').join(', ')}
                      </p>
                    ) : null}
                    {Object.keys(match.named).length > 0 ? (
                      <p className="mt-1 font-mono text-xs text-muted-foreground">
                        Named: {Object.entries(match.named).map(([key, value]) => `${key}=${value ?? '—'}`).join(', ')}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ol>
            </>
          ) : null}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
