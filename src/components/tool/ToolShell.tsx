'use client';

import { useRouter } from 'next/navigation';
import { ArrowLeft, ShieldCheck, Server } from 'lucide-react';
import { useContext, useEffect, useState, type ReactNode } from 'react';
import type { ToolMeta } from '@/tools/_types';
import { CATEGORIES } from '@/lib/categories';
import { ShellContext } from '@/components/shell/ShellContext';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { CapabilityNotice } from '@/components/tool/CapabilityNotice';
import { ActionBar } from '@/components/tool/ActionBar';
import { PendingLink } from '@/components/shell/PendingLink';

/**
 * The one layout every tool uses. Phone: single column, input → options →
 * output. Desktop: input/options left, output right. Children are expected
 * to be two blocks in that order.
 */
export function ToolShell({
  meta,
  children,
  actions,
}: {
  meta: ToolMeta;
  children: ReactNode;
  actions?: ReactNode;
}) {
  const router = useRouter();
  const shell = useContext(ShellContext);
  const basePath = shell?.config.basePath ?? '';
  const category = CATEGORIES[meta.category];
  const Icon = meta.icon;
  const [ready, setReady] = useState(false);

  const goBack = () => {
    if (typeof window !== 'undefined' && window.history.length <= 1) {
      router.push(`${basePath}/`);
      return;
    }
    router.back();
  };

  // Signals to tests (and the smoke suite) that the lazily loaded tool has
  // mounted and its client event handlers are attached.
  useEffect(() => {
    setReady(true);
  }, []);

  return (
    <div
      className="mx-auto w-full max-w-6xl px-4 pt-3 pb-4 sm:px-6 lg:px-8 lg:pt-6"
      data-tool-ready={ready ? 'true' : undefined}
    >
      <div className="mb-4 flex items-center gap-1">
        <button
          type="button"
          onClick={goBack}
          className="-ml-2 inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring outline-none"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back
        </button>
        <span className="text-muted-foreground/50" aria-hidden="true">/</span>
        <PendingLink
          href={`/c/${category.id}`}
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg px-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring outline-none"
        >
          {category.name}
        </PendingLink>
      </div>

      <header className="mb-5 flex items-start gap-3.5">
        <div className={cn('flex size-12 shrink-0 items-center justify-center rounded-xl', category.tile)}>
          <Icon className={cn('size-6', category.iconColor)} aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">{meta.name}</h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">{meta.description}</p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {meta.runtime === 'client' ? (
              <Badge tone="success">
                <ShieldCheck className="size-3.5" aria-hidden="true" />
                Runs in your browser
              </Badge>
            ) : (
              <Badge tone="info">
                <Server className="size-3.5" aria-hidden="true" />
                Uses this server
              </Badge>
            )}
            {meta.sensitive ? <Badge tone="warning">Never saved or put in the URL</Badge> : null}
            {meta.status === 'beta' ? <Badge tone="warning">Beta</Badge> : null}
          </div>
        </div>
      </header>

      <CapabilityNotice requires={meta.requires} />

      <div className="grid min-w-0 gap-4 lg:grid-cols-2 lg:items-start lg:gap-6">{children}</div>
      {actions ? <ActionBar>{actions}</ActionBar> : null}
    </div>
  );
}
