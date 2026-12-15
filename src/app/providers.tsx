'use client';

import { useMemo, type ReactNode } from 'react';
import type { PublicConfig } from '@/lib/server/config';
import { PrefsProvider } from '@/lib/client/prefs';
import { AppShell } from '@/components/shell/AppShell';

export function Providers({ config, children }: { config: PublicConfig; children: ReactNode }) {
  const defaults = useMemo(() => ({ theme: config.defaultTheme }), [config.defaultTheme]);
  return (
    <PrefsProvider defaults={defaults}>
      <AppShell config={config}>{children}</AppShell>
    </PrefsProvider>
  );
}
