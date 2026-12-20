// Scaffolds tool #101 (plan section 10). Creates the folder and wires it into
// the generated registry and client loader map, so contributors never edit a
// central file by hand. The generated tool starts as a browser-only skeleton.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const slug = (process.argv[2] ?? '').trim().toLowerCase();

function fail(message) {
  console.error(`Error: ${message}`);
  process.exit(1);
}

function countOccurrences(haystack, needle) {
  return haystack.split(needle).length - 1;
}

if (!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(slug)) {
  console.error(
    'Usage: pnpm new-tool <slug>   (lowercase letters, digits and hyphens, starting with a letter, e.g. url-parser)',
  );
  process.exit(1);
}

const toolsDir = resolve(root, 'src/tools');
const dir = resolve(toolsDir, slug);
if (existsSync(dir)) {
  console.error(`Tool folder already exists: src/tools/${slug}`);
  process.exit(1);
}

const camel = slug.replace(/-([a-z0-9])/g, (_, char) => char.toUpperCase());
if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(camel)) {
  fail(`Generated identifier "${camel}" is not a valid JavaScript identifier.`);
}
const title = slug
  .split('-')
  .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
  .join(' ');

// Prepare the registry and loader edits in memory and verify them before
// writing anything, so a failed anchor never leaves a half-wired tool behind.
const registryPath = resolve(toolsDir, 'registry.ts');
const originalRegistry = readFileSync(registryPath, 'utf8');
let registry = originalRegistry;
const importLine = `import ${camel} from './${slug}/meta';`;
registry = registry.replace(
  /(import dnsLookup from '\.\/dns-lookup\/meta';\n)/,
  `$1${importLine}\n`,
);
if (!registry.includes(importLine)) {
  // Fall back: insert before the first export const.
  registry = registry.replace(
    /(export const tools: ToolMeta\[\] = \[)/,
    `${importLine}\n\n$1`,
  );
}
const entryLine = `  ${camel},`;
registry = registry.replace(
  /(export const tools: ToolMeta\[\] = \[[\s\S]*?)(\n\];)/,
  `$1\n${entryLine}$2`,
);
if (
  registry === originalRegistry ||
  countOccurrences(registry, importLine) !== 1 ||
  countOccurrences(registry, entryLine) !== 1
) {
  fail('Could not update src/tools/registry.ts (expected anchors were not found).');
}

const loaderPath = resolve(toolsDir, 'loaders.client.tsx');
const originalLoader = readFileSync(loaderPath, 'utf8');
let loader = originalLoader;
const loaderAnchor = 'export const toolComponents: Record<string, ComponentType> = {\n';
// No `loading` option: loaders.client.tsx explains why it can duplicate the tool during hydration.
const loaderEntry = `  '${slug}': dynamic(() => import('./${slug}/tool')),\n`;
if (!loader.includes(loaderAnchor)) {
  fail('Could not update src/tools/loaders.client.tsx (expected anchor was not found).');
}
loader = loader.replace(loaderAnchor, (match) => `${match}${loaderEntry}`);
if (loader === originalLoader || countOccurrences(loader, loaderEntry) !== 1) {
  fail('Could not update src/tools/loaders.client.tsx (replacement did not change the file).');
}

try {
  mkdirSync(resolve(dir, 'messages'), { recursive: true });

  writeFileSync(
    resolve(dir, 'meta.ts'),
    `import { Wrench } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: '${slug}',
  name: '${title}',
  description: 'TODO: one sentence that explains what this tool does and where it runs.',
  category: 'text', // TODO: pick a CategoryId
  keywords: ['${slug.split('-').join("', '")}'],
  icon: Wrench,
  runtime: 'client',
  status: 'beta',
};

export default meta;
`,
  );

  writeFileSync(resolve(dir, 'messages/en.json'), JSON.stringify({ name: title, description: 'TODO: one sentence that explains what this tool does and where it runs.' }, null, 2) + '\n');

  writeFileSync(
    resolve(dir, 'logic.ts'),
    `export function greet(name: string): string {
  return \`Hello, \${name.trim() || 'world'}!\`;
}
`,
  );

  writeFileSync(
    resolve(dir, 'logic.test.ts'),
    `import { describe, expect, it } from 'vitest';
import { greet } from './logic';

describe('${slug} logic', () => {
  it('greets a name', () => {
    expect(greet('OneApp')).toBe('Hello, OneApp!');
    expect(greet('  ')).toBe('Hello, world!');
  });
});
`,
  );

  writeFileSync(
    resolve(dir, 'tool.tsx'),
    `'use client';

import { useEffect, useState } from 'react';
import meta from './meta';
import { greet } from './logic';
import { usePastedInput } from '@/lib/client/hooks';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { Button } from '@/components/ui/button';

export default function ${camel.charAt(0).toUpperCase() + camel.slice(1)}Tool() {
  const prefill = usePastedInput();
  const [name, setName] = useState('');
  const [output, setOutput] = useState('');

  useEffect(() => {
    if (prefill !== null) setName(prefill);
  }, [prefill]);

  return (
    <ToolShell
      meta={meta}
      actions={<CopyButton value={output} label="Copy" />}
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <Field label="Name" htmlFor="${slug}-name" hint="Replace this skeleton with the real input for your tool.">
            <Input
              id="${slug}-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Type a name…"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
            />
          </Field>
          <Button className="mt-3 w-full" onClick={() => setOutput(greet(name))}>
            Run tool
          </Button>
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel title="Output">
          {output ? (
            <p className="rounded-xl border border-border bg-background/60 p-4 text-base font-medium break-words">{output}</p>
          ) : (
            <EmptyState>Output appears here. Follow the per-tool definition of done in docs/plan.md.</EmptyState>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
`,
  );

  writeFileSync(registryPath, registry);
  writeFileSync(loaderPath, loader);
} catch (error) {
  try {
    writeFileSync(registryPath, originalRegistry);
  } catch {}
  try {
    writeFileSync(loaderPath, originalLoader);
  } catch {}
  rmSync(dir, { recursive: true, force: true });
  fail(`Could not write tool files: ${error instanceof Error ? error.message : String(error)}`);
}

console.log(`Created src/tools/${slug}/ (meta, logic, logic.test, tool, messages/en.json).`);
console.log('Next steps:');
console.log('  1. Fill in meta.ts (name, description, category, keywords, runtime, requires).');
console.log('  2. Write logic.ts and its tests. Add heavy work in worker.ts and server-only code in server.ts.');
console.log('  3. Build tool.tsx from ToolShell, OutputPanel, ActionBar and the shared input components.');
console.log('  4. Run: pnpm test && pnpm typecheck && pnpm lint && pnpm test:smoke');
