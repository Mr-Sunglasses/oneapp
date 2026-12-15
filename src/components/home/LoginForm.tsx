'use client';

import { Eye, EyeOff, LoaderCircle, Lock } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useShell } from '@/components/shell/ShellContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/label';

export function LoginForm({ next, authMode }: { next: string; authMode: string }) {
  const { config } = useShell();
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (authMode === 'proxy') {
    return (
      <div className="rounded-xl border border-border bg-card p-5 text-sm leading-relaxed text-muted-foreground">
        <p className="font-semibold text-foreground">Sign in through your reverse proxy</p>
        <p className="mt-1">
          This instance trusts an authentication header from Authelia, Authentik or a similar proxy. Open the app through the proxy and sign in
          there, then come back.
        </p>
        <Button
          className="mt-4"
          onClick={() => {
            router.replace(next);
            router.refresh();
          }}
        >
          I have signed in — continue
        </Button>
      </div>
    );
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!password) {
      setError('Enter the instance password.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`${config.basePath}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      let message = 'Sign in failed.';
      try {
        const payload = (await response.json()) as { error?: string };
        if (payload.error) message = payload.error;
      } catch {
        // Keep generic message.
      }
      if (!response.ok) {
        setError(message);
        return;
      }
      router.replace(next);
      router.refresh();
    } catch {
      setError('Could not reach the server. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="rounded-xl border border-border bg-card p-5">
      <div className="mb-4 flex size-11 items-center justify-center rounded-xl bg-muted text-foreground">
        <Lock className="size-5" aria-hidden="true" />
      </div>
      <Field label="Instance password" htmlFor="login-password" hint="One shared password protects this instance. The session stays in a secure cookie for 30 days.">
        <div className="relative">
          <Input
            id="login-password"
            type={show ? 'text' : 'password'}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            className="pr-12"
            autoFocus
          />
          <button
            type="button"
            onClick={() => setShow((current) => !current)}
            aria-label={show ? 'Hide password' : 'Show password'}
            aria-pressed={show}
            className="absolute top-0 right-0 inline-flex size-11 cursor-pointer items-center justify-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring outline-none"
          >
            {show ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
          </button>
        </div>
      </Field>
      {error ? (
        <p role="alert" className="mt-3 rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" size="wide" className="mt-4 w-full" disabled={busy}>
        {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Lock className="size-4" aria-hidden="true" />}
        {busy ? 'Signing in…' : 'Sign in'}
      </Button>
    </form>
  );
}
