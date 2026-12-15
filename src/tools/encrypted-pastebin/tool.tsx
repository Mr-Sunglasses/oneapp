'use client';

import { LoaderCircle, Lock, Plus, TriangleAlert } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import meta from './meta';
import {
  buildPasteLink,
  createPasteEncryption,
  decryptPaste,
  PASTE_EXPIRY_OPTIONS,
  parsePasteLinkHash,
  pasteApiError,
  type PasteExpiryHours,
} from './logic';
import { useShell } from '@/components/shell/ShellContext';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { Field } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

type View =
  | { kind: 'checking' }
  | { kind: 'create' }
  | { kind: 'read'; id: string; key: string }
  | { kind: 'invalid'; message: string };

type CreatedPaste = { link: string; expiresAt: number };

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

export default function EncryptedPastebinTool() {
  const { config } = useShell();
  const [view, setView] = useState<View>({ kind: 'checking' });
  const [readStatus, setReadStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [readError, setReadError] = useState('');
  const [decryptedText, setDecryptedText] = useState('');
  const [pasteMeta, setPasteMeta] = useState<{ createdAt: number; expiresAt: number } | null>(null);
  const [inputText, setInputText] = useState('');
  const [expiryHours, setExpiryHours] = useState<PasteExpiryHours>(24);
  const [busy, setBusy] = useState(false);
  const [createError, setCreateError] = useState('');
  const [created, setCreated] = useState<CreatedPaste | null>(null);

  useEffect(() => {
    const hash = window.location.hash;
    if (!hash || hash === '#') {
      setView({ kind: 'create' });
      return;
    }
    const parsed = parsePasteLinkHash(hash);
    if (!parsed.ok) {
      setView({ kind: 'invalid', message: parsed.error });
      return;
    }
    setView({ kind: 'read', id: parsed.id, key: parsed.key });
  }, []);

  useEffect(() => {
    if (view.kind !== 'read') return;
    let cancelled = false;
    const { id, key } = view;
    setReadStatus('loading');
    setReadError('');
    setDecryptedText('');
    setPasteMeta(null);

    void (async () => {
      try {
        const response = await fetch(`${config.basePath}/api/tools/encrypted-pastebin/read`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id }),
        });
        const data = await readJson(response);
        if (cancelled) return;
        if (!response.ok) {
          const serverError = typeof data?.error === 'string' ? data.error : undefined;
          setReadError(pasteApiError(response.status, serverError));
          setReadStatus('error');
          return;
        }
        if (!data || data.ok !== true || typeof data.payload !== 'string') {
          setReadError(typeof data?.error === 'string' ? data.error : 'This paste does not exist or has expired.');
          setReadStatus('error');
          return;
        }
        const decrypted = await decryptPaste(data.payload, key);
        if (cancelled) return;
        if (!decrypted.ok) {
          setReadError(decrypted.error);
          setReadStatus('error');
          return;
        }
        setDecryptedText(decrypted.text);
        setPasteMeta({
          createdAt: typeof data.createdAt === 'number' ? data.createdAt : 0,
          expiresAt: typeof data.expiresAt === 'number' ? data.expiresAt : 0,
        });
        setReadStatus('ready');
      } catch {
        if (cancelled) return;
        setReadError('Could not reach the OneApp server. Stored pastes need a connection.');
        setReadStatus('error');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [view, config.basePath]);

  const startNewPaste = () => {
    if (typeof window !== 'undefined' && window.location.hash) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    }
    setView({ kind: 'create' });
    setReadStatus('idle');
    setReadError('');
    setDecryptedText('');
    setPasteMeta(null);
    setCreated(null);
    setCreateError('');
  };

  const createPaste = async () => {
    if (busy) return;
    if (!inputText) {
      setCreateError('Enter some text to create a paste.');
      return;
    }
    setBusy(true);
    setCreateError('');
    setCreated(null);
    try {
      const encrypted = await createPasteEncryption(inputText);
      if (!encrypted.ok) {
        setCreateError(encrypted.error);
        return;
      }
      const response = await fetch(`${config.basePath}/api/tools/encrypted-pastebin/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payload: encrypted.payload, expiresInHours: expiryHours }),
      });
      const data = await readJson(response);
      if (!response.ok) {
        const serverError = typeof data?.error === 'string' ? data.error : undefined;
        setCreateError(pasteApiError(response.status, serverError));
        return;
      }
      if (!data || data.ok !== true || typeof data.id !== 'string' || typeof data.expiresAt !== 'number') {
        setCreateError(typeof data?.error === 'string' ? data.error : 'Could not create the paste. Try again shortly.');
        return;
      }
      const link = `${window.location.origin}${buildPasteLink(config.basePath, data.id, encrypted.key)}`;
      setCreated({ link, expiresAt: data.expiresAt });
      setInputText('');
    } catch {
      setCreateError('Could not reach the OneApp server. Stored pastes need a connection.');
    } finally {
      setBusy(false);
    }
  };

  let actions: ReactNode = null;
  if (view.kind === 'read' && readStatus === 'ready') {
    actions = (
      <>
        <CopyButton value={decryptedText} label="Copy text" />
        <DownloadButton data={decryptedText} filename="paste.txt" label="Download .txt" />
        <ShareButton title="Encrypted paste" text={decryptedText} label="Share text" />
      </>
    );
  } else if (view.kind === 'create' && created) {
    actions = (
      <>
        <CopyButton value={created.link} label="Copy link" />
        <ShareButton title="Encrypted paste link" text={created.link} label="Share link" />
      </>
    );
  }

  return (
    <ToolShell meta={meta} actions={actions}>
      <div className="min-w-0 space-y-4">
        {view.kind === 'checking' ? (
          <section className="rounded-xl border border-border bg-card p-4">
            <p className="text-sm text-muted-foreground">Checking this link…</p>
          </section>
        ) : null}

        {view.kind === 'invalid' ? (
          <section className="rounded-xl border border-border bg-card p-4">
            <h2 className="mb-2 text-sm font-bold tracking-wide text-muted-foreground uppercase">Paste link</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              This link does not contain a valid paste id and decryption key. Ask for the full link, including the part
              after the # symbol.
            </p>
            <Button variant="secondary" className="mt-3 w-full" onClick={startNewPaste}>
              <Plus className="size-4" aria-hidden="true" />
              Create a new paste
            </Button>
          </section>
        ) : null}

        {view.kind === 'read' ? (
          <section className="rounded-xl border border-border bg-card p-4">
            <h2 className="mb-2 text-sm font-bold tracking-wide text-muted-foreground uppercase">Encrypted paste</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Encrypted in your browser; the key stays in the link&apos;s # fragment and is never sent to the server.
              Anyone with the link can read it.
            </p>
            {pasteMeta && pasteMeta.expiresAt > 0 ? (
              <dl className="mt-3 space-y-1.5 rounded-xl border border-border bg-background/60 p-3 text-sm">
                {pasteMeta.createdAt > 0 ? (
                  <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between">
                    <dt className="text-xs text-muted-foreground">Created</dt>
                    <dd className="font-medium">{formatDateTime(pasteMeta.createdAt)}</dd>
                  </div>
                ) : null}
                <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between">
                  <dt className="text-xs text-muted-foreground">Expires</dt>
                  <dd className="font-medium">{formatDateTime(pasteMeta.expiresAt)}</dd>
                </div>
              </dl>
            ) : null}
            <Button variant="secondary" className="mt-3 w-full" onClick={startNewPaste}>
              <Plus className="size-4" aria-hidden="true" />
              Create a new paste
            </Button>
          </section>
        ) : null}

        {view.kind === 'create' ? (
          <section className="rounded-xl border border-border bg-card p-4">
            <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">New paste</h2>
            <Field
              label="Text to encrypt"
              htmlFor="paste-text"
              hint="Encrypted in your browser before uploading. The server only receives unreadable ciphertext."
            >
              <Textarea
                id="paste-text"
                value={inputText}
                onChange={(event) => setInputText(event.target.value)}
                placeholder="Type or paste text to share…"
                rows={8}
                className="min-h-44 font-mono"
                disabled={busy}
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
              />
            </Field>
            <div className="mt-3">
              <Field label="Expires after" htmlFor="paste-expiry">
                <Select
                  id="paste-expiry"
                  value={String(expiryHours)}
                  onChange={(event) => {
                    const next = Number(event.target.value);
                    if (PASTE_EXPIRY_OPTIONS.some((option) => option.hours === next)) {
                      setExpiryHours(next as PasteExpiryHours);
                    }
                  }}
                  disabled={busy}
                >
                  {PASTE_EXPIRY_OPTIONS.map((option) => (
                    <option key={option.hours} value={String(option.hours)}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Button size="wide" className="mt-4 w-full" onClick={() => void createPaste()} disabled={busy || inputText.length === 0}>
              {busy ? (
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Lock className="size-4" aria-hidden="true" />
              )}
              {busy ? 'Encrypting and uploading…' : 'Create encrypted paste'}
            </Button>
            {createError ? (
              <div
                role="alert"
                className="mt-3 flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/8 p-3 text-sm text-destructive"
              >
                <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span className="break-words">{createError}</span>
              </div>
            ) : null}
            {created ? (
              <Button variant="secondary" className="mt-3 w-full" onClick={() => setCreated(null)}>
                <Plus className="size-4" aria-hidden="true" />
                Create another paste
              </Button>
            ) : null}
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
              Encrypted in your browser; the key stays in the link&apos;s # fragment and is never sent to the server.
              Anyone with the link can read it. Expired pastes are deleted automatically.
            </p>
          </section>
        ) : null}
      </div>

      <div className="min-w-0">
        <OutputPanel
          title={view.kind === 'read' ? 'Decrypted text' : 'Share link'}
          actions={
            view.kind === 'read' && readStatus === 'ready' ? (
              <Badge tone="success">Decrypted</Badge>
            ) : created ? (
              <Badge tone="success">Created</Badge>
            ) : null
          }
        >
          {view.kind === 'checking' ? (
            <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border text-sm text-muted-foreground">
              <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
              Checking this link…
            </div>
          ) : view.kind === 'invalid' ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive"
            >
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span className="break-words">{view.message}</span>
            </div>
          ) : view.kind === 'read' ? (
            readStatus === 'loading' || readStatus === 'idle' ? (
              <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border text-sm text-muted-foreground">
                <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
                Decrypting…
              </div>
            ) : readStatus === 'error' ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive"
              >
                <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span className="break-words">{readError}</span>
              </div>
            ) : (
              <div className="space-y-3">
                <Textarea
                  readOnly
                  value={decryptedText}
                  rows={10}
                  aria-label="Decrypted paste text"
                  className="min-h-56 font-mono"
                />
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Decrypted locally in your browser. The server never received the key.
                </p>
              </div>
            )
          ) : created ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-primary/30 bg-primary/8 p-3">
                <p className="text-xs font-semibold text-muted-foreground uppercase">Secret link</p>
                <p className="mt-1 font-mono text-xs leading-relaxed break-all text-foreground">{created.link}</p>
              </div>
              <p className="text-sm text-muted-foreground">
                Expires {formatDateTime(created.expiresAt)}. Copy this link now — the key is only in the link and cannot
                be recovered.
              </p>
            </div>
          ) : (
            <EmptyState>
              Write or paste text, choose an expiry, then create an encrypted paste. The share link appears here.
            </EmptyState>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
