import { createTwoFilesPatch, diffLines } from 'diff';

export type DiffKind = 'same' | 'add' | 'remove';
export type DiffRow = {
  kind: DiffKind;
  text: string;
  /** 1-based line number in the original, or null for inserted lines. */
  oldLine: number | null;
  /** 1-based line number in the changed text, or null for removed lines. */
  newLine: number | null;
};

export type DiffStats = { additions: number; deletions: number; unchanged: number; changed: boolean };

function splitPartLines(value: string): string[] {
  const lines = value.split('\n');
  // diffLines keeps line endings on each part; the final empty element is not a line.
  if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  return lines;
}

/** Unified line-by-line rows with old/new line numbers. Pure and deterministic. */
export function computeDiff(left: string, right: string, ignoreWhitespace = false): DiffRow[] {
  // A trailing newline at EOF is not a meaningful line change for this tool;
  // without this, adding a line at the end also re-marks the old last line.
  const parts = diffLines(left, right, { ignoreWhitespace, ignoreNewlineAtEof: true });
  const rows: DiffRow[] = [];
  let oldLine = 1;
  let newLine = 1;
  for (const part of parts) {
    const kind: DiffKind = part.added ? 'add' : part.removed ? 'remove' : 'same';
    for (const raw of splitPartLines(part.value)) {
      const text = raw.replace(/\r$/, '');
      if (kind === 'add') {
        rows.push({ kind, text, oldLine: null, newLine: newLine++ });
      } else if (kind === 'remove') {
        rows.push({ kind, text, oldLine: oldLine++, newLine: null });
      } else {
        rows.push({ kind, text, oldLine: oldLine++, newLine: newLine++ });
      }
    }
  }
  return rows;
}

export function diffStats(rows: DiffRow[]): DiffStats {
  let additions = 0;
  let deletions = 0;
  let unchanged = 0;
  for (const row of rows) {
    if (row.kind === 'add') additions += 1;
    else if (row.kind === 'remove') deletions += 1;
    else unchanged += 1;
  }
  return { additions, deletions, unchanged, changed: additions > 0 || deletions > 0 };
}

/** Standard unified patch, suitable for `git apply` / `patch -p1`. */
export function buildPatch(left: string, right: string, ignoreWhitespace = false): string {
  return createTwoFilesPatch('original.txt', 'changed.txt', left, right, '', '', { context: 3, ignoreWhitespace });
}

export function formatDiffSummary(stats: DiffStats): string {
  if (!stats.changed) return 'No differences';
  return `+${stats.additions} added, -${stats.deletions} removed, ${stats.unchanged} unchanged`;
}
