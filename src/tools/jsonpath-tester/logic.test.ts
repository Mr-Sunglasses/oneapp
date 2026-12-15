import { describe, expect, it } from 'vitest';
import { runJsonPath } from './logic';

const STORE = JSON.stringify({
  store: {
    book: [
      { category: 'reference', author: 'Nigel Rees', title: 'Sayings of the Century', price: 8.95 },
      { category: 'fiction', author: 'Evelyn Waugh', title: 'Sword of Honour', price: 12.99 },
      { category: 'fiction', author: 'Herman Melville', title: 'Moby Dick', isbn: '0-553-21311-3', price: 8.99 },
    ],
    bicycle: { color: 'red', price: 19.95 },
  },
});

describe('jsonpath-tester logic', () => {
  it('returns the root value for $', () => {
    const result = runJsonPath(STORE, '$');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.count).toBe(1);
    expect(result.result[0]).toEqual(JSON.parse(STORE));
  });

  it('evaluates wildcard and recursive paths', () => {
    const authors = runJsonPath(STORE, '$.store.book[*].author');
    expect(authors.ok).toBe(true);
    if (authors.ok) {
      expect(authors.result).toEqual(['Nigel Rees', 'Evelyn Waugh', 'Herman Melville']);
      expect(authors.output).toContain('"Nigel Rees"');
    }

    const recursive = runJsonPath(STORE, '$..author');
    expect(recursive.ok).toBe(true);
    if (recursive.ok) expect(recursive.count).toBe(3);

    const lastBook = runJsonPath(STORE, '$..book[-1:].title');
    expect(lastBook.ok).toBe(true);
    if (lastBook.ok) expect(lastBook.result).toEqual(['Moby Dick']);
  });

  it('evaluates filter expressions without native eval', () => {
    const cheap = runJsonPath(STORE, '$.store.book[?(@.price < 10)].title');
    expect(cheap.ok).toBe(true);
    if (!cheap.ok) return;
    expect(cheap.result).toEqual(['Sayings of the Century', 'Moby Dick']);

    const fiction = runJsonPath(STORE, '$.store.book[?(@.category === "fiction" && @.isbn)].author');
    expect(fiction.ok).toBe(true);
    if (fiction.ok) expect(fiction.result).toEqual(['Herman Melville']);
  });

  it('returns an empty result when nothing matches', () => {
    const result = runJsonPath(STORE, '$.store.book[*].missingField');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.result).toEqual([]);
    expect(result.count).toBe(0);
    expect(result.output).toBe('[]');
  });

  it('reports invalid JSON with line and column', () => {
    const result = runJsonPath('{\n  "a": 1,\n  "b": oops\n}', '$');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.line).toBe(3);
    expect(result.column).toBeGreaterThan(1);
    expect(result.error.length).toBeGreaterThan(0);
  });

  it('reports invalid JSONPath expressions', () => {
    const result = runJsonPath(STORE, '$.store.book[?(@.price < )].title');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.length).toBeGreaterThan(0);
  });

  it('rejects empty JSON or path', () => {
    expect(runJsonPath('   ', '$')).toEqual({ ok: false, error: 'Paste or type some JSON first.' });
    const noPath = runJsonPath(STORE, '  ');
    expect(noPath.ok).toBe(false);
    if (!noPath.ok) expect(noPath.error).toContain('Enter a JSONPath expression');
  });

  it('blocks constructor escapes in expressions', () => {
    const result = runJsonPath(STORE, '$.store.book[?(@.constructor.constructor("return process")())]');
    expect(result.ok).toBe(false);
  });
});
