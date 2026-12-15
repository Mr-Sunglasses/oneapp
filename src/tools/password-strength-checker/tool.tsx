'use client';

import { useDeferredValue, useMemo, useState } from 'react';
import meta from './meta';
import { estimatePasswordStrength } from './logic';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Field } from '@/components/ui/label';
import { cn } from '@/lib/utils';

const TONES = ['danger', 'danger', 'warning', 'info', 'success'] as const;

export default function PasswordStrengthCheckerTool() {
  const [password, setPassword] = useState('');
  const deferredPassword = useDeferredValue(password);
  const estimate = useMemo(() => estimatePasswordStrength(deferredPassword), [deferredPassword]);

  return (
    <ToolShell meta={meta}>
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <Field label="Password to check" htmlFor="strength-password" hint="Checked locally with zxcvbn. Never sent, saved or put in the URL; use a test password or clear it afterwards.">
            <Textarea id="strength-password" value={password} onChange={(event) => setPassword(event.target.value)} rows={3} autoCapitalize="off" autoCorrect="off" spellCheck={false} className="font-mono" />
          </Field>
        </section>
      </div>
      <div className="min-w-0">
        <OutputPanel title="Strength" actions={estimate ? <Badge tone={TONES[estimate.score]}>{estimate.label}</Badge> : null}>
          {!estimate ? <EmptyState>Type a password to estimate its strength.</EmptyState> : (
            <div className="space-y-4">
              {estimate.truncated ? <p role="status" className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">Only the first 1,000 characters were analysed.</p> : null}
              <div className="grid grid-cols-5 gap-1.5" aria-hidden="true">{[0, 1, 2, 3, 4].map((level) => <span key={level} className={cn('h-2.5 rounded-full bg-muted', level <= estimate.score && (level <= 1 ? 'bg-red-500' : level === 2 ? 'bg-amber-500' : level === 3 ? 'bg-sky-500' : 'bg-emerald-500'))} />)}</div>
              <div className="rounded-xl bg-background/60 p-4 text-center"><p className="text-xs font-semibold text-muted-foreground">Offline crack time (slow hash)</p><p className="mt-1 text-2xl font-extrabold">{estimate.crackTime}</p><p className="mt-1 text-xs text-muted-foreground">≈ 10^{estimate.guessesLog10.toFixed(1)} guesses</p></div>
              {estimate.warning ? <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200">{estimate.warning}</p> : null}
              {estimate.suggestions.length ? <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">{estimate.suggestions.map((item) => <li key={item}>{item}</li>)}</ul> : <p className="text-sm text-muted-foreground">No obvious weaknesses found.</p>}
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
