'use client';

import { AtSign, Inbox, KeyRound, LoaderCircle, MailCheck, Search, ShieldCheck, TriangleAlert } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import meta from './meta';
import {
  CHECK_STATUS_LABELS,
  formatEmailDnsResponse,
  normalizeDomain,
  type CheckStatus,
  type EmailDnsResponse,
} from './logic';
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

const STATUS_TONES: Record<CheckStatus, BadgeTone> = {
  pass: 'success',
  issue: 'warning',
  missing: 'neutral',
  error: 'danger',
  skipped: 'neutral',
};

function Issues({ issues }: { issues: string[] }) {
  if (issues.length === 0) return null;
  return (
    <ul className="mt-1.5 space-y-1">
      {issues.map((issue) => (
        <li key={issue} className="flex items-start gap-1.5 text-xs leading-relaxed text-amber-800 dark:text-amber-300">
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span className="break-words">{issue}</span>
        </li>
      ))}
    </ul>
  );
}

function CheckSection({
  icon,
  title,
  status,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  status: CheckStatus;
  children: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-border">
      <header className="flex flex-wrap items-center justify-between gap-2 bg-muted/60 px-3 py-2">
        <h3 className="flex items-center gap-2 text-sm font-bold text-foreground">
          {icon}
          {title}
        </h3>
        <Badge tone={STATUS_TONES[status]}>{CHECK_STATUS_LABELS[status]}</Badge>
      </header>
      <div className="min-w-0 bg-background/60 px-3 py-2 text-sm">{children}</div>
    </section>
  );
}

export default function EmailDnsCheckTool() {
  const { config } = useShell();
  const prefill = usePastedInput();
  const [domainInput, setDomainInput] = useState('example.com');
  const [selector, setSelector] = useState('default');
  const [result, setResult] = useState<EmailDnsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  useEffect(() => {
    if (prefill !== null) setDomainInput(prefill.trim());
  }, [prefill]);

  const domain = useMemo(() => normalizeDomain(domainInput), [domainInput]);
  const formatted = useMemo(() => (result ? formatEmailDnsResponse(result) : ''), [result]);
  const selectorValid = useMemo(() => {
    const value = selector.trim();
    return value.length === 0 || /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(value);
  }, [selector]);

  const run = async () => {
    if (!domain.ok) {
      setError(domain.error);
      return;
    }
    if (!selectorValid) {
      setError('Enter one DKIM selector label, for example default or selector1, or leave it blank to skip DKIM.');
      return;
    }
    const request = ++requestRef.current;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch(`${config.basePath}/api/tools/email-dns-check/check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain: domain.name, selector: selector.trim() || undefined }),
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
        else if (response.status === 404) setError('Email DNS check is disabled on this instance.');
        else setError(message || 'The email DNS check failed. Check the domain and try again.');
        return;
      }
      setResult(payload as EmailDnsResponse);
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
          <ShareButton title={`Email DNS check for ${result?.domain ?? 'domain'}`} text={formatted || undefined} label="Share" />
          <Button variant="secondary" onClick={() => void run()} disabled={loading}>
            {loading ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <MailCheck className="size-4" aria-hidden="true" />}
            Check
          </Button>
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Domain</h2>
          <div className="space-y-3">
            <Field
              label="Domain name"
              htmlFor="email-dns-domain"
              hint={
                !domain.ok && domainInput.trim()
                  ? domain.error
                  : 'Enter the domain used in email addresses — no https://, path or @ sign. This server resolves its DNS records.'
              }
            >
              <div className="flex gap-2">
                <Input
                  id="email-dns-domain"
                  value={domainInput}
                  onChange={(event) => setDomainInput(event.target.value)}
                  placeholder="example.com"
                  inputMode="url"
                  enterKeyHint="search"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  aria-invalid={!domain.ok && domainInput.trim().length > 0}
                  className={cn('font-mono', !domain.ok && domainInput.trim() && 'border-destructive')}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') void run();
                  }}
                />
                <PasteButton onPaste={(value) => setDomainInput(value.trim())} iconOnly label="Paste domain" className="size-11 shrink-0" />
              </div>
            </Field>
            <Field
              label="DKIM selector"
              htmlFor="email-dns-selector"
              hint={
                !selectorValid
                  ? 'Use one label such as default or selector1, or leave it blank to skip DKIM.'
                  : 'Leave blank to skip the DKIM lookup. Common selectors are default, selector1 and google.'
              }
            >
              <Input
                id="email-dns-selector"
                value={selector}
                onChange={(event) => setSelector(event.target.value)}
                placeholder="default"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                aria-invalid={!selectorValid}
                className={cn('font-mono', !selectorValid && 'border-destructive')}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') void run();
                }}
              />
            </Field>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {['example.com', 'github.com', 'cloudflare.com'].map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => setDomainInput(sample)}
                className="inline-flex min-h-11 cursor-pointer items-center rounded-full border border-border bg-background/60 px-3.5 font-mono text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring outline-none"
              >
                {sample}
              </button>
            ))}
          </div>
          <Button size="wide" className="mt-4 w-full" onClick={() => void run()} disabled={loading}>
            {loading ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Search className="size-4" aria-hidden="true" />}
            {loading ? 'Checking email DNS…' : 'Check email DNS'}
          </Button>
          <p className="mt-2 text-center text-xs text-muted-foreground">
            Read-only DNS queries for MX, SPF (TXT at the root), DMARC (_dmarc) and DKIM. No email is sent.
          </p>
          {!config.serverTools ? (
            <p className="mt-2 text-center text-xs text-muted-foreground">Server tools are turned off on this instance.</p>
          ) : null}
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title={result ? `Email DNS for ${result.domain}` : 'Email DNS records'}
          actions={result ? <Badge tone="info">{result.elapsedMs} ms</Badge> : null}
        >
          {loading ? (
            <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border text-sm text-muted-foreground">
              <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
              Querying MX, SPF, DMARC and DKIM…
            </div>
          ) : error ? (
            <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span className="break-words">{error}</span>
            </div>
          ) : !result ? (
            <EmptyState>Enter a domain and press Check email DNS. MX, SPF, DMARC and DKIM results appear here with a pass, issue or missing badge.</EmptyState>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5" aria-label="Result summary">
                {(Object.keys(result.summary) as CheckStatus[])
                  .filter((status) => result.summary[status] > 0)
                  .map((status) => (
                    <Badge key={status} tone={STATUS_TONES[status]}>
                      {result.summary[status]} {CHECK_STATUS_LABELS[status].toLowerCase()}
                    </Badge>
                  ))}
              </div>

              <CheckSection icon={<Inbox className="size-4 text-muted-foreground" aria-hidden="true" />} title="MX records" status={result.mx.status}>
                {result.mx.records.length > 0 ? (
                  <ul className="space-y-1.5">
                    {result.mx.records.map((record) => (
                      <li key={`${record.priority}-${record.exchange}`} className="min-w-0 font-mono text-[13px] break-all">
                        <span className="mr-2 rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground tabular-nums">{record.priority}</span>
                        {record.exchange}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {result.mx.message ? <p className="text-muted-foreground">{result.mx.message}</p> : null}
              </CheckSection>

              <CheckSection icon={<AtSign className="size-4 text-muted-foreground" aria-hidden="true" />} title="SPF" status={result.spf.status}>
                {result.spf.records.map((record) => (
                  <p key={record} className="font-mono text-[13px] leading-relaxed break-all">
                    {record}
                  </p>
                ))}
                {result.spf.all ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    All mechanism: <span className="font-mono text-foreground">{result.spf.all}</span>
                  </p>
                ) : null}
                <Issues issues={result.spf.issues} />
                {result.spf.message ? <p className="text-muted-foreground">{result.spf.message}</p> : null}
              </CheckSection>

              <CheckSection icon={<ShieldCheck className="size-4 text-muted-foreground" aria-hidden="true" />} title="DMARC" status={result.dmarc.status}>
                {result.dmarc.record ? (
                  <p className="font-mono text-[13px] leading-relaxed break-all">{result.dmarc.record}</p>
                ) : null}
                {result.dmarc.policy ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Policy: <span className="font-mono text-foreground">{result.dmarc.policy}</span>
                    {result.dmarc.pct !== undefined ? ` · pct ${result.dmarc.pct}` : ''}
                  </p>
                ) : null}
                {result.dmarc.rua.length > 0 ? (
                  <p className="mt-1 text-xs break-all text-muted-foreground">Reports to: {result.dmarc.rua.join(', ')}</p>
                ) : null}
                <Issues issues={result.dmarc.issues} />
                {result.dmarc.message ? <p className="text-muted-foreground">{result.dmarc.message}</p> : null}
              </CheckSection>

              <CheckSection icon={<KeyRound className="size-4 text-muted-foreground" aria-hidden="true" />} title="DKIM" status={result.dkim.status}>
                {result.dkim.selector ? (
                  <p className="text-xs text-muted-foreground">
                    Selector: <span className="font-mono text-foreground">{result.dkim.selector}</span>
                  </p>
                ) : null}
                {result.dkim.record ? (
                  <p className="mt-1 font-mono text-[13px] leading-relaxed break-all">{result.dkim.record}</p>
                ) : null}
                {result.dkim.keyType || result.dkim.keyBytes !== undefined ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {result.dkim.keyType ? `Key type: ${result.dkim.keyType}` : ''}
                    {result.dkim.keyType && result.dkim.keyBytes !== undefined ? ' · ' : ''}
                    {result.dkim.keyBytes !== undefined ? `Key block ≈ ${result.dkim.keyBytes} bytes` : ''}
                  </p>
                ) : null}
                <Issues issues={result.dkim.issues} />
                {result.dkim.message ? <p className="text-muted-foreground">{result.dkim.message}</p> : null}
              </CheckSection>

              <p className="text-xs leading-relaxed text-muted-foreground">
                This checks published DNS records only. It cannot confirm that messages are signed, delivered or accepted by receivers.
              </p>
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
