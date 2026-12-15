'use client';

import { LoaderCircle, Route, TriangleAlert } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import meta from './meta';
import {
  classifyStatus,
  formatElapsed,
  formatRedirectChain,
  validateHttpUrl,
  type StatusClass,
  type RedirectTraceResponse,
} from './logic';
import { usePastedInput } from '@/lib/client/hooks';
import { useShell } from '@/components/shell/ShellContext';
import { cn } from '@/lib/utils';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { PasteButton } from '@/components/tool/PasteButton';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Field } from '@/components/ui/label';

const SAMPLES = ['https://example.com', 'http://github.com', 'https://httpbin.org/redirect/3'];

function statusTone(status: number): 'success' | 'warning' | 'danger' | 'neutral' {
  const kind: StatusClass = classifyStatus(status);
  if (kind === 'success') return 'success';
  if (kind === 'redirect') return 'warning';
  if (kind === 'client-error' || kind === 'server-error') return 'danger';
  return 'neutral';
}

export default function RedirectTracerTool() {
  const { config } = useShell();
  const prefill = usePastedInput();
  const [url, setUrl] = useState('');
  const [result, setResult] = useState<RedirectTraceResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  useEffect(() => {
    if (prefill !== null) setUrl(prefill.trim());
  }, [prefill]);

  const validation = useMemo(() => validateHttpUrl(url), [url]);
  const chainText = useMemo(() => (result ? formatRedirectChain(result) : ''), [result]);

  const trace = async () => {
    if (!validation.ok) {
      setError(validation.error);
      return;
    }
    const request = ++requestRef.current;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch(`${config.basePath}/api/tools/redirect-tracer/trace`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: validation.url.href }),
      });
      let payload: unknown = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }
      if (request !== requestRef.current) return;
      if (!response.ok) {
        const message = payload && typeof payload === 'object' && 'error' in payload ? String((payload as { error: unknown }).error) : '';
        if (response.status === 401) setError('Sign in to use server tools on this instance.');
        else if (response.status === 429) setError(message || 'Too many traces. Wait a moment and try again.');
        else if (response.status === 404) setError('Redirect tracer is disabled on this instance.');
        else setError(message || 'The trace failed. Check the URL and try again.');
        return;
      }
      setResult(payload as RedirectTraceResponse);
    } catch {
      if (request === requestRef.current) setError('Could not reach the OneApp server. Server traces need a connection.');
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
  };

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={chainText} label="Copy chain" disabled={!result} />
          <DownloadButton
            data={result ? JSON.stringify(result, null, 2) : null}
            filename="redirect-trace.json"
            mime="application/json;charset=utf-8"
            label="JSON"
            disabled={!result}
          />
          <ShareButton
            title={`Redirect trace for ${result?.requestedUrl ?? 'URL'}`}
            text={chainText || undefined}
            label="Share"
            disabled={!result}
          />
          <Button variant="secondary" onClick={() => void trace()} disabled={loading}>
            {loading ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Route className="size-4" aria-hidden="true" />}
            Trace
          </Button>
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Starting URL</h2>
          <Field
            label="URL"
            htmlFor="redirect-tracer-url"
            hint={
              !validation.ok && url.trim()
                ? validation.error
                : 'The server follows up to 8 redirects and re-checks every destination. Private addresses are blocked.'
            }
          >
            <div className="flex gap-2">
              <Input
                id="redirect-tracer-url"
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                placeholder="https://example.com"
                type="url"
                inputMode="url"
                enterKeyHint="go"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                className={cn('font-mono', !validation.ok && url.trim() && 'border-destructive')}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') void trace();
                }}
              />
              <PasteButton onPaste={(value) => setUrl(value.trim())} iconOnly label="Paste URL" className="size-11 shrink-0" />
            </div>
          </Field>
          <div className="mt-2 flex flex-wrap gap-2">
            {SAMPLES.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => setUrl(sample)}
                className="inline-flex min-h-11 cursor-pointer items-center rounded-full border border-border bg-background/60 px-3.5 font-mono text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring outline-none"
              >
                {sample.replace(/^https?:\/\//, '')}
              </button>
            ))}
          </div>
          <Button size="wide" className="mt-4 w-full" onClick={() => void trace()} disabled={loading}>
            {loading ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Route className="size-4" aria-hidden="true" />}
            {loading ? 'Tracing redirects…' : 'Trace redirect chain'}
          </Button>
          {!config.serverTools ? (
            <p className="mt-2 text-center text-xs text-muted-foreground">Server tools are turned off on this instance.</p>
          ) : null}
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title="Redirect chain"
          actions={
            result ? (
              <>
                <Badge tone={result.truncated ? 'warning' : 'info'}>
                  {result.totalRedirects} {result.totalRedirects === 1 ? 'redirect' : 'redirects'}
                </Badge>
                <Badge tone="neutral">{formatElapsed(result.elapsedMs)}</Badge>
              </>
            ) : null
          }
        >
          {loading ? (
            <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border px-4 text-center text-sm break-all text-muted-foreground">
              <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
              Following redirects from {url.trim() || 'the URL'}…
            </div>
          ) : error ? (
            <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span className="break-words">{error}</span>
            </div>
          ) : !result ? (
            <EmptyState>Enter an absolute URL and press Trace. Every request, status code and resolved Location header appears here in order.</EmptyState>
          ) : (
            <div className="min-w-0 space-y-3">
              <section className="rounded-xl border border-border bg-background/60 p-3">
                <dl className="grid gap-2 text-sm">
                  <div className="min-w-0">
                    <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                      {result.truncated ? 'Next destination (not fetched)' : 'Final URL'}
                    </dt>
                    <dd className="break-all font-mono text-[13px] text-foreground">{result.finalUrl}</dd>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Redirects</dt>
                      <dd className="text-foreground">{result.totalRedirects}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Time</dt>
                      <dd className="text-foreground">{formatElapsed(result.elapsedMs)}</dd>
                    </div>
                  </div>
                </dl>
              </section>

              {result.truncated ? (
                <div role="status" className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-200">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <span className="break-words">
                    Stopped after {result.totalRedirects} redirects. The chain continues beyond the limit shown here.
                  </span>
                </div>
              ) : null}

              <ol className="space-y-2">
                {result.hops.map((hop, index) => {
                  const isLast = index === result.hops.length - 1;
                  return (
                    <li key={`${hop.index}-${hop.url}-${index}`} className="min-w-0 rounded-xl border border-border bg-background/60 p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-muted font-mono text-xs font-bold text-muted-foreground tabular-nums">
                          {hop.index + 1}
                        </span>
                        <Badge tone={statusTone(hop.status)} className="max-w-full truncate">
                          {hop.status}
                          {hop.statusText ? ` ${hop.statusText}` : ''}
                        </Badge>
                        {isLast ? (
                          <Badge tone={result.truncated ? 'warning' : 'success'}>{result.truncated ? 'Limit reached' : 'Final'}</Badge>
                        ) : null}
                      </div>
                      <div className="mt-2 break-all font-mono text-[13px] leading-relaxed text-foreground">{hop.url}</div>
                      {hop.resolvedLocation ? (
                        <div className="mt-1 flex min-w-0 items-start gap-1.5 text-xs text-muted-foreground">
                          <span aria-hidden="true">→</span>
                          <span className="break-all font-mono">{hop.resolvedLocation}</span>
                        </div>
                      ) : hop.location ? (
                        <div className="mt-1 flex min-w-0 items-start gap-1.5 text-xs text-muted-foreground">
                          <span aria-hidden="true">→</span>
                          <span className="break-all font-mono">{hop.location} (unresolved)</span>
                        </div>
                      ) : isLast ? (
                        <p className="mt-1 text-xs text-muted-foreground">Final response</p>
                      ) : null}
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
