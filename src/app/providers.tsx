'use client';

import { useMemo, type ReactNode } from 'react';
import type { PublicConfig } from '@/lib/server/config';
import type { ToolSummary } from '@/tools/_types';
import { PrefsProvider } from '@/lib/client/prefs';
import { AppShell } from '@/components/shell/AppShell';

export function Providers({
  config,
  availableTools,
  children,
}: {
  config: PublicConfig;
  availableTools: ToolSummary[];
  children: ReactNode;
}) {
  const defaults = useMemo(() => ({ theme: config.defaultTheme }), [config.defaultTheme]);
  return (
    <PrefsProvider defaults={defaults}>
      <AppShell config={config} availableTools={availableTools}>{children}</AppShell>
    </PrefsProvider>
  );
}
