import { LoaderCircle } from 'lucide-react';

export function ToolLoading() {
  return (
    <div className="flex min-h-[50dvh] flex-col items-center justify-center gap-3 text-muted-foreground" role="status">
      <LoaderCircle className="size-7 animate-spin text-primary" aria-hidden="true" />
      <p className="text-sm font-medium">Loading tool…</p>
    </div>
  );
}
