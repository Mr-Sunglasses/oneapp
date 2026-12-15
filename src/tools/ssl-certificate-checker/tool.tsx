'use client';

import { CalendarClock, Fingerprint, KeyRound, LoaderCircle, LockKeyhole, ShieldCheck, TriangleAlert } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import meta from './meta';
import {
  CERTIFICATE_STATUS_LABELS,
  formatCertificateSummary,
  normalizeDomain,
  type CertificateCheckResponse,
  type CertificateDetails,
  type CertificateStatus,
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

const STATUS_TONES: Record<CertificateStatus, BadgeTone> = {
  valid: 'success',
  expiring: 'warning',
  expired: 'danger',
  invalid: 'danger',
};

function Detail({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="min-w-0 rounded-xl border border-border bg-background/60 px-3 py-2">
      <dt className="text-[11px] font-bold tracking-wide text-muted-foreground uppercase">{label}</dt>
      <dd className={cn('mt-0.5 min-w-0 text-sm font-medium break-words text-foreground', mono && 'font-mono text-[13px]')}>
        {value || '—'}
      </dd>
    </div>
  );
}

function daysLabel(details: CertificateDetails): string {
  if (details.daysRemaining === null) return 'Unknown';
  if (details.daysRemaining < 0) return `Expired ${Math.abs(details.daysRemaining)} days ago`;
  return `${details.daysRemaining} days left`;
}

export default function SslCertificateCheckerTool() {
  const { config } = useShell();
  const prefill = usePastedInput();
  const [host, setHost] = useState('example.com');
  const [result, setResult] = useState<CertificateCheckResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  useEffect(() => {
    if (prefill !== null) setHost(prefill.trim());
  }, [prefill]);

  const domain = useMemo(() => normalizeDomain(host), [host]);
  const formatted = useMemo(() => (result ? formatCertificateSummary(result) : ''), [result]);
  const certificate = result?.ok ? result.certificate : null;

  const check = async () => {
    if (!domain.ok) {
      setError(domain.error);
      return;
    }
    const request = ++requestRef.current;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch(`${config.basePath}/api/tools/ssl-certificate-checker/check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ host: domain.name }),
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
        else if (response.status === 404) setError('SSL certificate checker is disabled on this instance.');
        else setError(message || 'The certificate check failed. Check the hostname and try again.');
        return;
      }
      setResult(payload as CertificateCheckResponse);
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
          <ShareButton title={`SSL certificate check for ${result?.host ?? 'host'}`} text={formatted || undefined} label="Share" />
          <Button variant="secondary" onClick={() => void check()} disabled={loading}>
            {loading ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <ShieldCheck className="size-4" aria-hidden="true" />}
            Check
          </Button>
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Hostname</h2>
          <Field
            label="Hostname"
            htmlFor="ssl-host"
            hint={
              !domain.ok && host.trim()
                ? domain.error
                : 'Enter a hostname only — no https://, path or port. This server resolves the name, checks every address, then reads the certificate on port 443.'
            }
          >
            <div className="flex gap-2">
              <Input
                id="ssl-host"
                value={host}
                onChange={(event) => setHost(event.target.value)}
                placeholder="example.com"
                inputMode="url"
                enterKeyHint="search"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                aria-invalid={!domain.ok && host.trim().length > 0}
                className={cn('font-mono', !domain.ok && host.trim() && 'border-destructive')}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') void check();
                }}
              />
              <PasteButton onPaste={(value) => setHost(value.trim())} iconOnly label="Paste hostname" className="size-11 shrink-0" />
            </div>
          </Field>
          <div className="mt-2 flex flex-wrap gap-2">
            {['example.com', 'github.com', 'cloudflare.com'].map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => setHost(sample)}
                className="inline-flex min-h-11 cursor-pointer items-center rounded-full border border-border bg-background/60 px-3.5 font-mono text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring outline-none"
              >
                {sample}
              </button>
            ))}
          </div>
          <Button size="wide" className="mt-4 w-full" onClick={() => void check()} disabled={loading}>
            {loading ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <LockKeyhole className="size-4" aria-hidden="true" />}
            {loading ? 'Reading certificate…' : 'Check certificate'}
          </Button>
          <p className="mt-2 text-center text-xs text-muted-foreground">
            Only port 443 is checked and no HTTP request is made. Expired or self-signed certificates are still shown, with a warning.
          </p>
          {!config.serverTools ? (
            <p className="mt-2 text-center text-xs text-muted-foreground">Server tools are turned off on this instance.</p>
          ) : null}
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title={result?.ok ? `Certificate for ${result.host}` : 'Certificate'}
          actions={result?.ok ? <Badge tone={STATUS_TONES[result.status]}>{CERTIFICATE_STATUS_LABELS[result.status]}</Badge> : null}
        >
          {loading ? (
            <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border text-sm text-muted-foreground">
              <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
              Connecting to {domain.ok ? domain.name : 'the host'} on port 443…
            </div>
          ) : error ? (
            <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span className="break-words">{error}</span>
            </div>
          ) : !result ? (
            <EmptyState>Enter a hostname and press Check certificate. Issuer, validity, names, fingerprint and TLS details appear here.</EmptyState>
          ) : !result.ok ? (
            <div className="space-y-3">
              <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-300">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span className="break-words">{result.message}</span>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                A connection can fail because the host has no TLS service on port 443, the name does not resolve, or the address is
                blocked as private.
              </p>
            </div>
          ) : certificate ? (
            <div className="space-y-3">
              <section className="rounded-xl border border-border bg-background/60 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <ShieldCheck
                    className={cn(
                      'size-5',
                      result.status === 'valid' ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400',
                    )}
                    aria-hidden="true"
                  />
                  <span className="text-base font-bold break-all text-foreground">{result.host}</span>
                  <Badge tone={STATUS_TONES[result.status]}>{CERTIFICATE_STATUS_LABELS[result.status]}</Badge>
                  <Badge tone={certificate.authorized ? 'success' : 'danger'}>
                    {certificate.authorized ? 'Trusted' : 'Not trusted'}
                  </Badge>
                </div>
                {!certificate.authorized && certificate.authorizationError ? (
                  <p className="mt-2 rounded-lg border border-destructive/25 bg-destructive/8 px-2.5 py-1.5 text-sm text-destructive">
                    {certificate.authorizationError}
                  </p>
                ) : null}
              </section>

              <dl className="grid gap-2 sm:grid-cols-2">
                <Detail label="Subject" value={certificate.subjectCommonName} />
                <Detail label="Issuer" value={[certificate.issuerOrganization, certificate.issuerCommonName].filter(Boolean).join(' — ')} />
                <Detail label="Valid from" value={certificate.validFrom ? certificate.validFrom.slice(0, 10) : ''} />
                <Detail label="Valid to" value={`${certificate.validTo ? certificate.validTo.slice(0, 10) : ''}${certificate.validTo ? ` · ${daysLabel(certificate)}` : ''}`} />
                <Detail label="TLS" value={[certificate.protocol, certificate.cipher].filter(Boolean).join(' / ')} />
                <Detail label="Chain length" value={String(certificate.chainLength)} />
              </dl>

              <section className="rounded-xl border border-border">
                <header className="flex items-center gap-2 bg-muted/60 px-3 py-2">
                  <CalendarClock className="size-4 text-muted-foreground" aria-hidden="true" />
                  <h3 className="text-sm font-bold text-foreground">Validity</h3>
                </header>
                <div className="bg-background/60 px-3 py-2 text-sm">
                  <p className="text-foreground">
                    {certificate.validFrom ? certificate.validFrom.slice(0, 10) : 'Unknown'} →{' '}
                    {certificate.validTo ? certificate.validTo.slice(0, 10) : 'Unknown'}
                  </p>
                  <p className={cn('mt-0.5 text-muted-foreground', result.status === 'expired' && 'text-destructive')}>{daysLabel(certificate)}</p>
                </div>
              </section>

              <section className="rounded-xl border border-border">
                <header className="flex items-center justify-between gap-2 bg-muted/60 px-3 py-2">
                  <span className="flex items-center gap-2">
                    <KeyRound className="size-4 text-muted-foreground" aria-hidden="true" />
                    <h3 className="text-sm font-bold text-foreground">Subject alternative names</h3>
                  </span>
                  <Badge tone="neutral">{certificate.subjectAltNames.length}</Badge>
                </header>
                {certificate.subjectAltNames.length > 0 ? (
                  <ul className="flex flex-wrap gap-1.5 bg-background/60 px-3 py-2">
                    {certificate.subjectAltNames.map((name) => (
                      <li key={name} className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs break-all text-foreground">
                        {name}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="bg-background/60 px-3 py-2 text-sm text-muted-foreground">No SAN extension was found.</p>
                )}
              </section>

              <section className="rounded-xl border border-border">
                <header className="flex items-center gap-2 bg-muted/60 px-3 py-2">
                  <Fingerprint className="size-4 text-muted-foreground" aria-hidden="true" />
                  <h3 className="text-sm font-bold text-foreground">Identifiers</h3>
                </header>
                <dl className="space-y-2 bg-background/60 px-3 py-2">
                  <div className="min-w-0">
                    <dt className="text-[11px] font-bold tracking-wide text-muted-foreground uppercase">SHA-256 fingerprint</dt>
                    <dd className="font-mono text-[12px] leading-relaxed break-all text-foreground">{certificate.fingerprint256 || '—'}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-[11px] font-bold tracking-wide text-muted-foreground uppercase">Serial number</dt>
                    <dd className="font-mono text-[12px] leading-relaxed break-all text-foreground">{certificate.serialNumber || '—'}</dd>
                  </div>
                </dl>
              </section>
            </div>
          ) : null}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
