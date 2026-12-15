export const CODE_LANGUAGES = ['javascript', 'typescript', 'json', 'css', 'html', 'markdown'] as const;
export type CodeLanguage = (typeof CODE_LANGUAGES)[number];

export const PRETTIER_PLUGIN_IDS = ['babel', 'estree', 'typescript', 'postcss', 'html', 'markdown'] as const;
export type PrettierPluginId = (typeof PRETTIER_PLUGIN_IDS)[number];

export const TAB_WIDTHS = [2, 4] as const;
export type TabWidth = (typeof TAB_WIDTHS)[number];

export const PRINT_WIDTHS = [80, 100, 120] as const;
export type PrintWidth = (typeof PRINT_WIDTHS)[number];

export type CodeLanguageInfo = {
  id: CodeLanguage;
  label: string;
  parser: string;
  plugins: readonly PrettierPluginId[];
  extension: string;
  mime: string;
  sample: string;
};

/**
 * Parser and plugin mapping for Prettier standalone. HTML and Markdown also
 * receive the embedded-language plugins so `<script>`, `<style>` and fenced
 * code blocks are formatted too.
 */
export const CODE_LANGUAGE_INFO: Record<CodeLanguage, CodeLanguageInfo> = {
  javascript: {
    id: 'javascript',
    label: 'JavaScript',
    parser: 'babel',
    plugins: ['babel', 'estree'],
    extension: 'js',
    mime: 'text/javascript;charset=utf-8',
    sample:
      'const tools=[{name:"JSON formatter",client:true},{name:"Hash generator",client:true}];function find(name){return tools.find((t)=>t.name===name)}console.log(find("JSON formatter"))',
  },
  typescript: {
    id: 'typescript',
    label: 'TypeScript',
    parser: 'typescript',
    plugins: ['typescript', 'estree'],
    extension: 'ts',
    mime: 'text/typescript;charset=utf-8',
    sample:
      'type Tool={slug:string;client:boolean};const tools:Tool[]=[{slug:"sql-formatter",client:true}];function pick(slug:string):Tool|undefined{return tools.find((t)=>t.slug===slug)}',
  },
  json: {
    id: 'json',
    label: 'JSON',
    parser: 'json',
    plugins: ['babel', 'estree'],
    extension: 'json',
    mime: 'application/json;charset=utf-8',
    sample: '{"name":"OneApp","private":true,"tools":["json-formatter","sql-formatter"],"version":1}',
  },
  css: {
    id: 'css',
    label: 'CSS',
    parser: 'css',
    plugins: ['postcss'],
    extension: 'css',
    mime: 'text/css;charset=utf-8',
    sample: ':root{--gap:8px}.card{display:flex;gap:var(--gap);padding:12px 16px;border-radius:12px;background:#fff;color:#111}',
  },
  html: {
    id: 'html',
    label: 'HTML',
    parser: 'html',
    plugins: ['html', 'babel', 'estree', 'typescript', 'postcss'],
    extension: 'html',
    mime: 'text/html;charset=utf-8',
    sample:
      '<!doctype html><html><head><meta charset="utf-8"><title>OneApp</title></head><body><main><h1>OneApp</h1><p>Tools that stay on your device.</p></main></body></html>',
  },
  markdown: {
    id: 'markdown',
    label: 'Markdown',
    parser: 'markdown',
    plugins: ['markdown', 'babel', 'estree', 'typescript', 'postcss', 'html'],
    extension: 'md',
    mime: 'text/markdown;charset=utf-8',
    sample:
      '# OneApp\n\nA mobile-first toolbox.\n\n* Works offline\n* Keeps files on your device\n\n```js\nconst x=1\n```',
  },
};

export const CODE_LANGUAGE_LIST = CODE_LANGUAGES.map((id) => CODE_LANGUAGE_INFO[id]);

export type CodeFormatOptions = {
  tabWidth: TabWidth;
  printWidth: PrintWidth;
};

export const DEFAULT_CODE_FORMAT_OPTIONS: CodeFormatOptions = {
  tabWidth: 2,
  printWidth: 80,
};

export type CodeFormatWorkerResult = { ok: true; output: string } | { ok: false; error: string };

export type CodeFormatterWorkerApi = {
  format(code: string, language: CodeLanguage, options?: Partial<CodeFormatOptions>): Promise<CodeFormatWorkerResult>;
};

export const MAX_CODE_BYTES = 500 * 1024;
export const LARGE_CODE_BYTES = 150 * 1024;

const MAX_ERROR_LENGTH = 1500;

export function isCodeLanguage(value: string): value is CodeLanguage {
  return (CODE_LANGUAGES as readonly string[]).includes(value);
}

export function isPrintWidth(value: number): value is PrintWidth {
  return (PRINT_WIDTHS as readonly number[]).includes(value);
}

export function normalizeTabWidth(value: number): TabWidth {
  return value === 4 ? 4 : 2;
}

export function normalizePrintWidth(value: number): PrintWidth {
  return value === 100 || value === 120 ? value : 80;
}

export function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

export type CodeInputValidation =
  | { ok: true; bytes: number; warning?: string }
  | { ok: false; error: string };

export function validateCodeInput(code: string): CodeInputValidation {
  if (!code.trim()) return { ok: false, error: 'Paste or type some code first.' };
  const bytes = utf8ByteLength(code);
  if (bytes > MAX_CODE_BYTES) {
    return {
      ok: false,
      error: `This code is about ${Math.ceil(bytes / 1024)} KB, which is over the 500 KB limit. Format a smaller file or split it into parts.`,
    };
  }
  if (bytes > LARGE_CODE_BYTES) {
    return {
      ok: true,
      bytes,
      warning: 'This is a large file. Formatting may take a moment and use more memory on a phone.',
    };
  }
  return { ok: true, bytes };
}

export function outputFilename(language: CodeLanguage): string {
  return `formatted.${CODE_LANGUAGE_INFO[language].extension}`;
}

export function describePrettierError(error: unknown): string {
  const raw = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  const cleaned = raw.replace(/^[A-Za-z]*Error:\s*/, '').trim();
  const message = cleaned || 'Could not format this code. Check the syntax and try again.';
  return message.length > MAX_ERROR_LENGTH ? `${message.slice(0, MAX_ERROR_LENGTH - 1)}…` : message;
}
