'use client';

import { Link2, LoaderCircle, TriangleAlert } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import meta from './meta';
import {
  buildShortLink,
  SHORT_EXPIRY_OPTIONS,
  shortenApiError,
  validateShortenUrl,
  type ShortExpiryDays,
} from './logic';
import { usePastedInput } from '@/lib/client/hooks';
import { useShell } from '@/components/shell/ShellContext';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { PasteButton } from '@/components/tool/PasteButton';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Field } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

type ShortLinkResult = { shortUrl: string; expiresAt: number };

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

export default function UrlShortenerTool() {
  const { config } = useShell();
  const prefill = usePastedInput();
  const [url, setUrl] = useState('');
  const [expiryDays, setExpiryDays] = useState<ShortExpiryDays>(30);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<ShortLinkResult | null>(null);

  useEffect(() => {
    if (prefill !== null) setUrl(prefill);
  }, [prefill]);

  const shorten = async () => {
    if (busy) return;
    const validation = validateShortenUrl(url);
    if (!validation.ok) {
      setError(validation.error);
      setResult(null);
      return;
    }
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const response = await fetch(`${config.basePath}/api/tools/url-shortener/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: validation.url, expiresInDays: expiryDays }),
      });
      const data = await readJson(response);
      if (!response.ok) {
        const serverError = typeof data?.error === 'string' ? data.error : undefined;
        setError(shortenApiError(response.status, serverError));
        return;
      }
      if (
        !data ||
        data.ok !== true ||
        typeof data.code !== 'string' ||
        typeof data.expiresAt !== 'number'
      ) {
        setError(typeof data?.error === 'string' ? data.error : 'Could not create the short link. Try again shortly.');
        return;
      }
      const shortUrl = `${window.location.origin}${buildShortLink(config.basePath, data.code)}`;
      setResult({ shortUrl, expiresAt: data.expiresAt });
    } catch {
      setError('Could not reach the OneApp server. Short links need a connection.');
    } finally {
      setBusy(false);
    }
  };

  let actions: ReactNode = null;
  if (result) {
    actions = (
      <>
        <CopyButton value={result.shortUrl} label="Copy short link" />
        <ShareButton title="Short link" text={result.shortUrl} label="Share short link" />
      </>
    );
  }

  return (
    <ToolShell meta={meta} actions={actions}>
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Shorten a link</h2>
          <Field
            label="Long URL"
            htmlFor="url-shortener-url"
            hint="Only http:// and https:// links can be shortened. Links expire automatically and stop redirecting."
          >
            <div className="flex gap-2">
              <Input
                id="url-shortener-url"
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                placeholder="https://example.com/a/very/long/link"
                inputMode="url"
                enterKeyHint="go"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                className="font-mono"
                disabled={busy}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') void shorten();
                }}
              />
              <PasteButton
                onPaste={(value) => setUrl(value.trim())}
                iconOnly
                label="Paste URL"
                className="size-11 shrink-0"
              />
            </div>
          </Field>
          <div className="mt-3">
            <Field label="Expires after" htmlFor="url-shortener-expiry">
              <Select
                id="url-shortener-expiry"
                value={String(expiryDays)}
                onChange={(event) => {
                  const next = Number(event.target.value);
                  if (SHORT_EXPIRY_OPTIONS.some((option) => option.days === next)) {
                    setExpiryDays(next as ShortExpiryDays);
                  }
                }}
                disabled={busy}
              >
                {SHORT_EXPIRY_OPTIONS.map((option) => (
                  <option key={option.days} value={String(option.days)}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Button size="wide" className="mt-4 w-full" onClick={() => void shorten()} disabled={busy || url.trim().length === 0}>
            {busy ? (
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Link2 className="size-4" aria-hidden="true" />
            )}
            {busy ? 'Shortening…' : 'Shorten URL'}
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
            Short links are public. Only shorten links you trust, and remember anyone with the link can follow it until
            it expires.
          </p>
          {!config.serverTools ? (
            <p className="mt-2 text-center text-xs text-muted-foreground">Server tools are turned off on this instance.</p>
          ) : null}
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title="Short link"
          actions={result ? <Badge tone="success">Ready</Badge> : null}
        >
          {result ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-primary/30 bg-primary/8 p-3">
                <p className="text-xs font-semibold text-muted-foreground uppercase">Short link</p>
                <p className="mt-1 font-mono text-sm leading-relaxed break-all text-foreground">{result.shortUrl}</p>
              </div>
              <p className="text-sm text-muted-foreground">
                Expires {formatDateTime(result.expiresAt)}. After that the short link stops redirecting and is deleted
                automatically.
              </p>
            </div>
          ) : (
            <EmptyState>Paste a long link, choose how long it should work, then press Shorten URL.</EmptyState>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
