'use client';

import { ImageOff, LoaderCircle, Search, TriangleAlert } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import meta from './meta';
import {
  formatLinkPreviewSummary,
  validateHttpUrl,
  type LinkPreviewResponse,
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

const SAMPLES = ['https://example.com', 'https://www.wikipedia.org', 'https://github.com'];

function MetadataList({ title, rows }: { title: string; rows: Array<{ label: string; value?: string; mono?: boolean }> }) {
  const present = rows.filter((row) => Boolean(row.value));
  if (present.length === 0) return null;
  return (
    <section className="rounded-xl border border-border bg-background/60 p-3">
      <h3 className="mb-2 text-xs font-bold tracking-wide text-muted-foreground uppercase">{title}</h3>
      <dl className="grid gap-2 text-sm">
        {present.map((row) => (
          <div key={row.label} className="min-w-0">
            <dt className="text-xs font-semibold text-muted-foreground">{row.label}</dt>
            <dd className={cn('break-all text-foreground', row.mono && 'font-mono text-[13px]')}>{row.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export default function LinkPreviewTool() {
  const { config } = useShell();
  const prefill = usePastedInput();
  const [url, setUrl] = useState('');
  const [result, setResult] = useState<LinkPreviewResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  useEffect(() => {
    if (prefill !== null) setUrl(prefill.trim());
  }, [prefill]);

  const validation = useMemo(() => validateHttpUrl(url), [url]);
  const summary = useMemo(() => (result ? formatLinkPreviewSummary(result) : ''), [result]);

  const inspect = async () => {
    if (!validation.ok) {
      setError(validation.error);
      return;
    }
    const request = ++requestRef.current;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch(`${config.basePath}/api/tools/link-preview/inspect`, {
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
        else if (response.status === 429) setError(message || 'Too many previews. Wait a moment and try again.');
        else if (response.status === 404) setError('Link preview is disabled on this instance.');
        else setError(message || 'The preview failed. Check the URL and try again.');
        return;
      }
      setResult(payload as LinkPreviewResponse);
    } catch {
      if (request === requestRef.current) setError('Could not reach the OneApp server. Server previews need a connection.');
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
  };

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={summary} label="Copy summary" disabled={!result} />
          <DownloadButton
            data={result ? JSON.stringify(result, null, 2) : null}
            filename="link-preview.json"
            mime="application/json;charset=utf-8"
            label="JSON"
            disabled={!result}
          />
          <ShareButton
            title={`Link preview for ${result?.finalUrl ?? 'URL'}`}
            text={summary || undefined}
            label="Share"
            disabled={!result}
          />
          <Button variant="secondary" onClick={() => void inspect()} disabled={loading}>
            {loading ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Search className="size-4" aria-hidden="true" />}
            Inspect
          </Button>
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Page</h2>
          <Field
            label="URL"
            htmlFor="link-preview-url"
            hint={
              !validation.ok && url.trim()
                ? validation.error
                : 'The server reads up to 256 KB of HTML and extracts preview metadata. Remote images are never loaded.'
            }
          >
            <div className="flex gap-2">
              <Input
                id="link-preview-url"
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
                  if (event.key === 'Enter') void inspect();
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
          <Button size="wide" className="mt-4 w-full" onClick={() => void inspect()} disabled={loading}>
            {loading ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Search className="size-4" aria-hidden="true" />}
            {loading ? 'Inspecting page…' : 'Inspect link preview'}
          </Button>
          {!config.serverTools ? (
            <p className="mt-2 text-center text-xs text-muted-foreground">Server tools are turned off on this instance.</p>
          ) : null}
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title="Preview metadata"
          actions={
            result ? (
              <>
                <Badge tone={result.status >= 200 && result.status <= 299 ? 'success' : 'warning'}>{result.status}</Badge>
                <Badge tone="neutral">{result.fetchedBytes.toLocaleString()} bytes</Badge>
              </>
            ) : null
          }
        >
          {loading ? (
            <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border px-4 text-center text-sm break-all text-muted-foreground">
              <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
              Reading preview metadata from {url.trim() || 'the URL'}…
            </div>
          ) : error ? (
            <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span className="break-words">{error}</span>
            </div>
          ) : !result ? (
            <EmptyState>Enter an absolute URL and press Inspect. Title, description, Open Graph, Twitter Card and favicon metadata appear here.</EmptyState>
          ) : (
            <div className="min-w-0 space-y-3">
              <section className="rounded-xl border border-border bg-background/60 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  {result.siteName ? (
                    <Badge tone="primary" className="max-w-full truncate">
                      {result.siteName}
                    </Badge>
                  ) : null}
                  {result.ogType ? <Badge tone="neutral">{result.ogType}</Badge> : null}
                  {result.lang ? <Badge tone="neutral">{result.lang}</Badge> : null}
                </div>
                <h3 className="mt-3 text-lg leading-snug font-bold break-words text-foreground">
                  {result.title ?? 'No title found'}
                </h3>
                <p className="mt-1 text-sm leading-relaxed break-words text-muted-foreground">
                  {result.description ?? 'No description meta tag was found.'}
                </p>
                <p className="mt-2 break-all font-mono text-xs text-muted-foreground">{result.finalUrl}</p>
                {result.imageUrl ? (
                  <div className="mt-3 min-w-0 rounded-lg border border-dashed border-border bg-muted/40 p-3">
                    <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                      <ImageOff className="size-3.5" aria-hidden="true" />
                      Preview image URL
                    </div>
                    <p className="mt-1 break-all font-mono text-[13px] text-foreground">{result.imageUrl}</p>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      Not loaded here: remote images are blocked by this app’s security policy.
                    </p>
                  </div>
                ) : null}
              </section>

              <MetadataList
                title="Page metadata"
                rows={[
                  { label: 'Page title', value: result.pageTitle },
                  { label: 'Canonical URL', value: result.canonicalUrl, mono: true },
                  { label: 'Favicon URL', value: result.faviconUrl, mono: true },
                  { label: 'Language', value: result.lang },
                ]}
              />

              <MetadataList
                title="Open Graph"
                rows={[
                  { label: 'og:title', value: result.ogTitle },
                  { label: 'og:description', value: result.ogDescription },
                  { label: 'og:image', value: result.ogImage, mono: true },
                  { label: 'og:site_name', value: result.ogSiteName },
                  { label: 'og:type', value: result.ogType },
                  { label: 'og:url', value: result.ogUrl, mono: true },
                ]}
              />

              <MetadataList
                title="Twitter Card"
                rows={[
                  { label: 'twitter:card', value: result.twitterCard },
                  { label: 'twitter:title', value: result.twitterTitle },
                  { label: 'twitter:description', value: result.twitterDescription },
                  { label: 'twitter:image', value: result.twitterImage, mono: true },
                ]}
              />
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
