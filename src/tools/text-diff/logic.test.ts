import { describe, expect, it } from 'vitest';
import { buildPatch, computeDiff, diffStats, formatDiffSummary, MAX_DIFF_BYTES, validateDiffInput } from './logic';

describe('text diff logic', () => {
  it('marks identical text as unchanged', () => {
    const rows = computeDiff('one\ntwo\n', 'one\ntwo\n');
    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.kind === 'same')).toBe(true);
    expect(diffStats(rows)).toEqual({ additions: 0, deletions: 0, unchanged: 2, changed: false });
    expect(formatDiffSummary(diffStats(rows))).toBe('No differences');
  });

  it('numbers added and removed lines independently', () => {
    const rows = computeDiff('alpha\nbeta\ngamma\n', 'alpha\nbeta changed\ngamma\ndelta\n');
    expect(rows.map((row) => [row.kind, row.oldLine, row.newLine])).toEqual([
      ['same', 1, 1],
      ['remove', 2, null],
      ['add', null, 2],
      ['same', 3, 3],
      ['add', null, 4],
    ]);
    const stats = diffStats(rows);
    expect(stats).toEqual({ additions: 2, deletions: 1, unchanged: 2, changed: true });
    expect(formatDiffSummary(stats)).toBe('+2 added, -1 removed, 2 unchanged');
  });

  it('can ignore leading and trailing whitespace differences', () => {
    const changed = computeDiff('a b  \n', 'a b\n');
    expect(diffStats(changed).changed).toBe(true);
    const ignored = computeDiff('a b  \n', 'a b\n', true);
    expect(diffStats(ignored).changed).toBe(false);
    // Internal spacing is still a real difference.
    expect(diffStats(computeDiff('a  b\n', 'a b\n', true)).changed).toBe(true);
  });

  it('handles empty sides and CRLF input', () => {
    const rows = computeDiff('', 'first\r\nsecond\r\n');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ kind: 'add', text: 'first', newLine: 1 });
    expect(diffStats(computeDiff('only\n', '')).deletions).toBe(1);
  });

  it('does not treat a missing trailing newline as a changed last line', () => {
    const rows = computeDiff('alpha\nbeta\ngamma', 'alpha\nbeta changed\ngamma\ndelta');
    const stats = diffStats(rows);
    expect(stats).toMatchObject({ additions: 2, deletions: 1, unchanged: 2 });
  });

  it('builds a unified patch', () => {
    const patch = buildPatch('a\nb\n', 'a\nc\n');
    expect(patch).toContain('--- original.txt');
    expect(patch).toContain('+++ changed.txt');
    expect(patch).toContain('-b');
    expect(patch).toContain('+c');
  });

  it('caps each side at the byte limit and skips diff/patch work when exceeded', () => {
    expect(validateDiffInput('small', 'text')).toEqual({ ok: true });
    const oversized = 'a'.repeat(MAX_DIFF_BYTES + 1);
    const leftTooBig = validateDiffInput(oversized, 'ok');
    expect(leftTooBig.ok).toBe(false);
    if (!leftTooBig.ok) expect(leftTooBig.error).toContain('500 KB');

    const rightTooBig = validateDiffInput('ok', 'é'.repeat(MAX_DIFF_BYTES / 2 + 1));
    expect(rightTooBig.ok).toBe(false);
    if (!rightTooBig.ok) expect(rightTooBig.error).toContain('changed text');

    expect(computeDiff(oversized, 'ok')).toEqual([]);
    expect(buildPatch(oversized, 'ok')).toBe('');
  });
});
