import { describe, expect, it } from 'vitest';
import { supportedDialects } from 'sql-formatter';
import {
  cleanSqlErrorMessage,
  formatSql,
  isSqlDialect,
  isSqlKeywordCase,
  KEYWORD_CASES,
  MAX_SQL_BYTES,
  SQL_DIALECT_HELP,
  SQL_DIALECT_LABELS,
  SQL_DIALECTS,
  SQL_KEYWORD_CASE_LABELS,
} from './logic';

describe('sql-formatter logic', () => {
  it('exposes supported dialect metadata', () => {
    expect(SQL_DIALECTS).toEqual(['sql', 'postgresql', 'mysql', 'sqlite', 'tsql', 'bigquery']);
    expect(SQL_DIALECTS.every((dialect) => supportedDialects.includes(dialect))).toBe(true);
    expect(isSqlDialect('postgresql')).toBe(true);
    expect(isSqlDialect('oracle')).toBe(false);
    for (const dialect of SQL_DIALECTS) {
      expect(SQL_DIALECT_LABELS[dialect].length).toBeGreaterThan(2);
      expect(SQL_DIALECT_HELP[dialect].length).toBeGreaterThan(10);
    }
    expect(KEYWORD_CASES).toEqual(['upper', 'lower', 'preserve']);
    expect(isSqlKeywordCase('upper')).toBe(true);
    expect(isSqlKeywordCase('mixed')).toBe(false);
    expect(Object.values(SQL_KEYWORD_CASE_LABELS)).toEqual(['UPPER', 'lower', 'Preserve']);
  });

  it('formats SELECT/JOIN queries with indentation', () => {
    const result = formatSql('select a,b from t join u on t.id=u.id where x=1', {
      dialect: 'sql',
      keywordCase: 'upper',
      indent: 2,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.output).toBe('SELECT\n  a,\n  b\nFROM\n  t\n  JOIN u ON t.id = u.id\nWHERE\n  x = 1');
    expect(result.lines).toBe(8);
    expect(result.bytes).toBeGreaterThan(result.lines);
  });

  it('honours keyword casing and tab width', () => {
    const lower = formatSql('SELECT a FROM t', { keywordCase: 'lower', indent: 2 });
    expect(lower.ok && lower.output).toBe('select\n  a\nfrom\n  t');

    const preserve = formatSql('SeLeCt a FrOm t', { keywordCase: 'preserve', indent: 2 });
    expect(preserve.ok && preserve.output).toBe('SeLeCt\n  a\nFrOm\n  t');

    const wide = formatSql('SELECT a FROM t', { keywordCase: 'upper', indent: 4 });
    expect(wide.ok && wide.output).toBe('SELECT\n    a\nFROM\n    t');
  });

  it('applies dialect-specific parsing rules', () => {
    const postgres = formatSql('select a::text, b from t', { dialect: 'postgresql', keywordCase: 'upper' });
    expect(postgres.ok).toBe(true);
    if (postgres.ok) expect(postgres.output).toBe('SELECT\n  a::text,\n  b\nFROM\n  t');

    const mysqlCast = formatSql('select a::text from t', { dialect: 'mysql' });
    expect(mysqlCast.ok).toBe(false);
    if (!mysqlCast.ok) expect(mysqlCast.error).toContain('Parse error');

    const mysqlBackticks = formatSql('select `a` from `t`', { dialect: 'mysql' });
    expect(mysqlBackticks.ok && mysqlBackticks.output).toBe('SELECT\n  `a`\nFROM\n  `t`');

    const tsql = formatSql('select top 10 * from t', { dialect: 'tsql', keywordCase: 'upper' });
    expect(tsql.ok && tsql.output).toBe('SELECT\n  TOP 10 *\nFROM\n  t');
  });

  it('rejects empty input', () => {
    expect(formatSql('   ')).toEqual({ ok: false, error: 'Paste or type some SQL first.' });
    expect(formatSql('\n\t')).toEqual({ ok: false, error: 'Paste or type some SQL first.' });
  });

  it('reports clear, bounded formatter errors with line info', () => {
    const unterminated = formatSql("select 'unterminated");
    expect(unterminated.ok).toBe(false);
    if (unterminated.ok) return;
    expect(unterminated.error).toContain('Parse error');
    expect(unterminated.error).toContain('line 1');
    expect(unterminated.error.length).toBeLessThan(300);

    const closeParen = formatSql('select )');
    expect(closeParen.ok).toBe(false);
    if (closeParen.ok) return;
    expect(closeParen.error).toContain('line 1');
    expect(closeParen.error.length).toBeLessThanOrEqual(300);
  });

  it('cleans unknown errors and truncates long messages', () => {
    expect(cleanSqlErrorMessage(new Error('boom'))).toBe('Could not format this SQL: boom');
    expect(cleanSqlErrorMessage('')).toBe('Could not format this SQL. Check the syntax or try a different dialect.');
    expect(cleanSqlErrorMessage(new Error(`Parse error: ${'x'.repeat(500)}`))).toHaveLength(300);
  });

  it('rejects input over the 500 KB cap before formatting', () => {
    const result = formatSql(`select ${'a'.repeat(MAX_SQL_BYTES)}`);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain('500 KB');
      expect(result.error).toContain('over the');
    }
  });
});
