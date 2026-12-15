import { format } from 'sql-formatter';
import type { SqlLanguage } from 'sql-formatter';
import { checkTextInputSize, MAX_SQL_BYTES } from '@/lib/input-caps';

export { MAX_SQL_BYTES };

export const SQL_DIALECTS = ['sql', 'postgresql', 'mysql', 'sqlite', 'tsql', 'bigquery'] as const;
export type SqlDialect = (typeof SQL_DIALECTS)[number];

export const SQL_DIALECT_LABELS: Record<SqlDialect, string> = {
  sql: 'Standard SQL',
  postgresql: 'PostgreSQL',
  mysql: 'MySQL',
  sqlite: 'SQLite',
  tsql: 'SQL Server (T-SQL)',
  bigquery: 'BigQuery',
};

export const SQL_DIALECT_HELP: Record<SqlDialect, string> = {
  sql: 'ANSI-style SQL. A safe default when the database is unknown.',
  postgresql: 'PostgreSQL, including :: casts and JSON operators.',
  mysql: 'MySQL and MariaDB, including backtick identifiers.',
  sqlite: 'SQLite syntax and typing rules.',
  tsql: 'SQL Server / Transact-SQL, including TOP and [bracketed] names.',
  bigquery: 'Google BigQuery, including backtick identifiers.',
};

export const SQL_DIALECT_LIST = SQL_DIALECTS.map((id) => ({
  id,
  label: SQL_DIALECT_LABELS[id],
  help: SQL_DIALECT_HELP[id],
}));

export const KEYWORD_CASES = ['upper', 'lower', 'preserve'] as const;
export type SqlKeywordCase = (typeof KEYWORD_CASES)[number];

export const SQL_KEYWORD_CASE_LABELS: Record<SqlKeywordCase, string> = {
  upper: 'UPPER',
  lower: 'lower',
  preserve: 'Preserve',
};

export const SQL_INDENTS = [2, 4] as const;
export type SqlIndent = (typeof SQL_INDENTS)[number];

export type SqlFormatOptions = {
  dialect: SqlDialect;
  keywordCase: SqlKeywordCase;
  indent: SqlIndent;
};

export const DEFAULT_SQL_FORMAT_OPTIONS: SqlFormatOptions = {
  dialect: 'sql',
  keywordCase: 'upper',
  indent: 2,
};

export type SqlFormatSuccess = {
  ok: true;
  output: string;
  bytes: number;
  lines: number;
};

export type SqlFormatFailure = { ok: false; error: string };

export type SqlFormatResult = SqlFormatSuccess | SqlFormatFailure;

export function isSqlDialect(value: string): value is SqlDialect {
  return (SQL_DIALECTS as readonly string[]).includes(value);
}

export function isSqlKeywordCase(value: string): value is SqlKeywordCase {
  return (KEYWORD_CASES as readonly string[]).includes(value);
}

/**
 * sql-formatter can attach a multi-kilobyte nearley grammar dump to parse
 * errors. The first line always carries the useful message and line/column,
 * so keep that and drop the rest.
 */
export function cleanSqlErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  const firstLine = raw
    .split('\n')
    .map((line) => line.trim())
    .find((line) => line.length > 0);
  if (!firstLine) return 'Could not format this SQL. Check the syntax or try a different dialect.';
  const message = /^Parse error/i.test(firstLine) ? firstLine : `Could not format this SQL: ${firstLine}`;
  return message.length > 300 ? `${message.slice(0, 299)}…` : message;
}

export function formatSql(input: string, options: Partial<SqlFormatOptions> = {}): SqlFormatResult {
  if (!input.trim()) return { ok: false, error: 'Paste or type some SQL first.' };

  const size = checkTextInputSize(input, MAX_SQL_BYTES, 'This SQL');
  if (!size.ok) return { ok: false, error: size.error };

  const dialect = options.dialect ?? DEFAULT_SQL_FORMAT_OPTIONS.dialect;
  const keywordCase = options.keywordCase ?? DEFAULT_SQL_FORMAT_OPTIONS.keywordCase;
  const indent = options.indent ?? DEFAULT_SQL_FORMAT_OPTIONS.indent;

  try {
    const output = format(input, {
      language: dialect as SqlLanguage,
      keywordCase,
      tabWidth: indent,
      useTabs: false,
    });
    return {
      ok: true,
      output,
      bytes: new TextEncoder().encode(output).length,
      lines: output.split('\n').length,
    };
  } catch (error) {
    return { ok: false, error: cleanSqlErrorMessage(error) };
  }
}
