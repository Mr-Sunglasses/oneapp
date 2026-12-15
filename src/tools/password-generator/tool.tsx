'use client';

import { RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import meta from './meta';
import {
  DEFAULT_PASSPHRASE_OPTIONS,
  DEFAULT_PASSWORD_OPTIONS,
  generatePassphrase,
  generatePassword,
  strengthFromEntropy,
  type GenerationResult,
  type PassphraseOptions,
  type PasswordOptions,
} from './logic';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Segmented } from '@/components/ui/segmented';
import { Switch } from '@/components/ui/switch';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

function ToggleRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-border px-3 py-2">
      <div className="min-w-0">
        <p className="text-sm font-semibold">{label}</p>
        {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      </div>
      <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
    </div>
  );
}

export default function PasswordGeneratorTool() {
  const [mode, setMode] = useState<'password' | 'passphrase'>('password');
  const [passwordOptions, setPasswordOptions] = useState<PasswordOptions>(DEFAULT_PASSWORD_OPTIONS);
  const [passphraseOptions, setPassphraseOptions] = useState<PassphraseOptions>(DEFAULT_PASSPHRASE_OPTIONS);
  const [nonce, setNonce] = useState(0);
  const [result, setResult] = useState<GenerationResult | null>(null);

  // Generated after mount so server and client markup always match; sensitive
  // values are never persisted or put in the URL.
  useEffect(() => {
    setResult(
      mode === 'password'
        ? generatePassword(passwordOptions)
        : generatePassphrase(passphraseOptions),
    );
  }, [mode, passwordOptions, passphraseOptions, nonce]);

  const value = result?.ok ? result.value : '';
  const strength = result?.ok ? strengthFromEntropy(result.entropyBits) : null;
  const updatePassword = <K extends keyof PasswordOptions>(key: K, next: PasswordOptions[K]) =>
    setPasswordOptions((current) => ({ ...current, [key]: next }));
  const updatePassphrase = <K extends keyof PassphraseOptions>(key: K, next: PassphraseOptions[K]) =>
    setPassphraseOptions((current) => ({ ...current, [key]: next }));

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={value} label="Copy" />
          <Button variant="secondary" onClick={() => setNonce((n) => n + 1)}>
            <RefreshCw className="size-4" aria-hidden="true" />
            Regenerate
          </Button>
          <ShareButton title={mode === 'password' ? 'Generated password' : 'Generated passphrase'} text={value || undefined} label="Share" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Type</h2>
          <Segmented
            ariaLabel="Generator type"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'password', label: 'Random password' },
              { value: 'passphrase', label: 'Passphrase' },
            ]}
          />
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Options</h2>
          {mode === 'password' ? (
            <div className="space-y-3">
              <div>
                <label htmlFor="password-length" className="flex items-center justify-between text-sm font-semibold">
                  <span>Length</span>
                  <span className="rounded-lg bg-muted px-2 py-0.5 text-sm tabular-nums">{passwordOptions.length}</span>
                </label>
                <input
                  id="password-length"
                  type="range"
                  min={8}
                  max={64}
                  step={1}
                  value={passwordOptions.length}
                  onChange={(event) => updatePassword('length', Number(event.target.value))}
                  className="mt-1 h-11 w-full cursor-pointer accent-[var(--primary)]"
                />
                <div className="flex justify-between text-[11px] text-muted-foreground">
                  <span>8</span>
                  <span>64</span>
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <ToggleRow label="Lowercase" hint="a–z" checked={passwordOptions.lowercase} onChange={(v) => updatePassword('lowercase', v)} />
                <ToggleRow label="Uppercase" hint="A–Z" checked={passwordOptions.uppercase} onChange={(v) => updatePassword('uppercase', v)} />
                <ToggleRow label="Digits" hint="0–9" checked={passwordOptions.digits} onChange={(v) => updatePassword('digits', v)} />
                <ToggleRow label="Symbols" hint="!@#$…" checked={passwordOptions.symbols} onChange={(v) => updatePassword('symbols', v)} />
                <div className="sm:col-span-2">
                  <ToggleRow
                    label="Exclude look-alike characters"
                    hint="Removes i, l, 1, L, o, 0, O and similar"
                    checked={passwordOptions.excludeAmbiguous}
                    onChange={(v) => updatePassword('excludeAmbiguous', v)}
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label htmlFor="passphrase-words" className="flex items-center justify-between text-sm font-semibold">
                  <span>Words</span>
                  <span className="rounded-lg bg-muted px-2 py-0.5 text-sm tabular-nums">{passphraseOptions.words}</span>
                </label>
                <input
                  id="passphrase-words"
                  type="range"
                  min={3}
                  max={10}
                  step={1}
                  value={passphraseOptions.words}
                  onChange={(event) => updatePassphrase('words', Number(event.target.value))}
                  className="mt-1 h-11 w-full cursor-pointer accent-[var(--primary)]"
                />
                <div className="flex justify-between text-[11px] text-muted-foreground">
                  <span>3</span>
                  <span>10</span>
                </div>
              </div>
              <div>
                <label htmlFor="passphrase-separator" className="mb-1.5 block text-sm font-semibold">Separator</label>
                <Select
                  id="passphrase-separator"
                  value={passphraseOptions.separator}
                  onChange={(event) => updatePassphrase('separator', event.target.value)}
                >
                  <option value="-">Hyphen (word-word)</option>
                  <option value=".">Full stop (word.word)</option>
                  <option value=" ">Space (word word)</option>
                  <option value="_">Underscore (word_word)</option>
                </Select>
              </div>
              <ToggleRow label="Capitalise each word" checked={passphraseOptions.capitalize} onChange={(v) => updatePassphrase('capitalize', v)} />
              <ToggleRow
                label="Add a random digit"
                hint="Appended at the end"
                checked={passphraseOptions.includeNumber}
                onChange={(v) => updatePassphrase('includeNumber', v)}
              />
            </div>
          )}
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title={mode === 'password' ? 'Your password' : 'Your passphrase'}
          actions={strength && result?.ok ? <Badge tone={strength.tone}>{strength.label}</Badge> : null}
        >
          {!result ? (
            <div className="h-28 animate-pulse rounded-xl bg-muted" aria-label="Generating" />
          ) : !result.ok ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              {result.error}
            </div>
          ) : (
            <>
              <div className="rounded-xl border border-border bg-background/70 p-4">
                <p className="font-mono text-xl leading-relaxed font-semibold break-all text-foreground select-all sm:text-2xl">
                  {result.value}
                </p>
              </div>
              <div className="mt-3">
                <div className="flex gap-1.5" aria-hidden="true">
                  {[1, 2, 3, 4].map((level) => (
                    <span
                      key={level}
                      className={cn(
                        'h-2 flex-1 rounded-full bg-muted',
                        strength && level <= strength.level && (
                          strength.level === 1
                            ? 'bg-red-500'
                            : strength.level === 2
                              ? 'bg-amber-500'
                              : strength.level === 3
                                ? 'bg-sky-500'
                                : 'bg-emerald-500'
                        ),
                      )}
                    />
                  ))}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                  Estimated entropy <strong className="font-semibold text-foreground">{Math.round(result.entropyBits)} bits</strong>. Generated with{' '}
                  <code className="rounded bg-muted px-1 py-0.5 text-[11px]">crypto.getRandomValues</code> on this device. Nothing is saved; copy it before
                  leaving this page.
                </p>
              </div>
            </>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
