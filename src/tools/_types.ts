import type { LucideIcon } from 'lucide-react';
import type { ComponentType } from 'react';

export const CATEGORY_IDS = [
  'qr',
  'text',
  'data',
  'encoding',
  'security',
  'images',
  'pdf',
  'color',
  'datetime',
  'math',
  'web',
  'network',
  'sharing',
  'media',
] as const;

export type CategoryId = (typeof CATEGORY_IDS)[number];

export type ToolRuntime = 'client' | 'server' | 'server+storage';
export type ToolRequirement = 'secure-context' | 'camera' | 'webcodecs' | 'desktop';
export type ShareTargetKind = 'url' | 'text' | 'image' | 'pdf';

/**
 * Tool metadata contract (plan section 7.2). A `meta.ts` file must contain data
 * only: no tool code, no heavy libraries. The registry test enforces this.
 */
export type ToolMeta = {
  slug: string;
  name: string;
  description: string;
  category: CategoryId;
  keywords: string[];
  icon: LucideIcon;
  runtime: ToolRuntime;
  requires?: ToolRequirement[];
  sensitive?: boolean;
  risk?: 'abuse';
  status: 'stable' | 'beta';
  accepts?: (pasted: string) => number;
  shareTarget?: ShareTargetKind[];
};

export type ToolComponent = ComponentType;

/** Minimal serializable catalogue entry sent to Client Components. */
export type ToolSummary = {
  slug: string;
  category: CategoryId;
};
