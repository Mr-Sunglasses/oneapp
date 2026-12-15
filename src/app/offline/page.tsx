import type { Metadata } from 'next';
import Link from 'next/link';
import { WifiOff } from 'lucide-react';

export const metadata: Metadata = { title: 'Offline' };

export default function OfflinePage() {
  return (
    <div className="mx-auto flex min-h-[65dvh] w-full max-w-md flex-col items-center justify-center px-4 text-center">
      <div className="flex size-14 items-center justify-center rounded-xl bg-amber-400/15 text-amber-600">
        <WifiOff className="size-7" aria-hidden="true" />
      </div>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">You&apos;re offline</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        OneApp&apos;s shell is cached, but this page hasn&apos;t been opened on this device yet. Reconnect and open the tool once; after that it works offline.
      </p>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        Server tools such as DNS lookup always need a connection.
      </p>
      <Link
        href="/"
        className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background outline-none"
      >
        Try home again
      </Link>
    </div>
  );
}
