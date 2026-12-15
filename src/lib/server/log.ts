import 'server-only';

const LEVELS: Record<string, number> = { debug: 10, info: 20, warn: 30, error: 40, silent: 100 };

type LogFields = Record<string, unknown>;

/**
 * Structured single-line JSON logs. Never pass user input, file contents,
 * passwords or tokens in `fields`.
 */
export function log(level: 'debug' | 'info' | 'warn' | 'error', message: string, fields: LogFields = {}): void {
  const configured = LEVELS[(process.env.LOG_LEVEL ?? 'info').toLowerCase()] ?? 20;
  if ((LEVELS[level] ?? 20) < configured) return;
  const line = JSON.stringify({ ts: new Date().toISOString(), level, message, ...fields });
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}
