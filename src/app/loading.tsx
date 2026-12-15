import { LoaderCircle } from 'lucide-react';

export default function Loading() {
  return (
    <div className="flex min-h-[50dvh] items-center justify-center" role="status" aria-label="Loading">
      <LoaderCircle className="size-7 animate-spin text-primary" aria-hidden="true" />
    </div>
  );
}
