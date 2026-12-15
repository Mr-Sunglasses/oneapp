export const MAX_EXPRESSION_LENGTH = 500;
export const MAX_NESTING_DEPTH = 24;

/** Functions exposed to expressions. Everything else is rejected before evaluation. */
export const ALLOWED_FUNCTIONS = [
  'abs',
  'acos',
  'acosh',
  'asin',
  'asinh',
  'atan',
  'atan2',
  'atanh',
  'cbrt',
  'ceil',
  'combinations',
  'cos',
  'cosh',
  'cot',
  'coth',
  'csc',
  'csch',
  'exp',
  'expm1',
  'factorial',
  'fix',
  'floor',
  'gcd',
  'hypot',
  'lcm',
  'log',
  'log10',
  'log1p',
  'log2',
  'max',
  'min',
  'mod',
  'nthRoot',
  'permutations',
  'pow',
  'round',
  'sec',
  'sech',
  'sign',
  'sin',
  'sinh',
  'sqrt',
  'square',
  'tan',
  'tanh',
  'xgcd',
] as const;

/** Constants and the `ans` variable holding the previous result. */
export const ALLOWED_CONSTANTS = ['pi', 'e', 'tau', 'phi', 'ans'] as const;

const ALLOWED_NAMES = new Set<string>([...ALLOWED_FUNCTIONS, ...ALLOWED_CONSTANTS]);

export const CALCULATOR_EXAMPLES = ['2+2', 'sin(pi/2)', 'sqrt(2)', '2^10', 'log10(1000)', '5!'] as const;

export type ExpressionValidation =
  | { ok: true; expression: string }
  | { ok: false; error: string };

/** Turns phone-keyboard symbols into mathjs syntax. */
export function normalizeExpression(input: string): string {
  return input
    .replace(/[×⋅·]/g, '*')
    .replace(/÷/g, '/')
    .replace(/[−–—]/g, '-')
    .replace(/π/g, 'pi')
    .replace(/√/g, 'sqrt')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .trim();
}

/**
 * Rejects anything outside a small arithmetic grammar before mathjs sees it.
 *
 * The expression parser is not a sandbox, so this is an allowlist, not a
 * blocklist: only numbers, arithmetic operators, brackets and a fixed set of
 * math functions/constants can reach `evaluate`. Strings, arrays, objects,
 * assignment, comments and property access are all impossible.
 */
export function validateExpression(input: string): ExpressionValidation {
  const expression = normalizeExpression(input);
  if (!expression) return { ok: false, error: 'Enter an expression to evaluate.' };
  if (expression.length > MAX_EXPRESSION_LENGTH) {
    return { ok: false, error: `Keep expressions under ${MAX_EXPRESSION_LENGTH} characters.` };
  }
  if (!/^[0-9A-Za-z+\-*/^!%.,()\s]+$/.test(expression)) {
    return {
      ok: false,
      error: 'Use numbers, + − × ÷ ^ ! and brackets only — strings, lists and assignments are not allowed.',
    };
  }
  if (/[A-Za-z_]\s*\.|\.[ \t]*[A-Za-z_]/.test(expression)) {
    return { ok: false, error: 'Property access is not allowed in expressions.' };
  }

  // Hide scientific-notation literals (1e3, 2.5E-4) so their exponent is not
  // mistaken for a variable.
  const withoutExponents = expression.replace(/(?:\d+(?:\.\d*)?|\.\d+)[eE][+-]?\d+/g, '0');
  const identifiers = withoutExponents.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? [];
  for (const name of identifiers) {
    if (!ALLOWED_NAMES.has(name)) {
      return {
        ok: false,
        error: `“${name}” is not available. Try sin, cos, tan, sqrt, log, pi or ans.`,
      };
    }
  }

  let depth = 0;
  for (const character of expression) {
    if (character === '(') {
      depth += 1;
      if (depth > MAX_NESTING_DEPTH) return { ok: false, error: 'Too many nested brackets.' };
    } else if (character === ')') {
      depth -= 1;
      if (depth < 0) return { ok: false, error: 'Check that every closing bracket has an opening bracket.' };
    }
  }
  if (depth !== 0) return { ok: false, error: 'Check that every opening bracket has a closing bracket.' };

  return { ok: true, expression };
}

/** Formats a finite result with ~12 significant digits, avoiding float noise. */
export function formatResult(value: number): string {
  if (!Number.isFinite(value)) return '—';
  if (Object.is(value, -0) || value === 0) return '0';
  const absolute = Math.abs(value);
  if (absolute >= 1e15 || absolute < 1e-9) {
    const [mantissa, exponent] = value.toExponential(10).split('e');
    const trimmed = (mantissa ?? '').replace(/\.?0+$/, '');
    return `${trimmed}e${exponent}`;
  }
  return String(Number.parseFloat(value.toPrecision(12)));
}

export type Evaluation =
  | { ok: true; expression: string; value: number; formatted: string }
  | { ok: false; error: string };

type MathInstance = {
  evaluate: (expression: string, scope?: Record<string, number>) => unknown;
};

let mathPromise: Promise<MathInstance> | null = null;

/** Loads mathjs's number-only build once, on the first evaluation. */
function getMath(): Promise<MathInstance> {
  if (!mathPromise) {
    mathPromise = import('mathjs/number')
      .then(({ create, all }) => create(all) as unknown as MathInstance)
      .catch((error: unknown) => {
        // Allow a retry if the lazy chunk failed to load (e.g. offline).
        mathPromise = null;
        throw error;
      });
  }
  return mathPromise;
}

function describeError(error: unknown): string {
  const message = error instanceof Error ? error.message : '';
  if (/undefined symbol|undefined function/i.test(message)) {
    return 'Unknown name. Allowed constants are pi, e, tau, phi and ans.';
  }
  if (/parenthesis|unexpected|syntax|end of expression|value expected/i.test(message)) {
    return 'Invalid expression. Check the operators and brackets.';
  }
  if (/too many arguments|unexpected type|dimension/i.test(message)) {
    return 'Check the number of arguments passed to that function.';
  }
  return 'That expression could not be evaluated.';
}

/**
 * Validates, then evaluates an expression locally with mathjs. mathjs is
 * imported lazily so the calculator's initial UI stays light.
 */
export async function evaluateExpression(input: string, previousResult?: number): Promise<Evaluation> {
  const validated = validateExpression(input);
  if (!validated.ok) return validated;

  try {
    const math = await getMath();
    const scope: Record<string, number> =
      previousResult !== undefined && Number.isFinite(previousResult) ? { ans: previousResult } : {};
    const raw = math.evaluate(validated.expression, scope);
    if (typeof raw !== 'number') {
      return { ok: false, error: 'That expression does not produce a single real number.' };
    }
    if (Number.isNaN(raw)) {
      return { ok: false, error: 'The result is not a real number. Check roots and function domains.' };
    }
    if (!Number.isFinite(raw)) {
      return { ok: false, error: 'The result is too large or divides by zero.' };
    }
    return { ok: true, expression: validated.expression, value: raw, formatted: formatResult(raw) };
  } catch (error) {
    return { ok: false, error: describeError(error) };
  }
}

/** Inserts a keypad token at the current selection. */
export function insertAtSelection(
  expression: string,
  token: string,
  selectionStart?: number,
  selectionEnd?: number,
): { value: string; caret: number } {
  const start = Math.min(Math.max(selectionStart ?? expression.length, 0), expression.length);
  const end = Math.min(Math.max(selectionEnd ?? start, start), expression.length);
  const value = `${expression.slice(0, start)}${token}${expression.slice(end)}`;
  if (value.length > MAX_EXPRESSION_LENGTH) return { value: expression, caret: start };
  return { value, caret: start + token.length };
}
