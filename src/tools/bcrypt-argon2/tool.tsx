'use client';

import * as Comlink from 'comlink';
import { Eye, EyeOff, LoaderCircle, ShieldCheck, ShieldX } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import meta from './meta';
import {
  ALGORITHM_HELP,
  ALGORITHM_LABELS,
  ARGON2_HASH_LENGTH_PRESETS,
  ARGON2_ITERATION_PRESETS,
  ARGON2_LIMITS,
  ARGON2_MEMORY_PRESETS,
  ARGON2_PARALLELISM_PRESETS,
  BCRYPT_DEFAULT_COST,
  BCRYPT_MAX_BYTES,
  BCRYPT_MAX_COST,
  BCRYPT_MIN_COST,
  DEFAULT_ARGON2_OPTIONS,
  PASSWORD_ALGORITHMS,
  formatArgon2Memory,
  summarizeEncodedHash,
  summarizeOptions,
  utf8ByteLength,
  validatePassword,
  validateVerifyRequest,
  type Argon2Options,
  type PasswordAlgorithm,
  type PasswordWorkerApi,
} from './logic';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { PasteButton } from '@/components/tool/PasteButton';
import { Segmented } from '@/components/ui/segmented';
import { Select } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/label';

type Mode = 'hash' | 'verify';

function PasswordInput({
  id,
  value,
  onChange,
  placeholder,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input
        id={id}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        className="pr-14 font-mono"
      />
      <Button
        variant="ghost"
        size="icon"
        onClick={() => setVisible((current) => !current)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        className="absolute top-0 right-0 h-11 w-11"
      >
        {visible ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
      </Button>
    </div>
  );
}

export default function BcryptArgon2Tool() {
  const [mode, setMode] = useState<Mode>('hash');
  const [algorithm, setAlgorithm] = useState<PasswordAlgorithm>('argon2id');
  const [password, setPassword] = useState('');
  const [bcryptCost, setBcryptCost] = useState(BCRYPT_DEFAULT_COST);
  const [argon2, setArgon2] = useState<Argon2Options>(() => ({ ...DEFAULT_ARGON2_OPTIONS }));
  const [hash, setHash] = useState('');
  const [hashSummary, setHashSummary] = useState('');
  const [verifyHash, setVerifyHash] = useState('');
  const [verification, setVerification] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const workerRef = useRef<Worker | null>(null);
  const apiRef = useRef<Comlink.Remote<PasswordWorkerApi> | null>(null);
  const requestRef = useRef(0);

  useEffect(() => {
    return () => {
      apiRef.current?.[Comlink.releaseProxy]?.();
      workerRef.current?.terminate();
      workerRef.current = null;
      apiRef.current = null;
    };
  }, []);

  const getApi = useCallback(() => {
    if (!apiRef.current) {
      const worker = new Worker(new URL('./worker.ts', import.meta.url));
      workerRef.current = worker;
      apiRef.current = Comlink.wrap<PasswordWorkerApi>(worker);
    }
    return apiRef.current;
  }, []);

  const cancelPending = () => {
    requestRef.current += 1;
    setBusy(false);
  };

  const resetResult = () => {
    cancelPending();
    setHash('');
    setHashSummary('');
    setVerification(null);
    setError(null);
  };

  const passwordValidation = useMemo(() => validatePassword(password, algorithm), [password, algorithm]);
  const passwordBytes = useMemo(() => utf8ByteLength(password), [password]);
  const bcryptTooLong = algorithm === 'bcrypt' && passwordBytes > BCRYPT_MAX_BYTES;
  const verifyValidation = useMemo(() => validateVerifyRequest(password, verifyHash), [password, verifyHash]);
  const verifySummary = useMemo(() => summarizeEncodedHash(verifyHash), [verifyHash]);
  const optionsSummary = summarizeOptions(algorithm, bcryptCost, argon2);

  const runHash = async () => {
    if (!passwordValidation.ok) {
      setError(passwordValidation.error);
      return;
    }
    const request = ++requestRef.current;
    setBusy(true);
    setError(null);
    setHash('');
    setHashSummary('');
    try {
      const value = await getApi().hash({ algorithm, password, bcryptCost, argon2 });
      if (request !== requestRef.current) return;
      setHash(value);
      setHashSummary(summarizeOptions(algorithm, bcryptCost, argon2));
    } catch (reason) {
      if (request !== requestRef.current) return;
      setError(reason instanceof Error && reason.message ? reason.message : 'Hashing failed in the background worker. Try reloading the page.');
    } finally {
      if (request === requestRef.current) setBusy(false);
    }
  };

  const runVerify = async () => {
    if (!verifyValidation.ok) {
      setError(verifyValidation.error);
      setVerification(null);
      return;
    }
    const request = ++requestRef.current;
    setBusy(true);
    setError(null);
    setVerification(null);
    try {
      const valid = await getApi().verify({ password, hash: verifyHash.trim() });
      if (request !== requestRef.current) return;
      setVerification(valid);
    } catch {
      if (request !== requestRef.current) return;
      setError('Could not verify that hash. Check the encoded value and try again.');
    } finally {
      if (request === requestRef.current) setBusy(false);
    }
  };

  const switchMode = (next: Mode) => {
    cancelPending();
    setMode(next);
    setError(null);
    setVerification(null);
  };

  return (
    <ToolShell meta={meta} actions={<CopyButton value={mode === 'hash' ? hash : ''} label="Copy hash" disabled={!hash} />}>
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Password</h2>
          <Segmented
            ariaLabel="bcrypt or Argon2 mode"
            value={mode}
            onChange={switchMode}
            options={[
              { value: 'hash', label: 'Hash' },
              { value: 'verify', label: 'Verify' },
            ]}
          />
          <div className="mt-3 space-y-3">
            <Field
              label="Password"
              htmlFor="password-hash-input"
              hint={
                bcryptTooLong
                  ? `bcrypt only uses the first ${BCRYPT_MAX_BYTES} bytes; this password is ${passwordBytes} bytes. Shorten it or choose Argon2.`
                  : `${passwordBytes} byte${passwordBytes === 1 ? '' : 's'}. The password stays in this tab and is never saved or sent.`
              }
            >
              <PasswordInput id="password-hash-input" value={password} onChange={(value) => { setPassword(value); resetResult(); }} placeholder="Password to hash or check" />
            </Field>
            <PasteButton onPaste={(value) => { setPassword(value); resetResult(); }} label="Paste password" />
            {mode === 'verify' ? (
              <Field
                label="Encoded hash"
                htmlFor="password-verify-hash"
                hint="bcrypt ($2b$…) or Argon2 PHC ($argon2id$v=19$m=…,t=…,p=…$salt$hash)."
              >
                <Textarea
                  id="password-verify-hash"
                  value={verifyHash}
                  onChange={(event) => { setVerifyHash(event.target.value); resetResult(); }}
                  placeholder="$argon2id$v=19$m=32768,t=3,p=1$…"
                  rows={4}
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  className="min-h-24 font-mono text-sm"
                />
              </Field>
            ) : null}
          </div>
        </section>

        {mode === 'hash' ? (
          <section className="rounded-xl border border-border bg-card p-4">
            <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Algorithm and cost</h2>
            <div className="space-y-3">
              <Field label="Algorithm" htmlFor="password-algorithm" hint={ALGORITHM_HELP[algorithm]}>
                <Select id="password-algorithm" value={algorithm} onChange={(event) => { setAlgorithm(event.target.value as PasswordAlgorithm); resetResult(); }}>
                  {PASSWORD_ALGORITHMS.map((item) => (
                    <option key={item} value={item}>
                      {ALGORITHM_LABELS[item]}
                    </option>
                  ))}
                </Select>
              </Field>

              {algorithm === 'bcrypt' ? (
                <Field
                  label="Cost factor"
                  htmlFor="bcrypt-cost"
                  hint={`2^${bcryptCost} rounds. ${BCRYPT_DEFAULT_COST} is a safe default; higher is slower and stronger.`}
                >
                  <Select id="bcrypt-cost" value={bcryptCost} onChange={(event) => { setBcryptCost(Number(event.target.value)); resetResult(); }}>
                    {Array.from({ length: BCRYPT_MAX_COST - BCRYPT_MIN_COST + 1 }, (_, index) => BCRYPT_MIN_COST + index)
                      .filter((cost) => cost >= 10)
                      .map((cost) => (
                        <option key={cost} value={cost}>
                          {cost}
                        </option>
                      ))}
                  </Select>
                </Field>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field label="Memory" htmlFor="argon2-memory" hint="Higher memory makes GPU cracking much more expensive.">
                    <Select
                      id="argon2-memory"
                      value={argon2.memoryKiB}
                      onChange={(event) => { setArgon2((current) => ({ ...current, memoryKiB: Number(event.target.value) })); resetResult(); }}
                    >
                      {ARGON2_MEMORY_PRESETS.map((memory) => (
                        <option key={memory} value={memory}>
                          {formatArgon2Memory(memory)}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Iterations" htmlFor="argon2-iterations" hint={`1–${ARGON2_LIMITS.iterations.max} passes over memory.`}>
                    <Select
                      id="argon2-iterations"
                      value={argon2.iterations}
                      onChange={(event) => { setArgon2((current) => ({ ...current, iterations: Number(event.target.value) })); resetResult(); }}
                    >
                      {ARGON2_ITERATION_PRESETS.map((iterations) => (
                        <option key={iterations} value={iterations}>
                          {iterations}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Parallelism" htmlFor="argon2-parallelism" hint="Lanes computed in parallel.">
                    <Select
                      id="argon2-parallelism"
                      value={argon2.parallelism}
                      onChange={(event) => { setArgon2((current) => ({ ...current, parallelism: Number(event.target.value) })); resetResult(); }}
                    >
                      {ARGON2_PARALLELISM_PRESETS.map((parallelism) => (
                        <option key={parallelism} value={parallelism}>
                          {parallelism}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Hash length" htmlFor="argon2-length" hint="Raw output size before Base64 encoding.">
                    <Select
                      id="argon2-length"
                      value={argon2.hashLength}
                      onChange={(event) => { setArgon2((current) => ({ ...current, hashLength: Number(event.target.value) })); resetResult(); }}
                    >
                      {ARGON2_HASH_LENGTH_PRESETS.map((length) => (
                        <option key={length} value={length}>
                          {length} bytes
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>
              )}

              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
                {algorithm === 'bcrypt'
                  ? `bcrypt ignores everything after ${BCRYPT_MAX_BYTES} bytes. Long passphrases are rejected instead of being silently truncated.`
                  : 'A fresh random 16-byte salt is generated for every hash. Store the full encoded string — it contains the salt and parameters.'}
              </div>

              <Button className="w-full" size="wide" onClick={() => void runHash()} disabled={busy || !passwordValidation.ok}>
                {busy ? (
                  <>
                    <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                    Hashing…
                  </>
                ) : (
                  `Hash with ${ALGORITHM_LABELS[algorithm]}`
                )}
              </Button>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Runs locally in a Web Worker so the page stays responsive. Nothing is stored, logged or sent to a server.
              </p>
            </div>
          </section>
        ) : (
          <section className="rounded-xl border border-border bg-card p-4">
            <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Check a password</h2>
            <p className="mb-3 text-sm leading-relaxed text-muted-foreground">
              Verification uses the parameters embedded in the encoded hash. bcrypt hashes up to cost 15 and Argon2 v=19 hashes within the memory, iteration and lane limits are supported.
            </p>
            <Button className="w-full" size="wide" onClick={() => void runVerify()} disabled={busy || !verifyValidation.ok}>
              {busy ? (
                <>
                  <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                  Verifying…
                </>
              ) : (
                'Verify password'
              )}
            </Button>
            {!verifyValidation.ok && (password.length > 0 || verifyHash.length > 0) ? (
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{verifyValidation.error}</p>
            ) : null}
          </section>
        )}
      </div>

      <div className="min-w-0">
        <OutputPanel
          title={mode === 'hash' ? 'Encoded hash' : 'Verification result'}
          actions={
            mode === 'hash' && hash ? (
              <Badge tone="primary">{ALGORITHM_LABELS[algorithm]}</Badge>
            ) : verification === true ? (
              <Badge tone="success">
                <ShieldCheck className="size-3.5" aria-hidden="true" />
                Matches
              </Badge>
            ) : verification === false ? (
              <Badge tone="danger">
                <ShieldX className="size-3.5" aria-hidden="true" />
                Does not match
              </Badge>
            ) : null
          }
        >
          {error ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              {error}
            </div>
          ) : mode === 'hash' ? (
            hash ? (
              <div className="space-y-3">
                <div className="rounded-xl border border-border bg-background/70 p-4">
                  <p className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{hashSummary}</p>
                  <code className="block font-mono text-sm leading-relaxed break-all text-foreground select-all">{hash}</code>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Copy the whole encoded string. The salt and cost parameters are part of it, so verification needs no extra state.
                </p>
              </div>
            ) : (
              <EmptyState>
                Choose an algorithm and press Hash. {optionsSummary} will run in a worker; the result appears here.
                {busy ? ' Hashing now…' : ''}
              </EmptyState>
            )
          ) : verification !== null ? (
            <div
              role="status"
              className={
                verification
                  ? 'rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm leading-relaxed text-emerald-900 dark:text-emerald-200'
                  : 'rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm leading-relaxed text-destructive'
              }
            >
              {verification ? 'The password matches this encoded hash.' : 'The password does not match this encoded hash.'}
              {verifySummary ? <span className="mt-2 block text-xs opacity-80">{verifySummary}</span> : null}
            </div>
          ) : (
            <EmptyState>Paste a password and an encoded hash, then press Verify. The check runs locally.</EmptyState>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
