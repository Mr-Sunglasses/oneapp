'use client';

import { useState } from 'react';
import meta from './meta';
import { claimTimeSummary, decodeJwt, verifyJwtHmac } from './logic';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { PasteButton } from '@/components/tool/PasteButton';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Field } from '@/components/ui/label';

export default function JwtDecoderTool() {
  const [token, setToken] = useState('');
  const [secret, setSecret] = useState('');
  const [verification, setVerification] = useState<string | null>(null);
  const result = decodeJwt(token);

  const verify = async () => {
    setVerification('Checking…');
    const outcome = await verifyJwtHmac(token, secret);
    setVerification(outcome.ok ? (outcome.valid ? 'Signature is valid for this secret.' : 'Signature does NOT match this secret.') : outcome.error);
  };
  const summary = result.ok ? JSON.stringify({ header: result.jwt.header, payload: result.jwt.payload }, null, 2) : '';

  return (
    <ToolShell meta={meta} actions={<><CopyButton value={summary} label="Copy decoded JSON" disabled={!result.ok} /><PasteButton onPaste={(value) => { setToken(value.trim()); setVerification(null); }} label="Paste token" /></>}>
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <Field label="JSON Web Token" htmlFor="jwt-token" hint="The token is decoded locally and never sent anywhere. It is not saved or placed in the URL.">
            <Textarea id="jwt-token" value={token} onChange={(event) => { setToken(event.target.value); setVerification(null); }} rows={6} placeholder="eyJhbGciOiJIUzI1NiIs…" className="font-mono text-sm" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
          </Field>
        </section>
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Verify HS256 / HS384 / HS512</h2>
          <Field label="HMAC secret" htmlFor="jwt-secret"><Input id="jwt-secret" type="password" value={secret} onChange={(event) => setSecret(event.target.value)} autoComplete="off" className="font-mono" /></Field>
          <button type="button" onClick={() => void verify()} disabled={!result.ok || !secret} className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">Verify signature</button>
          {verification ? <p role="status" className="mt-3 rounded-xl border border-border bg-background/60 px-3 py-2 text-sm">{verification}</p> : null}
          <p className="mt-2 text-xs text-muted-foreground">Only HMAC signatures can be verified without the issuer’s public key. Decoding always works for any algorithm.</p>
        </section>
      </div>
      <div className="min-w-0">
        <OutputPanel title="Decoded token" actions={result.ok ? <Badge tone={result.jwt.algorithm.startsWith('HS') ? 'primary' : 'warning'}>{result.jwt.algorithm}</Badge> : null}>
          {!token.trim() ? <EmptyState>Paste a JWT to inspect its header, payload and expiry claims.</EmptyState> : !result.ok ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">{result.error}</div>
          ) : (
            <div className="space-y-3">
              <div><p className="mb-1 text-xs font-bold text-muted-foreground uppercase">Header</p><pre className="overflow-auto rounded-xl border border-border bg-background/60 p-3 font-mono text-xs">{JSON.stringify(result.jwt.header, null, 2)}</pre></div>
              <div><p className="mb-1 text-xs font-bold text-muted-foreground uppercase">Payload</p><pre className="max-h-[22rem] overflow-auto rounded-xl border border-border bg-background/60 p-3 font-mono text-xs">{JSON.stringify(result.jwt.payload, null, 2)}</pre></div>
              {claimTimeSummary(result.jwt.payload).length ? (
                <div className="space-y-1">{claimTimeSummary(result.jwt.payload).map((item) => <div key={item.claim} className="flex justify-between gap-2 rounded-lg border border-border px-3 py-2 text-xs"><span className="font-semibold text-muted-foreground">{item.claim}</span><span className="font-mono break-all">{item.value}</span></div>)}</div>
              ) : null}
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
