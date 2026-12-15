import type { Metadata } from 'next';
import Link from 'next/link';
import { SearchX } from 'lucide-react';

export const metadata: Metadata = { title: 'Not available', robots: { index: false, follow: false } };

export default function UnavailablePage() {
  return (
    <div className="mx-auto flex min-h-[65dvh] w-full max-w-md flex-col items-center justify-center px-4 text-center">
      <div className="flex size-14 items-center justify-center rounded-xl bg-muted text-muted-foreground">
        <SearchX className="size-7" aria-hidden="true" />
      </div>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">This tool isn&apos;t available</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        It may not exist yet, or the owner of this OneApp instance has disabled it. Disabled tools are hidden from search and return 404.
      </p>
      <Link
        href="/"
        className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        Browse available tools
      </Link>
    </div>
  );
}
