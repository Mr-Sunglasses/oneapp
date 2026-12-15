import { checkTextInputSize, MAX_FIND_REPLACE_BYTES } from '@/lib/input-caps';

export { MAX_FIND_REPLACE_BYTES };

export type FindReplaceOptions = {
  regex: boolean;
  flags: string;
  replacement: string;
};

export type FindReplaceResult = {
  ok: boolean;
  output: string;
  count: number;
  error?: string;
};

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function replaceText(text: string, find: string, options: FindReplaceOptions): FindReplaceResult {
  const size = checkTextInputSize(text, MAX_FIND_REPLACE_BYTES, 'This text');
  if (!size.ok) return { ok: false, output: text, count: 0, error: size.error };
  if (!find) return { ok: true, output: text, count: 0 };
  let expression: RegExp;
  try {
    const flags = options.regex ? options.flags.replace(/[^gimsuy]/g, '') : 'g';
    expression = new RegExp(options.regex ? find : escapeRegExp(find), flags);
  } catch (error) {
    return { ok: false, output: text, count: 0, error: error instanceof Error ? error.message : 'Invalid regular expression' };
  }
  let count = 0;
  try {
    const output = text.replace(expression, (...args) => {
      count += 1;
      const matched = String(args[0] ?? '');
      const namedCandidate = args[args.length - 1];
      const named = namedCandidate && typeof namedCandidate === 'object' ? (namedCandidate as Record<string, string | undefined>) : {};
      const captures = args.slice(1, args.length - 2) as Array<string | undefined>;
      return options.replacement.replace(/\$(\$|&|\d{1,2}|<[^>]+>)/g, (match, token: string) => {
        if (token === '$') return '$';
        if (token === '&') return matched;
        if (token.startsWith('<')) {
          const key = token.slice(1, -1);
          return String(named[key] ?? '');
        }
        const index = Number(token);
        return String(captures[index - 1] ?? '');
      });
    });
    return { ok: true, output, count };
  } catch (error) {
    return { ok: false, output: text, count: 0, error: error instanceof Error ? error.message : 'Replacement failed' };
  }
}
