'use client';

import { Info, LoaderCircle, MapPin, Network, TriangleAlert } from 'lucide-react';
import { useRef, useState } from 'react';
import meta from './meta';
import { formatIpResponse, IP_FAMILY_LABELS, type WhatsMyIpResponse } from './logic';
import { useShell } from '@/components/shell/ShellContext';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export default function WhatsMyIpTool() {
  const { config } = useShell();
  const [result, setResult] = useState<WhatsMyIpResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  const formatted = result ? formatIpResponse(result) : '';

  const check = async () => {
    const request = ++requestRef.current;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch(`${config.basePath}/api/tools/whats-my-ip/check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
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
        else if (response.status === 429) setError(message || 'Too many requests. Wait a moment and try again.');
        else if (response.status === 404) setError("What's my IP is disabled on this instance.");
        else setError(message || 'The server could not answer. Try again shortly.');
        return;
      }
      setResult(payload as WhatsMyIpResponse);
    } catch {
      if (request === requestRef.current) setError('Could not reach the OneApp server. This tool needs a connection.');
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
  };

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={result?.known ? result.ip : ''} label="Copy IP" />
          <ShareButton title="What's my IP" text={formatted || undefined} label="Share" />
          <Button variant="secondary" onClick={() => void check()} disabled={loading}>
            {loading ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <MapPin className="size-4" aria-hidden="true" />}
            Check my IP
          </Button>
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Your connection</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            This asks the OneApp server which address your request came from. Nothing is stored and no third-party service is contacted.
          </p>
          <Button size="wide" className="mt-4 w-full" onClick={() => void check()} disabled={loading}>
            {loading ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Network className="size-4" aria-hidden="true" />}
            {loading ? 'Asking the server…' : 'Check my IP'}
          </Button>
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-border bg-background/60 p-3">
            <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <p className="min-w-0 text-xs leading-relaxed text-muted-foreground">
              If OneApp runs behind a reverse proxy, set <span className="font-mono text-foreground">TRUST_PROXY_HOPS</span> to the
              number of proxies in front of it. Without that, the server cannot see your address and this tool reports it as unknown.
            </p>
          </div>
          {!config.serverTools ? (
            <p className="mt-2 text-center text-xs text-muted-foreground">Server tools are turned off on this instance.</p>
          ) : null}
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title="Your IP address"
          actions={result?.known ? <Badge tone="info">{IP_FAMILY_LABELS[result.family]}</Badge> : null}
        >
          {loading ? (
            <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border text-sm text-muted-foreground">
              <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
              Asking this server for your address…
            </div>
          ) : error ? (
            <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span className="break-words">{error}</span>
            </div>
          ) : !result ? (
            <EmptyState>Press Check my IP to see the address this server sees for your connection, and whether it comes from a trusted proxy.</EmptyState>
          ) : result.known ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-border bg-background/60 p-4 text-center">
                <p className="font-mono text-2xl leading-tight font-bold break-all text-foreground sm:text-3xl">{result.ip}</p>
                <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
                  <Badge tone="primary">{IP_FAMILY_LABELS[result.family]}</Badge>
                  <Badge tone={result.trustProxy ? 'success' : 'warning'}>
                    {result.trustProxy ? 'Trusted proxy configured' : 'No trusted proxy configured'}
                  </Badge>
                </div>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {result.trustProxy
                  ? 'This address was read from the proxy headers your instance trusts. A proxy can add headers, so only the configured number of hops is used.'
                  : 'This is the address of the connection as seen by the server. If a proxy sits in front of OneApp, configure TRUST_PROXY_HOPS so the original client address can be resolved.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-300">
                <p className="flex items-start gap-2">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <span className="break-words">{result.message ?? 'The server could not determine your IP address.'}</span>
                </p>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Without trusted proxy information the server intentionally does not guess, because forwarded headers can be spoofed by
                clients. See your reverse proxy documentation for how to pass the client address.
              </p>
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
