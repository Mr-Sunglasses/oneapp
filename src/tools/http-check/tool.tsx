'use client';

import { Activity, LoaderCircle, Search, TriangleAlert } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import meta from './meta';
import {
  classifyStatus,
  formatElapsed,
  formatHeaderLines,
  formatHttpCheckSummary,
  validateHttpUrl,
  type HttpCheckMethod,
  type HttpCheckResponse,
  type StatusClass,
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
import { Segmented } from '@/components/ui/segmented';

const SAMPLES = ['https://example.com', 'https://github.com', 'https://httpbin.org/status/404'];

function statusTone(status: number): 'success' | 'warning' | 'danger' | 'neutral' {
  const kind: StatusClass = classifyStatus(status);
  if (kind === 'success') return 'success';
  if (kind === 'redirect') return 'warning';
  if (kind === 'client-error' || kind === 'server-error') return 'danger';
  return 'neutral';
}

export default function HttpCheckTool() {
  const { config } = useShell();
  const prefill = usePastedInput();
  const [url, setUrl] = useState('');
  const [method, setMethod] = useState<HttpCheckMethod>('GET');
  const [result, setResult] = useState<HttpCheckResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  useEffect(() => {
    if (prefill !== null) setUrl(prefill.trim());
  }, [prefill]);

  const validation = useMemo(() => validateHttpUrl(url), [url]);
  const summary = useMemo(() => (result ? formatHttpCheckSummary(result) : ''), [result]);
  const headerText = useMemo(() => (result ? formatHeaderLines(result.headers) : ''), [result]);

  const check = async () => {
    if (!validation.ok) {
      setError(validation.error);
      return;
    }
    const request = ++requestRef.current;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch(`${config.basePath}/api/tools/http-check/check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: validation.url.href, method }),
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
        else if (response.status === 429) setError(message || 'Too many checks. Wait a moment and try again.');
        else if (response.status === 404) setError('HTTP check is disabled on this instance.');
        else setError(message || 'The check failed. Check the URL and try again.');
        return;
      }
      setResult(payload as HttpCheckResponse);
    } catch {
      if (request === requestRef.current) setError('Could not reach the OneApp server. Server checks need a connection.');
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
  };

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={headerText} label="Copy headers" disabled={!result} />
          <DownloadButton
            data={result ? JSON.stringify(result, null, 2) : null}
            filename="http-check.json"
            mime="application/json;charset=utf-8"
            label="JSON"
            disabled={!result}
          />
          <ShareButton
            title={`HTTP check for ${result?.finalUrl ?? 'URL'}`}
            text={summary || undefined}
            label="Share"
            disabled={!result}
          />
          <Button variant="secondary" onClick={() => void check()} disabled={loading}>
            {loading ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Search className="size-4" aria-hidden="true" />}
            Check
          </Button>
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Target</h2>
          <Field
            label="URL"
            htmlFor="http-check-url"
            hint={
              !validation.ok && url.trim()
                ? validation.error
                : 'This server requests the URL once. Only public http:// and https:// addresses are allowed.'
            }
          >
            <div className="flex gap-2">
              <Input
                id="http-check-url"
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
                  if (event.key === 'Enter') void check();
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
                {sample.replace(/^https:\/\//, '')}
              </button>
            ))}
          </div>

          <div className="mt-4 space-y-1.5">
            <span className="block text-sm font-semibold text-foreground">Method</span>
            <Segmented
              ariaLabel="HTTP method"
              value={method}
              onChange={(value) => setMethod(value as HttpCheckMethod)}
              options={[
                { value: 'GET', label: 'GET' },
                { value: 'HEAD', label: 'HEAD' },
              ]}
            />
            <p className="text-xs leading-relaxed text-muted-foreground">
              GET reads up to 128 KB of the body. HEAD asks for headers only and is lighter, but some servers reject it.
            </p>
          </div>

          <Button size="wide" className="mt-4 w-full" onClick={() => void check()} disabled={loading}>
            {loading ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Activity className="size-4" aria-hidden="true" />}
            {loading ? 'Checking…' : 'Check status and headers'}
          </Button>
          {!config.serverTools ? (
            <p className="mt-2 text-center text-xs text-muted-foreground">Server tools are turned off on this instance.</p>
          ) : null}
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title="HTTP response"
          actions={
            result ? (
              <>
                <Badge tone={statusTone(result.status)} className="max-w-full truncate">
                  {result.status}
                  {result.statusText ? ` ${result.statusText}` : ''}
                </Badge>
                <Badge tone="neutral">{formatElapsed(result.elapsedMs)}</Badge>
                {result.redirects.length > 0 ? <Badge tone="warning">{result.redirects.length} redirects</Badge> : null}
              </>
            ) : null
          }
        >
          {loading ? (
            <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border px-4 text-center text-sm break-all text-muted-foreground">
              <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
              Requesting {method} {url.trim() || 'the URL'}…
            </div>
          ) : error ? (
            <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span className="break-words">{error}</span>
            </div>
          ) : !result ? (
            <EmptyState>Enter an absolute URL, choose GET or HEAD, then press Check. Status, timing, redirects and headers appear here.</EmptyState>
          ) : (
            <div className="min-w-0 space-y-3">
              <section className="rounded-xl border border-border bg-background/60 p-3">
                <dl className="grid gap-2 text-sm">
                  <div className="min-w-0">
                    <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Final URL</dt>
                    <dd className="break-all font-mono text-[13px] text-foreground">{result.finalUrl}</dd>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Time</dt>
                      <dd className="text-foreground">{formatElapsed(result.elapsedMs)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Body read</dt>
                      <dd className="text-foreground">{result.bodyBytes > 0 ? `${result.bodyBytes} bytes` : 'None'}</dd>
                    </div>
                  </div>
                  {result.contentType ? (
                    <div className="min-w-0">
                      <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Content-Type</dt>
                      <dd className="break-all font-mono text-[13px] text-foreground">{result.contentType}</dd>
                    </div>
                  ) : null}
                  {result.server ? (
                    <div className="min-w-0">
                      <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Server</dt>
                      <dd className="break-all font-mono text-[13px] text-foreground">{result.server}</dd>
                    </div>
                  ) : null}
                  {result.redirects.length > 0 ? (
                    <div className="min-w-0">
                      <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Redirect chain</dt>
                      <dd className="break-all font-mono text-[13px] text-foreground">{result.redirects.join(' → ')}</dd>
                    </div>
                  ) : null}
                </dl>
              </section>

              <section>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-foreground">Response headers</h3>
                  <Badge tone="neutral">{result.headers.length}</Badge>
                </div>
                {result.headers.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">No response headers were returned.</p>
                ) : (
                  <ul className="overflow-hidden rounded-xl border border-border">
                    {result.headers.map((header) => (
                      <li key={header.name} className="border-b border-border bg-background/60 px-3 py-2 last:border-b-0">
                        <div className="break-all font-mono text-xs font-semibold text-foreground">{header.name}</div>
                        <div className="break-all font-mono text-[13px] leading-relaxed text-muted-foreground">{header.value || '—'}</div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
