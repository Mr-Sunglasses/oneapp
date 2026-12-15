'use client';

import { Check, LoaderCircle, Search, TriangleAlert } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import meta from './meta';
import {
  DEFAULT_DNS_TYPES,
  DNS_RECORD_TYPES,
  DNS_TYPE_HELP,
  formatDnsResponse,
  normalizeDomain,
  sortRecordTypes,
  type DnsLookupResponse,
  type DnsRecordType,
} from './logic';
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

function RecordValue({ type, value }: { type: DnsRecordType; value: unknown }) {
  if (type === 'MX') {
    const record = value as { priority: number; exchange: string };
    return (
      <span className="break-all">
        <span className="mr-2 inline-block rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground tabular-nums">{record.priority}</span>
        {record.exchange}
      </span>
    );
  }
  if (type === 'TXT') return <span className="break-all whitespace-pre-wrap">{(value as string[]).join('')}</span>;
  if (type === 'SOA') {
    const soa = value as { nsname: string; hostmaster: string; serial: number; refresh: number; retry: number; expire: number; minttl: number };
    return (
      <span className="block space-y-0.5 break-all">
        <span className="block">primary: {soa.nsname}</span>
        <span className="block">hostmaster: {soa.hostmaster}</span>
        <span className="block text-muted-foreground">
          serial {soa.serial} · refresh {soa.refresh}s · retry {soa.retry}s · expire {soa.expire}s · min TTL {soa.minttl}s
        </span>
      </span>
    );
  }
  if (type === 'CAA') {
    const record = value as { critical: number; issue?: string; issuewild?: string; iodef?: string };
    return (
      <span className="break-all">
        {[record.issue && `issue "${record.issue}"`, record.issuewild && `issuewild "${record.issuewild}"`, record.iodef && `iodef "${record.iodef}"`]
          .filter(Boolean)
          .join(' · ') || 'No value'}
        {record.critical ? ' · critical' : ''}
      </span>
    );
  }
  if (type === 'SRV') {
    const record = value as { priority: number; weight: number; port: number; name: string };
    return (
      <span className="break-all">
        <span className="mr-2 rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground tabular-nums">
          {record.priority} {record.weight}
        </span>
        {record.name}:{record.port}
      </span>
    );
  }
  return <span className="break-all">{String(value)}</span>;
}

export default function DnsLookupTool() {
  const { config } = useShell();
  const [name, setName] = useState('example.com');
  const [types, setTypes] = useState<DnsRecordType[]>(DEFAULT_DNS_TYPES);
  const [result, setResult] = useState<DnsLookupResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  const domain = useMemo(() => normalizeDomain(name), [name]);
  const formatted = useMemo(() => (result ? formatDnsResponse(result) : ''), [result]);
  const orderedTypes = useMemo(() => (result ? sortRecordTypes([...Object.keys(result.results), ...Object.keys(result.errors)] as DnsRecordType[]) : []), [result]);

  const toggleType = (type: DnsRecordType) => {
    setTypes((current) => {
      const next = current.includes(type) ? current.filter((item) => item !== type) : [...current, type];
      return sortRecordTypes(next);
    });
  };

  const lookup = async () => {
    if (!domain.ok) {
      setError(domain.error);
      return;
    }
    if (types.length === 0) {
      setError('Choose at least one record type.');
      return;
    }
    const request = ++requestRef.current;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch(`${config.basePath}/api/tools/dns-lookup/lookup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: domain.name, types }),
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
        else if (response.status === 404) setError('DNS lookup is disabled on this instance.');
        else setError(message || 'The lookup failed. Check the domain and try again.');
        return;
      }
      setResult(payload as DnsLookupResponse);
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
          <ShareButton title={`DNS lookup for ${result?.name ?? 'domain'}`} text={formatted || undefined} label="Share" />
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
            htmlFor="dns-name"
            hint={!domain.ok && name.trim() ? domain.error : 'Enter a hostname only — no https://, path or port. This sends the domain name to this server, which queries DNS.'}
          >
            <div className="flex gap-2">
              <Input
                id="dns-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="example.com"
                inputMode="url"
                enterKeyHint="search"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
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
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold tracking-wide text-muted-foreground uppercase">Record types</h2>
            <button
              type="button"
              onClick={() => setTypes(types.length === DNS_RECORD_TYPES.length ? ['A'] : [...DNS_RECORD_TYPES])}
              className="inline-flex min-h-11 cursor-pointer items-center rounded-xl px-2 text-xs font-semibold text-primary hover:bg-primary/8 focus-visible:ring-2 focus-visible:ring-ring outline-none"
            >
              {types.length === DNS_RECORD_TYPES.length ? 'Clear all' : 'Select all'}
            </button>
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="DNS record types">
            {DNS_RECORD_TYPES.map((type) => {
              const selected = types.includes(type);
              return (
                <button
                  key={type}
                  type="button"
                  role="checkbox"
                  aria-checked={selected}
                  title={DNS_TYPE_HELP[type]}
                  onClick={() => toggleType(type)}
                  className={cn(
                    'inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-sm font-bold transition-colors focus-visible:ring-2 focus-visible:ring-ring outline-none',
                    selected
                      ? 'border-primary/40 bg-primary/10 text-primary'
                      : 'border-border bg-background/60 text-muted-foreground hover:text-foreground',
                  )}
                >
                  {selected ? <Check className="size-4" aria-hidden="true" /> : null}
                  {type}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            {types.length > 0 ? types.map((type) => `${type}: ${DNS_TYPE_HELP[type]}`).join(' · ') : 'Choose at least one record type.'}
          </p>
          <Button size="wide" className="mt-4 w-full" onClick={() => void lookup()} disabled={loading}>
            {loading ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Search className="size-4" aria-hidden="true" />}
            {loading ? 'Looking up records…' : 'Look up DNS records'}
          </Button>
          {!config.serverTools ? (
            <p className="mt-2 text-center text-xs text-muted-foreground">Server tools are turned off on this instance.</p>
          ) : null}
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title={result ? `Records for ${result.name}` : 'DNS records'}
          actions={result ? <Badge tone="info">{result.elapsedMs} ms</Badge> : null}
        >
          {loading ? (
            <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border text-sm text-muted-foreground">
              <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
              Asking DNS for {types.join(', ')}…
            </div>
          ) : error ? (
            <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span className="break-words">{error}</span>
            </div>
          ) : !result ? (
            <EmptyState>Enter a domain, choose the record types you need, then press Look up. Results appear here grouped by type.</EmptyState>
          ) : orderedTypes.length === 0 ? (
            <EmptyState>No records were returned for {result.name}.</EmptyState>
          ) : (
            <div className="space-y-3">
              {orderedTypes.map((type) => {
                const raw = result.results[type];
                // SOA is a single record object, while every other type is an array.
                const values = raw === undefined ? undefined : type === 'SOA' ? [raw] : (raw as unknown[]);
                const typeError = result.errors[type];
                return (
                  <section key={type} className="overflow-hidden rounded-xl border border-border">
                    <header className="flex items-center justify-between gap-2 bg-muted/60 px-3 py-2">
                      <h3 className="font-mono text-sm font-bold text-foreground">{type}</h3>
                      <Badge tone={values && values.length > 0 ? 'primary' : 'neutral'}>
                        {values && values.length > 0 ? `${values.length} ${values.length === 1 ? 'record' : 'records'}` : 'None'}
                      </Badge>
                    </header>
                    <div className="bg-background/60 px-3 py-2">
                      {typeError ? (
                        <p className="text-sm text-muted-foreground">{typeError}</p>
                      ) : type === 'SOA' && values && values.length === 1 ? (
                        <div className="font-mono text-[13px] leading-relaxed text-foreground">
                          <RecordValue type={type} value={values[0]} />
                        </div>
                      ) : (
                        <ul className="space-y-1.5">
                          {(values ?? []).map((value, index) => (
                            <li key={index} className="min-w-0 font-mono text-[13px] leading-relaxed text-foreground">
                              <RecordValue type={type} value={value} />
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
