import Link from 'next/link';
import { FileQuestion } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[65dvh] w-full max-w-md flex-col items-center justify-center px-4 text-center">
      <div className="flex size-14 items-center justify-center rounded-xl bg-muted text-muted-foreground">
        <FileQuestion className="size-7" aria-hidden="true" />
      </div>
      <p className="mt-4 text-xs font-semibold tracking-widest text-muted-foreground uppercase">404</p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight">Page not found</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        That address doesn&apos;t match a tool, category or page on this OneApp instance.
      </p>
      <Link
        href="/"
        className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        Back to home
      </Link>
    </div>
  );
}
