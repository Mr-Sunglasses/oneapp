'use client';

import { useEffect, useState } from 'react';
import meta from './meta';
import { generateTotp } from './logic';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Field } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';

export default function TotpGeneratorTool() {
  const [secret, setSecret] = useState('');
  const [digits, setDigits] = useState(6);
  const [period, setPeriod] = useState(30);
  const [algorithm, setAlgorithm] = useState<'SHA1' | 'SHA256' | 'SHA512'>('SHA1');
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const hasSecret = secret.trim().length > 0;
  const result = now === null || !hasSecret ? null : generateTotp({ secret, digits, period, algorithm }, now);
  const formatted = result?.ok ? result.code.replace(/(\d{3})(?=\d)/g, '$1 ') : '';

  return (
    <ToolShell meta={meta} actions={<><CopyButton value={result?.ok ? result.code : ''} label="Copy code" /></>}>
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <Field label="Base32 secret" htmlFor="totp-secret" hint="Enter your Base32 secret, for example JBSWY3DPEHPK3PXP. Spaces and hyphens are ignored. The secret stays in memory only and is never stored."><Input id="totp-secret" value={secret} onChange={(event) => setSecret(event.target.value)} placeholder="JBSWY3DPEHPK3PXP" className="font-mono" autoCapitalize="off" autoCorrect="off" spellCheck={false} /></Field>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <Field label="Digits" htmlFor="totp-digits"><Select id="totp-digits" value={digits} onChange={(event) => setDigits(Number(event.target.value))}>{[6, 7, 8].map((item) => <option key={item}>{item}</option>)}</Select></Field>
            <Field label="Period (s)" htmlFor="totp-period"><Select id="totp-period" value={period} onChange={(event) => setPeriod(Number(event.target.value))}>{[15, 30, 60, 90].map((item) => <option key={item}>{item}</option>)}</Select></Field>
            <Field label="Algorithm" htmlFor="totp-algorithm"><Select id="totp-algorithm" value={algorithm} onChange={(event) => setAlgorithm(event.target.value as typeof algorithm)}><option>SHA1</option><option>SHA256</option><option>SHA512</option></Select></Field>
          </div>
        </section>
      </div>
      <div className="min-w-0">
        <OutputPanel title="Current code" actions={result?.ok ? <Badge tone={result.remaining <= 5 ? 'warning' : 'success'}>{result.remaining}s left</Badge> : null}>
          {now === null ? <div className="h-24 animate-pulse rounded-xl bg-muted" /> : !hasSecret ? <EmptyState>Enter a Base32 secret to generate a one-time code.</EmptyState> : !result ? <div className="h-24 animate-pulse rounded-xl bg-muted" /> : !result.ok ? <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">{result.error}</div> : (
            <div className="rounded-xl bg-primary/8 p-5 text-center">
              <p className="font-mono text-4xl font-extrabold tracking-[0.15em] tabular-nums select-all">{formatted}</p>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-[width] duration-1000" style={{ width: `${(result.remaining / period) * 100}%` }} /></div>
              <p className="mt-2 text-xs text-muted-foreground">{algorithm} · {digits} digits · {period}s period</p>
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
