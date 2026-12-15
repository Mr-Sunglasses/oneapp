export type RegexMatch = {
  value: string;
  index: number;
  groups: Array<string | undefined>;
  named: Record<string, string | undefined>;
};

export type RegexResult = { ok: true; matches: RegexMatch[]; truncated: boolean } | { ok: false; error: string };

export const REGEX_TIMEOUT_MS = 2000;
export const REGEX_TIMEOUT_MESSAGE =
  'The pattern took too long to run. It may backtrack excessively — simplify the pattern or test text.';
export const REGEX_WORKER_ERROR_MESSAGE =
  'Regex testing needs a background worker that could not be started or stopped unexpectedly. Try reloading the page.';

export type RegexTesterWorkerApi = {
  testRegex(pattern: string, flags: string, text: string): Promise<RegexResult>;
};

export function regexTimeoutResult(): RegexResult {
  return { ok: false, error: REGEX_TIMEOUT_MESSAGE };
}

export function regexWorkerErrorResult(): RegexResult {
  return { ok: false, error: REGEX_WORKER_ERROR_MESSAGE };
}

export function isRegexTimeoutError(error: string): boolean {
  return error === REGEX_TIMEOUT_MESSAGE;
}

const MAX_MATCHES = 10_000;

export function testRegex(pattern: string, flags: string, text: string): RegexResult {
  if (!pattern) return { ok: true, matches: [], truncated: false };
  const uniqueFlags = [...new Set(flags.replace(/[^dgimsuvy]/g, ''))].join('');
  let expression: RegExp;
  try {
    expression = new RegExp(pattern, uniqueFlags);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Invalid regular expression.' };
  }
  const matches: RegexMatch[] = [];
  let truncated = false;
  if (expression.global) {
    let match: RegExpExecArray | null;
    while ((match = expression.exec(text)) !== null) {
      if (matches.length >= MAX_MATCHES) {
        truncated = true;
        break;
      }
      matches.push({
        value: match[0],
        index: match.index,
        groups: match.slice(1),
        named: { ...(match.groups ?? {}) },
      });
      if (match[0] === '') expression.lastIndex += 1;
    }
  } else {
    const match = expression.exec(text);
    if (match) matches.push({ value: match[0], index: match.index, groups: match.slice(1), named: { ...(match.groups ?? {}) } });
  }
  return { ok: true, matches, truncated };
}

export function describeRegexMatches(matches: RegexMatch[]): string {
  return matches.map((match, index) => `${index + 1}. "${match.value}" at ${match.index}${match.groups.length ? ` groups: ${match.groups.map((group) => group ?? '—').join(', ')}` : ''}`).join('\n');
}
