'use client';

import { Building2, CalendarClock, Globe, LoaderCircle, Search, Server, TriangleAlert } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import meta from './meta';
import { formatDomainLookup, formatRdapStatus, normalizeDomain, type DomainLookupResponse } from './logic';
import { usePastedInput } from '@/lib/client/hooks';
import { useShell } from '@/components/shell/ShellContext';
import { cn } from '@/lib/utils';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { PasteButton } from '@/components/tool/PasteButton';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Field } from '@/components/ui/label';

type BadgeTone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info';

function statusTone(status: string): BadgeTone {
  const value = status.toLowerCase();
  if (value.includes('active')) return 'success';
  if (value.includes('hold') || value.includes('pending delete') || value.includes('redemption')) return 'danger';
  if (value.includes('prohibited') || value.includes('pending')) return 'warning';
  return 'neutral';
}

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl border border-border bg-background/60 px-3 py-2">
      <dt className="text-[11px] font-bold tracking-wide text-muted-foreground uppercase">{label}</dt>
      <dd className="mt-0.5 min-w-0 text-sm font-medium break-words text-foreground">{children}</dd>
    </div>
  );
}

export default function DomainLookupTool() {
  const { config } = useShell();
  const prefill = usePastedInput();
  const [name, setName] = useState('example.com');
  const [result, setResult] = useState<DomainLookupResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  useEffect(() => {
    if (prefill !== null) setName(prefill.trim());
  }, [prefill]);

  const domain = useMemo(() => normalizeDomain(name), [name]);
  const formatted = useMemo(() => (result ? formatDomainLookup(result) : ''), [result]);
  const data = result?.found ? result.data : null;
  const nameserverCount = data?.nameservers.length ?? 0;

  const lookup = async () => {
    if (!domain.ok) {
      setError(domain.error);
      return;
    }
    const request = ++requestRef.current;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch(`${config.basePath}/api/tools/domain-lookup/lookup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: domain.name }),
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
        else if (response.status === 429) setError(message || 'Too many lookups. Wait a moment and try again.');
        else if (response.status === 404) setError('Domain lookup is disabled on this instance.');
        else setError(message || 'The lookup failed. Check the domain and try again.');
        return;
      }
      setResult(payload as DomainLookupResponse);
    } catch {
      if (request === requestRef.current) setError('Could not reach the OneApp server. Server lookups need a connection.');
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
  };

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={formatted} label="Copy results" />
          <ShareButton title={`Domain lookup for ${data?.name ?? 'domain'}`} text={formatted || undefined} label="Share" />
          <Button variant="secondary" onClick={() => void lookup()} disabled={loading}>
            {loading ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Search className="size-4" aria-hidden="true" />}
            Lookup
          </Button>
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Domain</h2>
          <Field
            label="Domain name"
            htmlFor="rdap-name"
            hint={
              !domain.ok && name.trim()
                ? domain.error
                : 'Enter a hostname only — no https://, path or port. This sends the domain name to this server, which queries RDAP over HTTPS.'
            }
          >
            <div className="flex gap-2">
              <Input
                id="rdap-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="example.com"
                inputMode="url"
                enterKeyHint="search"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                aria-invalid={!domain.ok && name.trim().length > 0}
                className={cn('font-mono', !domain.ok && name.trim() && 'border-destructive')}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') void lookup();
                }}
              />
              <PasteButton onPaste={(value) => setName(value.trim())} iconOnly label="Paste domain" className="size-11 shrink-0" />
            </div>
          </Field>
          <div className="mt-2 flex flex-wrap gap-2">
            {['example.com', 'github.com', 'cloudflare.com'].map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => setName(sample)}
                className="inline-flex min-h-11 cursor-pointer items-center rounded-full border border-border bg-background/60 px-3.5 font-mono text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring outline-none"
              >
                {sample}
              </button>
            ))}
          </div>
          <Button size="wide" className="mt-4 w-full" onClick={() => void lookup()} disabled={loading}>
            {loading ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Globe className="size-4" aria-hidden="true" />}
            {loading ? 'Looking up domain…' : 'Look up domain'}
          </Button>
          <p className="mt-2 text-center text-xs text-muted-foreground">
            Uses RDAP only — no WHOIS on port 43 and no HTTP request to the domain itself.
          </p>
          {!config.serverTools ? (
            <p className="mt-2 text-center text-xs text-muted-foreground">Server tools are turned off on this instance.</p>
          ) : null}
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title={data ? `Registration for ${data.name}` : 'Domain registration'}
          actions={result?.found ? <Badge tone="info">{result.elapsedMs} ms</Badge> : null}
        >
          {loading ? (
            <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border text-sm text-muted-foreground">
              <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
              Asking RDAP for {domain.ok ? domain.name : 'the domain'}…
            </div>
          ) : error ? (
            <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span className="break-words">{error}</span>
            </div>
          ) : !result ? (
            <EmptyState>Enter a domain and press Look up domain. Registration status, key dates, registrar and nameservers appear here.</EmptyState>
          ) : !result.found ? (
            <EmptyState>{result.message}</EmptyState>
          ) : data ? (
            <div className="space-y-3">
              <section className="rounded-xl border border-border bg-background/60 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Globe className="size-4 text-muted-foreground" aria-hidden="true" />
                  <span className="font-mono text-base font-bold break-all text-foreground">{data.name}</span>
                  {data.unicodeName ? <span className="text-xs break-all text-muted-foreground">{data.unicodeName}</span> : null}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {data.statuses.length > 0 ? (
                    data.statuses.map((status) => (
                      <Badge key={status} tone={statusTone(status)}>
                        {formatRdapStatus(status)}
                      </Badge>
                    ))
                  ) : (
                    <span className="text-sm text-muted-foreground">No status listed by the registry.</span>
                  )}
                </div>
              </section>

              <dl className="grid gap-2 sm:grid-cols-2">
                <DetailRow label="Registrar">
                  {data.registrar ? (
                    <span className="flex items-start gap-1.5">
                      <Building2 className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span className="min-w-0">
                        {data.registrar.name ?? data.registrar.handle}
                        {data.registrar.name && data.registrar.handle ? (
                          <span className="block font-mono text-xs text-muted-foreground">{data.registrar.handle}</span>
                        ) : null}
                      </span>
                    </span>
                  ) : (
                    'Not listed'
                  )}
                </DetailRow>
                <DetailRow label="Nameservers">
                  <span className="flex items-center gap-1.5">
                    <Server className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    {nameserverCount} {nameserverCount === 1 ? 'server' : 'servers'}
                  </span>
                </DetailRow>
              </dl>

              <section className="rounded-xl border border-border">
                <header className="flex items-center gap-2 bg-muted/60 px-3 py-2">
                  <CalendarClock className="size-4 text-muted-foreground" aria-hidden="true" />
                  <h3 className="text-sm font-bold text-foreground">Key dates</h3>
                </header>
                {data.events.length > 0 ? (
                  <ul className="space-y-1.5 bg-background/60 px-3 py-2">
                    {data.events.map((event) => (
                      <li key={event.action} className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="text-muted-foreground">{event.label}</span>
                        <time className="font-mono text-[13px] tabular-nums text-foreground" dateTime={event.date}>
                          {event.date.slice(0, 10)}
                        </time>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="bg-background/60 px-3 py-2 text-sm text-muted-foreground">No dates were published.</p>
                )}
              </section>

              <section className="rounded-xl border border-border">
                <header className="flex items-center gap-2 bg-muted/60 px-3 py-2">
                  <Server className="size-4 text-muted-foreground" aria-hidden="true" />
                  <h3 className="text-sm font-bold text-foreground">Nameservers</h3>
                </header>
                {nameserverCount > 0 ? (
                  <ul className="space-y-1.5 bg-background/60 px-3 py-2">
                    {data.nameservers.map((nameserver) => (
                      <li key={nameserver} className="font-mono text-[13px] break-all text-foreground">
                        {nameserver}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="bg-background/60 px-3 py-2 text-sm text-muted-foreground">No nameservers were published.</p>
                )}
              </section>

              {data.entities.filter((entity) => entity !== data.registrar).length > 0 ? (
                <section className="rounded-xl border border-border">
                  <header className="flex items-center gap-2 bg-muted/60 px-3 py-2">
                    <Building2 className="size-4 text-muted-foreground" aria-hidden="true" />
                    <h3 className="text-sm font-bold text-foreground">Contacts</h3>
                  </header>
                  <ul className="space-y-2 bg-background/60 px-3 py-2">
                    {data.entities
                      .filter((entity) => entity !== data.registrar)
                      .map((entity, index) => (
                        <li key={`${entity.handle}-${index}`} className="min-w-0 text-sm">
                          <span className="block break-all font-medium text-foreground">{entity.name ?? entity.handle}</span>
                          <span className="mt-0.5 flex flex-wrap gap-1">
                            {entity.roles.map((role) => (
                              <Badge key={role} tone="neutral">
                                {role}
                              </Badge>
                            ))}
                            {entity.name && entity.handle ? (
                              <span className="font-mono text-xs text-muted-foreground">{entity.handle}</span>
                            ) : null}
                          </span>
                        </li>
                      ))}
                  </ul>
                </section>
              ) : null}
            </div>
          ) : null}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
