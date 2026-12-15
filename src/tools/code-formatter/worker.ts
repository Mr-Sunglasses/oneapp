/// <reference lib="webworker" />
import * as Comlink from 'comlink';
import * as prettier from 'prettier/standalone';
import type { Plugin } from 'prettier';
import * as babelPlugin from 'prettier/plugins/babel';
import * as estreePlugin from 'prettier/plugins/estree';
import * as htmlPlugin from 'prettier/plugins/html';
import * as markdownPlugin from 'prettier/plugins/markdown';
import * as postcssPlugin from 'prettier/plugins/postcss';
import * as typescriptPlugin from 'prettier/plugins/typescript';
import {
  CODE_LANGUAGE_INFO,
  DEFAULT_CODE_FORMAT_OPTIONS,
  describePrettierError,
  isCodeLanguage,
  normalizePrintWidth,
  normalizeTabWidth,
  type CodeFormatOptions,
  type CodeFormatWorkerResult,
  type CodeFormatterWorkerApi,
  type CodeLanguage,
  type PrettierPluginId,
} from './logic';

/**
 * All Prettier plugins are imported statically so the bundler keeps them in
 * the worker chunk only. The tool UI never imports Prettier itself.
 */
const PLUGIN_MODULES: Record<PrettierPluginId, Plugin> = {
  babel: babelPlugin,
  estree: estreePlugin,
  html: htmlPlugin,
  markdown: markdownPlugin,
  postcss: postcssPlugin,
  typescript: typescriptPlugin,
};

async function format(
  code: string,
  language: CodeLanguage,
  options?: Partial<CodeFormatOptions>,
): Promise<CodeFormatWorkerResult> {
  if (!isCodeLanguage(language)) return { ok: false, error: 'Unsupported language.' };
  const info = CODE_LANGUAGE_INFO[language];
  try {
    const output = await prettier.format(code, {
      parser: info.parser,
      plugins: info.plugins.map((id) => PLUGIN_MODULES[id]),
      tabWidth: normalizeTabWidth(options?.tabWidth ?? DEFAULT_CODE_FORMAT_OPTIONS.tabWidth),
      printWidth: normalizePrintWidth(options?.printWidth ?? DEFAULT_CODE_FORMAT_OPTIONS.printWidth),
      useTabs: false,
      endOfLine: 'lf',
    });
    return { ok: true, output };
  } catch (error) {
    return { ok: false, error: describePrettierError(error) };
  }
}

const api: CodeFormatterWorkerApi = { format };
Comlink.expose(api);
