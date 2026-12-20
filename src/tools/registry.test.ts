import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CATEGORIES } from '@/lib/categories';
import { PLANNED_TOOL_COUNT, tools, toolsBySlug } from './registry';
import { serverTools } from './registry.server';
import { CATEGORY_IDS } from './_types';

const TOOLS_DIR = join(process.cwd(), 'src/tools');

describe('tool registry', () => {
  it('matches the tool directories with unique, URL-safe slugs', () => {
    expect(toolsBySlug.size).toBe(tools.length);
    const toolDirs = readdirSync(TOOLS_DIR, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith('_'))
      .map((entry) => entry.name)
      .sort();
    const registrySlugs = tools.map((tool) => tool.slug).sort();
    expect(registrySlugs).toEqual(toolDirs);
    for (const tool of tools) {
      expect(tool.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(tool.slug).toBe(tool.slug.toLowerCase());
      expect(tool.name.length).toBeGreaterThan(2);
      expect(tool.description.length).toBeGreaterThan(20);
      expect(tool.keywords.length).toBeGreaterThan(2);
      expect(typeof tool.icon).not.toBe('undefined');
      expect(['stable', 'beta']).toContain(tool.status);
      expect(['client', 'server', 'server+storage']).toContain(tool.runtime);
    }
    expect(PLANNED_TOOL_COUNT).toBe(106);
    expect(tools.length).toBe(PLANNED_TOOL_COUNT);
  });

  it('has a valid category and loader entry for every tool', () => {
    const loaders = readFileSync(join(TOOLS_DIR, 'loaders.client.tsx'), 'utf8');
    for (const tool of tools) {
      expect(CATEGORY_IDS).toContain(tool.category);
      expect(CATEGORIES[tool.category]).toBeDefined();
      expect(loaders).toContain(`'${tool.slug}': dynamic(`);
      expect(existsSync(join(TOOLS_DIR, tool.slug, 'tool.tsx'))).toBe(true);
      expect(existsSync(join(TOOLS_DIR, tool.slug, 'messages/en.json'))).toBe(true);
    }
  });

  it('keeps metadata files data-only (no tool code or heavy libraries)', () => {
    for (const tool of tools) {
      const source = readFileSync(join(TOOLS_DIR, tool.slug, 'meta.ts'), 'utf8');
      const imports = [...source.matchAll(/^import\s+([^;]+);$/gm)].map((match) => match[0].trim());
      for (const line of imports) {
        const allowed =
          /^import type \{[^}]+\} from '\.\.\/_types';$/.test(line) ||
          /^import \{[^}]+\} from 'lucide-react';$/.test(line);
        expect(allowed, `${tool.slug}/meta.ts has a forbidden import: ${line}`).toBe(true);
      }
      expect(source).not.toMatch(/from '\.\/(tool|logic|worker|server)'/);
      expect(source).not.toMatch(/require\(/);
    }
  });

  it('requires unit tests and English messages for every tool', () => {
    for (const tool of tools) {
      const dir = join(TOOLS_DIR, tool.slug);
      const testFile = join(dir, 'logic.test.ts');
      expect(existsSync(testFile), `${tool.slug} is missing logic.test.ts`).toBe(true);
      expect(readFileSync(testFile, 'utf8'), `${tool.slug} has no test cases`).toMatch(/\b(it|test)\(/);
      const messages = JSON.parse(readFileSync(join(dir, 'messages/en.json'), 'utf8')) as { name?: string; description?: string };
      expect(messages.name).toBe(tool.name);
      expect(messages.description).toBe(tool.description);
    }
  });

  it('marks only server tools as server runtime and keeps browser tools free of extras', () => {
    for (const tool of tools) {
      if (tool.runtime === 'client') {
        expect(existsSync(join(TOOLS_DIR, tool.slug, 'server.ts'))).toBe(false);
      } else {
        expect(existsSync(join(TOOLS_DIR, tool.slug, 'server.ts'))).toBe(true);
      }
    }
    const dns = toolsBySlug.get('dns-lookup');
    expect(dns?.runtime).toBe('server');
    expect(toolsBySlug.get('currency-converter')?.runtime).toBe('server');
    for (const slug of ['encrypted-pastebin', 'url-shortener', 'file-drop']) {
      expect(toolsBySlug.get(slug)?.runtime).toBe('server+storage');
      expect(toolsBySlug.get(slug)?.risk).toBe(slug === 'encrypted-pastebin' ? undefined : 'abuse');
    }
  });

  it('wires exactly the server-runtime tools into the server dispatcher', () => {
    const serverSlugs = tools
      .filter((tool) => tool.runtime === 'server' || tool.runtime === 'server+storage')
      .map((tool) => tool.slug)
      .sort();
    expect(serverSlugs.length).toBeGreaterThan(0);
    expect(Object.keys(serverTools).sort()).toEqual(serverSlugs);
    for (const slug of serverSlugs) {
      const toolModule = serverTools[slug];
      expect(toolModule, `${slug} has no server module in registry.server.ts`).toBeDefined();
      expect(Object.keys(toolModule).length, `${slug} exports no actions`).toBeGreaterThan(0);
    }
  });

  it('declares capability requirements for tools that need them', () => {
    expect(toolsBySlug.get('qr-barcode-scanner')?.requires).toEqual(['secure-context', 'camera']);
    expect(toolsBySlug.get('password-generator')?.sensitive).toBe(true);
    expect(toolsBySlug.get('qr-code-generator')?.shareTarget).toEqual(['url', 'text']);
    expect(toolsBySlug.get('dns-lookup')?.category).toBe('network');
  });
});
