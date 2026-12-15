import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { tools } from '../../src/tools/registry';

/** Generated from the registry, so every newly added tool joins the smoke suite automatically. */
const TOOLS = tools.map((tool) => ({ slug: tool.slug, name: tool.name }));

type SmokeIssue = { kind: string; detail: string };

async function collectLayoutIssues(page: Page): Promise<SmokeIssue[]> {
  return page.evaluate(() => {
    const issues: Array<{ kind: string; detail: string }> = [];
    const doc = document.documentElement;
    if (doc.scrollWidth > window.innerWidth + 1) {
      issues.push({ kind: 'horizontal-overflow', detail: `document is ${doc.scrollWidth}px wide in a ${window.innerWidth}px viewport` });
    }
    if (document.body.scrollWidth > window.innerWidth + 1) {
      issues.push({ kind: 'horizontal-overflow', detail: `body is ${document.body.scrollWidth}px wide in a ${window.innerWidth}px viewport` });
    }

    const selectors = [
      'a[href]',
      'button',
      'input:not([type="hidden"])',
      'select',
      'textarea',
      '[role="button"]',
      '[role="tab"]',
      '[role="switch"]',
      '[role="checkbox"]',
      '[role="radio"]',
      '[contenteditable="true"]',
      '[tabindex]:not([tabindex="-1"])',
    ].join(',');
    const seen = new Set<Element>();
    for (const element of Array.from(document.querySelectorAll(selectors))) {
      if (seen.has(element)) continue;
      seen.add(element);
      const style = getComputedStyle(element);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) continue;
      if (element.closest('.sr-only')) continue;
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      // Closed dialogs/drawers rendered off-screen are not tappable.
      if (rect.bottom < 0 || rect.right < 0 || rect.top > window.innerHeight * 3) continue;
      if (rect.width < 43.5 || rect.height < 43.5) {
        const label = (element.getAttribute('aria-label') || element.textContent || element.getAttribute('placeholder') || '').trim().replace(/\s+/g, ' ').slice(0, 48);
        issues.push({
          kind: 'small-tap-target',
          detail: `<${element.tagName.toLowerCase()}> "${label}" is ${Math.round(rect.width)}×${Math.round(rect.height)}px (minimum 44×44)`,
        });
      }
    }
    return issues;
  });
}

for (const tool of TOOLS) {
  test(`${tool.slug} passes the mobile-first smoke checks`, async ({ page, baseURL }) => {
    test.setTimeout(75_000);
    const errors: string[] = [];
    const externalRequests: string[] = [];
    const baseOrigin = new URL(baseURL!).origin;

    await page.addInitScript(() => {
      const store = window as unknown as { __cspViolations?: Array<{ directive: string; blocked: string }> };
      store.__cspViolations = [];
      window.addEventListener('securitypolicyviolation', (event) => {
        store.__cspViolations!.push({ directive: event.violatedDirective, blocked: event.blockedURI });
      });
    });
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
    page.on('request', (request) => {
      const url = request.url();
      if (!/^https?:/i.test(url)) return;
      if (new URL(url).origin !== baseOrigin) externalRequests.push(url);
    });

    await page.goto(`/t/${tool.slug}`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1, name: tool.name })).toBeVisible();
    await expect(page.getByText('Loading tool…')).toHaveCount(0);
    await page.locator('[data-tool-ready="true"]').waitFor({ timeout: 20_000 });
    // Wait for load/fonts and pending effects instead of a fixed delay.
    await expect
      .poll(
        async () =>
          page.evaluate(async () => {
            await document.fonts?.ready;
            await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
            return document.readyState;
          }),
        { timeout: 10_000 },
      )
      .toBe('complete');

    const cspViolations = await page.evaluate(
      () => (window as unknown as { __cspViolations?: Array<{ directive: string; blocked: string }> }).__cspViolations ?? [],
    );
    const layoutIssues = await collectLayoutIssues(page);

    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    const axeIssues = axe.violations.map(
      (violation) =>
        `${violation.id} (${violation.impact}): ${violation.nodes.length} node(s), e.g. ${violation.nodes[0]?.target.join(' ')} — ${violation.nodes[0]?.failureSummary?.split('\n')[0] ?? ''}`,
    );

    // The markdown preview iframe is deliberately sandboxed without scripts. Playwright's
    // addInitScript (used above to record CSP violations) is injected into every frame, so
    // Chromium logs a blocked-script message for that iframe. That message is test-induced.
    const consoleErrors = tool.slug === 'markdown-editor' ? errors.filter((text) => !text.startsWith("Blocked script execution in 'about:srcdoc'")) : errors;
    expect(consoleErrors, `${tool.slug}: console errors`).toEqual([]);
    expect(externalRequests, `${tool.slug}: requests to another origin`).toEqual([]);
    expect(cspViolations, `${tool.slug}: content-security-policy violations`).toEqual([]);
    expect(layoutIssues, `${tool.slug}: layout and touch target issues`).toEqual([]);
    expect(axeIssues, `${tool.slug}: accessibility violations`).toEqual([]);
  });
}
