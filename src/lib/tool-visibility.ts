import type { PublicConfig } from '@/lib/server/config';
import type { ToolMeta } from '@/tools/_types';

/** Whether a tool is exposed on this instance (mirrors the server filter). */
export function isToolVisible(meta: ToolMeta, config: PublicConfig): boolean {
  if (meta.runtime !== 'client' && !config.serverTools) return false;
  if (meta.risk === 'abuse' && !config.allowAbuseTools) return false;
  if (config.disabledTools.includes(meta.slug)) return false;
  if (config.enabledTools.length > 0 && !config.enabledTools.includes(meta.slug)) return false;
  if (config.disabledCategories.includes(meta.category)) return false;
  return true;
}
