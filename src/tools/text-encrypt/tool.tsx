'use client';

import { useState } from 'react';
import meta from './meta';
import { decryptText, encryptText, PBKDF2_ITERATIONS } from './logic';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Field } from '@/components/ui/label';

export default function TextEncryptTool() {
  const [mode, setMode] = useState<'encrypt' | 'decrypt'>('encrypt');
  const [input, setInput] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [output, setOutput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true); setError(null); setOutput('');
    try {
      const result = mode === 'encrypt' ? await encryptText(input, passphrase) : await decryptText(input, passphrase);
      if (result.ok) setOutput(result.output); else setError(result.error);
    } catch (caught) {
      setError(caught instanceof Error && caught.message ? caught.message : 'Could not complete the operation. Check your input and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell meta={meta} actions={<CopyButton value={output} label="Copy output" disabled={!output} />}>
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <div className="flex gap-2"><button type="button" onClick={() => { setMode('encrypt'); setOutput(''); setError(null); }} className={`min-h-11 flex-1 rounded-xl border px-3 text-sm font-semibold ${mode === 'encrypt' ? 'border-primary/40 bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}>Encrypt</button><button type="button" onClick={() => { setMode('decrypt'); setOutput(''); setError(null); }} className={`min-h-11 flex-1 rounded-xl border px-3 text-sm font-semibold ${mode === 'decrypt' ? 'border-primary/40 bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}>Decrypt</button></div>
          <div className="mt-3"><Field label={mode === 'encrypt' ? 'Plain text' : 'Encrypted payload'} htmlFor="crypt-input"><Textarea id="crypt-input" value={input} onChange={(event) => setInput(event.target.value)} rows={6} className="font-mono text-sm" autoCapitalize="off" autoCorrect="off" spellCheck={false} /></Field></div>
          <div className="mt-3"><Field label="Passphrase" htmlFor="crypt-pass" hint="At least 8 characters. There is no recovery if you forget it."><Input id="crypt-pass" type="password" value={passphrase} onChange={(event) => setPassphrase(event.target.value)} autoComplete="off" /></Field></div>
          <button type="button" onClick={() => void run()} disabled={busy || !input || !passphrase} className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">{busy ? 'Working…' : mode === 'encrypt' ? 'Encrypt text' : 'Decrypt text'}</button>
        </section>
      </div>
      <div className="min-w-0">
        <OutputPanel title="Output" actions={output ? <Badge tone="success">Ready</Badge> : null}>
          {error ? <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">{error}</div> : output ? <pre role="region" aria-label="Encryption output" tabIndex={0} className="max-h-[30rem] overflow-auto rounded-xl border border-border bg-background/60 p-4 font-mono text-xs leading-relaxed break-all whitespace-pre-wrap">{output}</pre> : <EmptyState>Enter text and a passphrase, then press {mode === 'encrypt' ? 'Encrypt' : 'Decrypt'}.</EmptyState>}
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">AES-256-GCM with PBKDF2-SHA-256 ({PBKDF2_ITERATIONS.toLocaleString('en-US')} iterations). Runs locally in Web Crypto; nothing is stored or transmitted.</p>
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
