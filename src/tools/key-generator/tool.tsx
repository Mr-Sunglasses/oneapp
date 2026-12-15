'use client';

import { LoaderCircle, ShieldAlert } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import meta from './meta';
import {
  DEFAULT_KEY_OPTIONS,
  EC_CURVES,
  KEY_ALGORITHMS,
  RSA_HASHES,
  RSA_MODULUS_PRESETS,
  RSA_PURPOSES,
  algorithmLabel,
  detectEd25519Support,
  generateKeyPair,
  normalizeKeyOptions,
  type GeneratedKeyPair,
  type KeyAlgorithm,
  type KeyOptions,
} from './logic';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { Select } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/label';

type Ed25519Support = 'checking' | 'supported' | 'unsupported';

const ALGORITHM_LABELS: Record<KeyAlgorithm, string> = {
  rsa: 'RSA',
  ecdsa: 'ECDSA',
  ed25519: 'Ed25519',
};

function KeyBlock({
  title,
  badge,
  children,
  actions,
  warning,
}: {
  title: string;
  badge?: ReactNode;
  children: ReactNode;
  actions: ReactNode;
  warning?: string;
}) {
  return (
    <div className="min-w-0 rounded-xl border border-border bg-background/60 p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold tracking-wide text-muted-foreground uppercase">{title}</p>
        {badge}
      </div>
      {warning ? (
        <p className="mb-2 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-2 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
          <ShieldAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          {warning}
        </p>
      ) : null}
      <pre className="max-h-64 overflow-auto rounded-xl border border-border bg-card p-3 font-mono text-xs leading-relaxed break-all whitespace-pre-wrap select-all">
        {children}
      </pre>
      <div className="mt-2 flex flex-wrap gap-2">{actions}</div>
    </div>
  );
}

export default function KeyGeneratorTool() {
  const [options, setOptions] = useState<KeyOptions>(() => ({ ...DEFAULT_KEY_OPTIONS }));
  const [result, setResult] = useState<GeneratedKeyPair | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ed25519, setEd25519] = useState<Ed25519Support>('checking');
  const requestRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    void detectEd25519Support().then((supported) => {
      if (!cancelled) setEd25519(supported ? 'supported' : 'unsupported');
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const update = <K extends keyof KeyOptions>(key: K, value: KeyOptions[K]) => {
    requestRef.current += 1;
    setBusy(false);
    setOptions((current) => ({ ...current, [key]: value }));
    setResult(null);
    setError(null);
  };

  const summary = useMemo(() => algorithmLabel(normalizeKeyOptions(options)), [options]);

  const generate = async () => {
    const request = ++requestRef.current;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const pair = await generateKeyPair(options);
      if (request === requestRef.current) setResult(pair);
    } catch (reason) {
      if (request !== requestRef.current) return;
      setError(reason instanceof Error && reason.message ? reason.message : 'Key generation failed. Try a different algorithm or reload the page.');
    } finally {
      if (request === requestRef.current) setBusy(false);
    }
  };

  return (
    <ToolShell meta={meta}>
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Key type</h2>
          <div className="space-y-3">
            <Field label="Algorithm" htmlFor="key-algorithm" hint={summary}>
              <Select
                id="key-algorithm"
                value={options.algorithm}
                onChange={(event) => update('algorithm', event.target.value as KeyAlgorithm)}
              >
                {KEY_ALGORITHMS.map((algorithm) => (
                  <option key={algorithm} value={algorithm} disabled={algorithm === 'ed25519' && ed25519 === 'unsupported'}>
                    {ALGORITHM_LABELS[algorithm]}
                    {algorithm === 'ed25519' && ed25519 === 'unsupported' ? ' (not supported here)' : ''}
                  </option>
                ))}
              </Select>
            </Field>

            {options.algorithm === 'rsa' ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Modulus" htmlFor="key-rsa-size" hint="4096-bit generation can take a few seconds.">
                  <Select
                    id="key-rsa-size"
                    value={options.rsaModulusLength}
                    onChange={(event) => update('rsaModulusLength', Number(event.target.value) as KeyOptions['rsaModulusLength'])}
                  >
                    {RSA_MODULUS_PRESETS.map((size) => (
                      <option key={size} value={size}>
                        {size} bits
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Hash" htmlFor="key-rsa-hash" hint="Used by the signing or encryption scheme.">
                  <Select
                    id="key-rsa-hash"
                    value={options.rsaHash}
                    onChange={(event) => update('rsaHash', event.target.value as KeyOptions['rsaHash'])}
                  >
                    {RSA_HASHES.map((hash) => (
                      <option key={hash} value={hash}>
                        {hash}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Purpose" htmlFor="key-rsa-purpose" hint="RSA-OAEP keys can only encrypt and decrypt." className="sm:col-span-2">
                  <Select
                    id="key-rsa-purpose"
                    value={options.rsaPurpose}
                    onChange={(event) => update('rsaPurpose', event.target.value as KeyOptions['rsaPurpose'])}
                  >
                    {RSA_PURPOSES.map((purpose) => (
                      <option key={purpose} value={purpose}>
                        {purpose === 'signing' ? 'Signing and verification' : 'Encryption and decryption (RSA-OAEP)'}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
            ) : null}

            {options.algorithm === 'ecdsa' ? (
              <Field label="Curve" htmlFor="key-ec-curve" hint="P-256 is the common default; P-384 gives a larger, slower key.">
                <Select
                  id="key-ec-curve"
                  value={options.ecCurve}
                  onChange={(event) => update('ecCurve', event.target.value as KeyOptions['ecCurve'])}
                >
                  {EC_CURVES.map((curve) => (
                    <option key={curve} value={curve}>
                      {curve}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : null}

            {options.algorithm === 'ed25519' ? (
              <div
                role="status"
                className={
                  ed25519 === 'unsupported'
                    ? 'rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-sm leading-relaxed text-amber-900 dark:text-amber-200'
                    : 'rounded-xl border border-border bg-background/60 px-3 py-2.5 text-sm leading-relaxed text-muted-foreground'
                }
              >
                {ed25519 === 'checking'
                  ? 'Checking whether this browser supports Ed25519 in Web Crypto…'
                  : ed25519 === 'supported'
                    ? 'Ed25519 is supported here: fast, compact signatures. The public key exports as a 32-byte raw key inside SPKI.'
                    : 'This browser does not expose Ed25519 in Web Crypto. Choose RSA or ECDSA, or use a current browser over HTTPS.'}
              </div>
            ) : null}

            <Field
              label="SSH comment (optional)"
              htmlFor="key-comment"
              hint="Appended to the OpenSSH public key line, e.g. laptop or an email address. It is not part of the key."
            >
              <Input
                id="key-comment"
                value={options.comment}
                onChange={(event) => update('comment', event.target.value)}
                placeholder="user@host"
                maxLength={100}
                autoComplete="off"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
              />
            </Field>

            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
              <p className="flex items-start gap-2">
                <ShieldAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Private keys stay only in this tab: never saved, uploaded or put in the URL. Copying or downloading a private key is your responsibility.
                  Passphrase-encrypted PKCS#8 export is not offered here; use OpenSSL or your SSH client if you need it.
                </span>
              </p>
            </div>

            <Button
              className="w-full"
              size="wide"
              onClick={() => void generate()}
              disabled={busy || (options.algorithm === 'ed25519' && ed25519 !== 'supported')}
            >
              {busy ? (
                <>
                  <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                  Generating keys…
                </>
              ) : result ? (
                'Generate new key pair'
              ) : (
                'Generate key pair'
              )}
            </Button>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Generated locally with <code className="rounded bg-muted px-1 py-0.5">crypto.subtle.generateKey</code>. The private key is extractable in this tab so it can be exported; nothing leaves the browser.
            </p>
          </div>
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel title="Key pair" actions={result ? <Badge tone="primary">{result.algorithm === 'ed25519' ? 'Ed25519' : result.algorithm === 'ecdsa' ? 'ECDSA' : 'RSA'}</Badge> : null}>
          {error ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              {error}
            </div>
          ) : !result ? (
            <EmptyState>
              Choose an algorithm and press Generate. The public PEM, private PEM and OpenSSH public key line appear here — the private key never leaves this device.
            </EmptyState>
          ) : (
            <div className="space-y-3">
              <p className="text-xs leading-relaxed text-muted-foreground">{result.label}. Generated in this tab; nothing is uploaded.</p>
              <KeyBlock
                title="Private key · PKCS#8 PEM"
                badge={<Badge tone="danger">Secret</Badge>}
                warning="This unencrypted private key can impersonate you. Download only to a protected location, keep it out of shared folders, and clear your clipboard after use."
                actions={
                  <>
                    <CopyButton value={result.privateKeyPem} label="Copy private key" />
                    <DownloadButton data={result.privateKeyPem} filename={result.filenames.privatePem} label="Download private .pem" />
                  </>
                }
              >
                {result.privateKeyPem}
              </KeyBlock>

              <KeyBlock
                title="Public key · SPKI PEM"
                badge={<Badge tone="neutral">Shareable</Badge>}
                actions={
                  <>
                    <CopyButton value={result.publicKeyPem} label="Copy public key" />
                    <DownloadButton data={result.publicKeyPem} filename={result.filenames.publicPem} label="Download public .pem" />
                  </>
                }
              >
                {result.publicKeyPem}
              </KeyBlock>

              {result.sshApplicable ? (
                <KeyBlock
                  title="OpenSSH public key"
                  badge={<Badge tone="success">Authorized keys</Badge>}
                  actions={
                    <>
                      <CopyButton value={result.sshPublicKey} label="Copy OpenSSH key" />
                      <DownloadButton data={`${result.sshPublicKey}\n`} filename={result.filenames.publicSsh} label="Download .pub" />
                    </>
                  }
                >
                  {result.sshPublicKey}
                </KeyBlock>
              ) : (
                <p className="rounded-xl border border-border bg-background/60 p-3 text-xs leading-relaxed text-muted-foreground">
                  This is an RSA-OAEP encryption key, so it cannot sign SSH logins. Choose the signing purpose, ECDSA or Ed25519 for an authorized_keys entry.
                </p>
              )}

              {result.sshApplicable ? (
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Add the OpenSSH line to <code className="rounded bg-muted px-1 py-0.5">~/.ssh/authorized_keys</code> on the server. Keep the private key in a file only your user can read, for example{' '}
                  <code className="rounded bg-muted px-1 py-0.5">chmod 600</code>.
                </p>
              ) : null}
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
