import { describe, expect, it } from 'vitest';
import {
  evaluateExpression,
  formatResult,
  insertAtSelection,
  MAX_EXPRESSION_LENGTH,
  normalizeExpression,
  validateExpression,
} from './logic';

function valid(input: string): string {
  const result = validateExpression(input);
  if (!result.ok) throw new Error(result.error);
  return result.expression;
}

describe('scientific calculator logic', () => {
  it('normalizes phone-keyboard symbols', () => {
    expect(normalizeExpression('2 × 3 ÷ 4 − 1')).toBe('2 * 3 / 4 - 1');
    expect(normalizeExpression('2π + √(9)')).toBe('2pi + sqrt(9)');
    expect(normalizeExpression('3² + 2³')).toBe('3^2 + 2^3');
  });

  it('accepts arithmetic, functions, constants, factorials and scientific notation', () => {
    expect(valid('2+2')).toBe('2+2');
    expect(valid('sin(pi/2) + sqrt(2)')).toBe('sin(pi/2) + sqrt(2)');
    expect(valid('2^10 - 5! + ans')).toBe('2^10 - 5! + ans');
    expect(valid('1e3 + 2.5E-4')).toBe('1e3 + 2.5E-4');
    expect(valid('2pi')).toBe('2pi');
    expect(valid('max(1, 2, 3) + hypot(3, 4)')).toBe('max(1, 2, 3) + hypot(3, 4)');
  });

  it('rejects empty, oversized and non-arithmetic input', () => {
    expect(validateExpression('   ')).toEqual({ ok: false, error: 'Enter an expression to evaluate.' });
    expect(validateExpression('1+'.repeat(MAX_EXPRESSION_LENGTH)).ok).toBe(false);
    expect(validateExpression('2+2=4').ok).toBe(false);
    expect(validateExpression('2;3').ok).toBe(false);
    expect(validateExpression('[1,2]').ok).toBe(false);
    expect(validateExpression('"hello"').ok).toBe(false);
    expect(validateExpression('2 < 3').ok).toBe(false);
    expect(validateExpression("sqrt('9')").ok).toBe(false);
  });

  it('uses an allowlist for functions and blocks property access', () => {
    const blocked = validateExpression('import("x")');
    expect(blocked.ok).toBe(false);

    for (const expression of ['createUnit("foo")', 'evaluate("2+2")', 'parse("2+2")', 'simplify("x")', '2derivative(3)']) {
      expect(validateExpression(expression).ok, expression).toBe(false);
    }
    expect(validateExpression('sin.pi').ok).toBe(false);
    expect(validateExpression('pi.sin').ok).toBe(false);
    expect(validateExpression('unknown(2)').ok).toBe(false);
    expect(valid('sqrt(4)')).toBe('sqrt(4)');
  });

  it('checks bracket balance and nesting depth', () => {
    expect(validateExpression('(2+3').ok).toBe(false);
    expect(validateExpression('2+3)').ok).toBe(false);
    expect(validateExpression('((((2))))').ok).toBe(true);
    expect(validateExpression(`${'('.repeat(30)}2${')'.repeat(30)}`).ok).toBe(false);
  });

  it('formats results without float noise and handles extremes', () => {
    expect(formatResult(4)).toBe('4');
    expect(formatResult(0.30000000000000004)).toBe('0.3');
    expect(formatResult(1 / 3)).toBe('0.333333333333');
    expect(formatResult(1024)).toBe('1024');
    expect(formatResult(1e-10)).toBe('1e-10');
    expect(formatResult(1.23e-10)).toBe('1.23e-10');
    expect(formatResult(1e20)).toContain('e+20');
    expect(formatResult(Number.NaN)).toBe('—');
    expect(formatResult(Number.POSITIVE_INFINITY)).toBe('—');
    expect(formatResult(-0)).toBe('0');
  });

  it('inserts keypad tokens at the cursor and respects the length cap', () => {
    expect(insertAtSelection('2+2', '^2', 3, 3)).toEqual({ value: '2+2^2', caret: 5 });
    expect(insertAtSelection('24', '2', 1, 2)).toEqual({ value: '22', caret: 2 });
    expect(insertAtSelection('abc', 'x', 99, 99)).toEqual({ value: 'abcx', caret: 4 });
    expect(insertAtSelection('x', 'y', -3, -1)).toEqual({ value: 'yx', caret: 1 });
    expect(insertAtSelection('9'.repeat(MAX_EXPRESSION_LENGTH), '1')).toEqual({
      value: '9'.repeat(MAX_EXPRESSION_LENGTH),
      caret: MAX_EXPRESSION_LENGTH,
    });
  });

  it('evaluates real expressions with mathjs', async () => {
    const basic = await evaluateExpression('2+2');
    expect(basic.ok).toBe(true);
    if (basic.ok) {
      expect(basic.value).toBe(4);
      expect(basic.formatted).toBe('4');
      expect(basic.expression).toBe('2+2');
    }

    const trig = await evaluateExpression('sin(pi/2)');
    expect(trig.ok && trig.value).toBeCloseTo(1, 12);

    const sqrt = await evaluateExpression('sqrt(2)');
    expect(sqrt.ok && sqrt.value).toBeCloseTo(Math.SQRT2, 12);

    const power = await evaluateExpression('2^10');
    expect(power.ok && power.value).toBe(1024);

    const logs = await evaluateExpression('log10(1000) + log(e)');
    expect(logs.ok && logs.value).toBeCloseTo(3 + 1, 10);

    const factorial = await evaluateExpression('5!');
    expect(factorial.ok && factorial.value).toBe(120);

    const unicode = await evaluateExpression('6 × 7');
    expect(unicode.ok && unicode.value).toBe(42);

    const scientific = await evaluateExpression('1e3 + 2.5e-1');
    expect(scientific.ok && scientific.value).toBe(1000.25);

    const chained = await evaluateExpression('ans * 2', 21);
    expect(chained.ok && chained.value).toBe(42);
  });

  it('returns friendly errors for invalid math', async () => {
    const divide = await evaluateExpression('1/0');
    expect(divide.ok).toBe(false);
    if (!divide.ok) expect(divide.error).toMatch(/divides by zero|too large/i);

    const domain = await evaluateExpression('sqrt(-4)');
    expect(domain.ok).toBe(false); // the number build returns NaN for sqrt(-4)
    if (!domain.ok) expect(domain.error).toMatch(/real number/i);

    const missing = await evaluateExpression('ans+1');
    expect(missing.ok).toBe(false);

    const blocked = await evaluateExpression('import(2)');
    expect(blocked.ok).toBe(false);

    const syntax = await evaluateExpression('2++');
    expect(syntax.ok).toBe(false);
  });
});
