'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { RotateCcw, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter();
  useEffect(() => {
    // Keep the error in the console for local debugging; no analytics are sent anywhere.
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto flex min-h-[65dvh] w-full max-w-md flex-col items-center justify-center px-5 text-center">
      <div className="flex size-14 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
        <TriangleAlert className="size-7" aria-hidden="true" />
      </div>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">Something went wrong</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        This page hit an unexpected error. Your files and text were not uploaded. Try again, or go back to the home screen.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Button onClick={reset}>
          <RotateCcw className="size-4" aria-hidden="true" />
          Try again
        </Button>
        <Button variant="outline" onClick={() => router.push('/')}>
          Go home
        </Button>
      </div>
    </div>
  );
}
