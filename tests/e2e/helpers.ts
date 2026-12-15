import { expect, type Locator, type Page } from '@playwright/test';

/**
 * The currently active tool root. ToolShell sets `data-tool-ready` once the
 * tool has mounted and hydrated; requiring visibility ensures any hidden copy
 * kept by a framework transition (for example a streamed Suspense segment
 * that has not been revealed yet) is never matched.
 */
export function activeTool(page: Page): Locator {
  return page.locator('[data-tool-ready="true"]').filter({ visible: true });
}

/** Navigate to a tool page and wait until its active shell is mounted. */
export async function openTool(page: Page, slug: string, heading: string): Promise<Locator> {
  await page.goto(`/t/${slug}`);
  const tool = activeTool(page);
  await tool.waitFor({ timeout: 20_000 });
  await expect(tool.getByRole('heading', { level: 1, name: heading })).toBeVisible();
  return tool;
}
