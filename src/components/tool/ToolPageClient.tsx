'use client';

import { toolComponents } from '@/tools/loaders.client';
import { useShell } from '@/components/shell/ShellContext';
import { ToolLoading } from '@/components/tool/ToolLoading';

/** Renders the lazily loaded tool chunk. */
export function ToolPageClient({ slug }: { slug: string }) {
  const Component = toolComponents[slug];
  const { config } = useShell();

  if (!Component) {
    return (
      <div className="mx-auto flex min-h-[55dvh] max-w-md flex-col items-center justify-center px-4 text-center">
        <h1 className="text-xl font-semibold tracking-tight">Tool not found</h1>
        <p className="mt-1 text-sm text-muted-foreground">That tool does not exist or is disabled on this instance.</p>
        <a
          href={`${config.basePath}/`}
          className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground"
        >
          Back to home
        </a>
      </div>
    );
  }

  return (
    <div className="tool-page">
      <Component />
    </div>
  );
}

export { ToolLoading };
