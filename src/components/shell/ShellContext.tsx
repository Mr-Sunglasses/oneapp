'use client';

import { createContext, useContext } from 'react';
import type { ToolSummary } from '@/tools/_types';
import type { PublicConfig } from '@/lib/server/config';

export type ShellContextValue = {
  config: PublicConfig;
  availableTools: ToolSummary[];
  openSearch: (initialQuery?: string) => void;
  closeSearch: () => void;
};

export const ShellContext = createContext<ShellContextValue | null>(null);

export function useShell(): ShellContextValue {
  const value = useContext(ShellContext);
  if (!value) throw new Error('useShell must be used inside AppShell');
  return value;
}
