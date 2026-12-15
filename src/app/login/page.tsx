import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getServerConfig } from '@/lib/server/config';
import { isAuthenticated } from '@/lib/server/auth';
import { safeNextPath } from '@/lib/server/next-path';
import { LoginForm } from '@/components/home/LoginForm';
import { Logo } from '@/components/shell/Logo';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Sign in' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const config = getServerConfig();
  const next = safeNextPath(params.next, config.basePath);
  if (config.authMode === 'none') redirect(next);
  const signedIn = await isAuthenticated(config, await headers());
  if (signedIn) redirect(next);

  return (
    <div className="mx-auto flex min-h-[70dvh] w-full max-w-md flex-col justify-center px-4 py-8 sm:px-6">
      <div className="mb-5">
        <Logo />
      </div>
      <h1 className="text-2xl font-semibold tracking-tight">Sign in to {config.appName}</h1>
      <p className="mt-1.5 mb-5 text-sm leading-relaxed text-muted-foreground">
        {config.authScope === 'all'
          ? 'This instance is private. Sign in to open any tool.'
          : 'Browser tools are open to everyone. Sign in to use server-side tools such as DNS lookup.'}
      </p>
      <LoginForm next={next} authMode={config.authMode} />
    </div>
  );
}
