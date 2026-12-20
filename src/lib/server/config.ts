import 'server-only';
import { readFileSync, statSync } from 'node:fs';
import { log } from '@/lib/server/log';
import { CATEGORY_IDS, type CategoryId, type ToolMeta } from '@/tools/_types';

export type AuthMode = 'none' | 'password' | 'proxy';
export type AuthScope = 'all' | 'server-tools';
export type ThemePreference = 'system' | 'light' | 'dark';

export type ServerConfig = {
  appName: string;
  serverTools: boolean;
  enabledTools: string[];
  disabledTools: string[];
  disabledCategories: CategoryId[];
  allowAbuseTools: boolean;
  authMode: AuthMode;
  authScope: AuthScope;
  authPasswordHash: string;
  authPassword: string;
  sessionSecret: string;
  sessionTtlHours: number;
  sessionVersion: string;
  proxyAuthHeader: string;
  clientIpHeader: string;
  trustProxyHops: number;
  allowPrivateTargets: boolean;
  rateLimitPerMin: number;
  globalRateLimitPerMin: number;
  globalConcurrency: number;
  dnsResolvers: string[];
  dataDir: string;
  pasteMaxBytes: number;
  fileDropMaxBytes: number;
  fileDropMaxTotalBytes: number;
  logLevel: string;
  basePath: string;
  defaultTheme: ThemePreference;
  searchIndexing: boolean;
  version: string;
  buildId: string;
};

/** Minimum length for AUTH_PASSWORD when no pre-computed hash is configured. */
export const MIN_PASSWORD_LENGTH = 8;

const TRUE = new Set(['1', 'true', 'on', 'yes', 'enabled']);
const FALSE = new Set(['0', 'false', 'off', 'no', 'disabled']);
const AUTH_MODES: readonly AuthMode[] = ['none', 'password', 'proxy'];
const AUTH_SCOPES: readonly AuthScope[] = ['server-tools', 'all'];

function boolEnv(value: string | undefined, fallback: boolean): boolean {
  if (!value) return fallback;
  const normalized = value.trim().toLowerCase();
  if (TRUE.has(normalized)) return true;
  if (FALSE.has(normalized)) return false;
  return fallback;
}

function listEnv(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function intEnv(value: string | undefined, fallback: number, min: number, max: number): number {
  const parsed = Number.parseInt(value ?? '', 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

type FileDefaults = { theme?: string };

type FileCacheEntry = {
  signature: string;
  data: FileDefaults;
};

const defaultsFileCache = new Map<string, FileCacheEntry>();

function readDefaultsFile(path: string): FileDefaults {
  if (!path) return {};
  let signature: string;
  try {
    const stats = statSync(path, { bigint: true });
    signature = `${stats.ino}:${stats.mtimeNs}:${stats.ctimeNs}:${stats.size}`;
  } catch {
    defaultsFileCache.delete(path);
    return {};
  }
  const cached = defaultsFileCache.get(path);
  if (cached && cached.signature === signature) return cached.data;

  let data: FileDefaults = {};
  try {
    const parsed = JSON.parse(readFileSync(path, 'utf8')) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const record = parsed as Record<string, unknown>;
      const theme = typeof record.theme === 'string' ? record.theme : undefined;
      if (theme !== undefined) data = { theme };
    }
  } catch {
    data = {};
  }
  defaultsFileCache.set(path, { signature, data });
  return data;
}

function normalizeBasePath(value: string | undefined): string {
  const trimmed = (value ?? '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

function parseAuthMode(value: string | undefined): AuthMode {
  const raw = (value ?? '').trim();
  if (!raw) return 'none';
  const normalized = raw.toLowerCase();
  if ((AUTH_MODES as readonly string[]).includes(normalized)) return normalized as AuthMode;
  throw new Error(`Invalid AUTH_MODE "${raw}" (expected one of: ${AUTH_MODES.join(', ')})`);
}

function normalizeHeaderName(value: string | undefined): string {
  const normalized = (value ?? '').trim().toLowerCase();
  return /^[a-z0-9_-]+$/.test(normalized) ? normalized : '';
}

function parseAuthScope(value: string | undefined): AuthScope {
  const raw = (value ?? '').trim();
  if (!raw) return 'server-tools';
  const normalized = raw.toLowerCase();
  if ((AUTH_SCOPES as readonly string[]).includes(normalized)) return normalized as AuthScope;
  throw new Error(`Invalid AUTH_SCOPE "${raw}" (expected one of: ${AUTH_SCOPES.join(', ')})`);
}

let passwordAuthWarningLogged = false;
let passwordPrecedenceWarningLogged = false;

/** Reset the one-time password-mode startup warnings. For tests only. */
export function resetPasswordAuthWarningForTests(): void {
  passwordAuthWarningLogged = false;
  passwordPrecedenceWarningLogged = false;
}

let proxyHopsWarningLogged = false;

/** Reset the one-time TRUST_PROXY_HOPS=0 startup warning. For tests only. */
export function resetProxyHopsWarningForTests(): void {
  proxyHopsWarningLogged = false;
}

function warnIfProxyHopsMisconfigured(config: ServerConfig): void {
  if (proxyHopsWarningLogged || config.trustProxyHops !== 0 || !config.serverTools || config.clientIpHeader) return;
  proxyHopsWarningLogged = true;
  log(
    'warn',
    'TRUST_PROXY_HOPS=0 disables X-Forwarded-For handling, but Next.js does not expose the socket address to route handlers. ' +
      'All direct clients therefore share one per-IP rate-limit bucket. ' +
      'Recommended: put a reverse proxy in front of OneApp and set TRUST_PROXY_HOPS to the exact number of proxies (for example TRUST_PROXY_HOPS=1).',
  );
}

function warnIfPasswordAuthMisconfigured(config: ServerConfig): void {
  if (config.authMode !== 'password') return;
  if (!passwordPrecedenceWarningLogged && config.authPasswordHash && config.authPassword) {
    passwordPrecedenceWarningLogged = true;
    log(
      'warn',
      'Both AUTH_PASSWORD_HASH and AUTH_PASSWORD are set; AUTH_PASSWORD_HASH takes precedence and AUTH_PASSWORD is ignored.',
    );
  }
  if (passwordAuthWarningLogged) return;
  const problems: string[] = [];
  if (!config.authPasswordHash) {
    if (!config.authPassword) problems.push('AUTH_PASSWORD_HASH or AUTH_PASSWORD is missing');
    else if (config.authPassword.length < MIN_PASSWORD_LENGTH) {
      problems.push(`AUTH_PASSWORD must be at least ${MIN_PASSWORD_LENGTH} characters`);
    }
  }
  if (!config.sessionSecret) problems.push('SESSION_SECRET is missing');
  else if (config.sessionSecret.length < 16) problems.push('SESSION_SECRET must be at least 16 characters');
  if (problems.length === 0) return;
  passwordAuthWarningLogged = true;
  log(
    'error',
    `AUTH_MODE=password is not fully configured: ${problems.join('; ')}. Password sign-in will fail until this is fixed.`,
  );
}

/**
 * Configuration is read from the environment on every request (never NEXT_PUBLIC_)
 * so one image can be configured entirely at runtime (plan section 7.10).
 */
export function getServerConfig(): ServerConfig {
  const env = process.env;
  const fileDefaults = readDefaultsFile(env.CONFIG_FILE ?? '');
  const authMode = parseAuthMode(env.AUTH_MODE);
  const authScope = parseAuthScope(env.AUTH_SCOPE);

  const disabledCategories = listEnv(env.DISABLED_CATEGORIES).filter((id): id is CategoryId =>
    (CATEGORY_IDS as readonly string[]).includes(id),
  );

  const themeRaw = (typeof fileDefaults.theme === 'string' ? fileDefaults.theme : 'system').toLowerCase();
  const defaultTheme: ThemePreference =
    themeRaw === 'light' || themeRaw === 'dark' ? themeRaw : 'system';

  const config: ServerConfig = {
    appName: (env.APP_NAME ?? 'OneApp').trim() || 'OneApp',
    serverTools: boolEnv(env.SERVER_TOOLS, true),
    enabledTools: listEnv(env.ENABLED_TOOLS),
    disabledTools: listEnv(env.DISABLED_TOOLS),
    disabledCategories,
    allowAbuseTools: boolEnv(env.ALLOW_ABUSE_TOOLS, false),
    authMode,
    authScope,
    authPasswordHash: env.AUTH_PASSWORD_HASH ?? '',
    authPassword: env.AUTH_PASSWORD ?? '',
    sessionSecret: env.SESSION_SECRET ?? '',
    sessionTtlHours: intEnv(env.SESSION_TTL_HOURS, 720, 1, 8760),
    sessionVersion: (env.SESSION_VERSION ?? '').trim() || '1',
    proxyAuthHeader: (env.AUTH_PROXY_HEADER ?? 'Remote-User').trim() || 'Remote-User',
    // Only trusted when every request passes through a proxy that overwrites
    // this header (for example cf-connecting-ip behind Cloudflare Tunnel).
    clientIpHeader: normalizeHeaderName(env.CLIENT_IP_HEADER),
    trustProxyHops: intEnv(env.TRUST_PROXY_HOPS, 1, 0, 10),
    allowPrivateTargets: boolEnv(env.ALLOW_PRIVATE_TARGETS, false),
    rateLimitPerMin: intEnv(env.RATE_LIMIT_PER_MIN, 60, 1, 100000),
    globalRateLimitPerMin: intEnv(env.GLOBAL_RATE_LIMIT_PER_MIN, 600, 1, 1000000),
    globalConcurrency: intEnv(env.GLOBAL_CONCURRENCY, 32, 1, 1000),
    dnsResolvers: listEnv(env.DNS_RESOLVERS),
    dataDir: env.DATA_DIR?.trim() || '/data',
    pasteMaxBytes: intEnv(env.PASTE_MAX_BYTES, 256 * 1024, 1024, 10 * 1024 * 1024),
    fileDropMaxBytes: intEnv(env.FILEDROP_MAX_BYTES, 25 * 1024 * 1024, 1024, 512 * 1024 * 1024),
    fileDropMaxTotalBytes: intEnv(
      env.FILEDROP_MAX_TOTAL_BYTES,
      1024 * 1024 * 1024,
      1024 * 1024,
      1024 * 1024 * 1024 * 1024,
    ),
    logLevel: (env.LOG_LEVEL ?? 'info').toLowerCase(),
    basePath: normalizeBasePath(env.BASE_PATH),
    defaultTheme,
    searchIndexing: boolEnv(env.SEARCH_INDEXING, false),
    version: env.APP_VERSION ?? '1.2.0',
    buildId: env.APP_BUILD_ID ?? 'dev',
  };
  warnIfPasswordAuthMisconfigured(config);
  warnIfProxyHopsMisconfigured(config);
  return config;
}

export function isToolEnabled(meta: ToolMeta, config: ServerConfig): boolean {
  if (meta.runtime !== 'client' && !config.serverTools) return false;
  if (meta.risk === 'abuse' && !config.allowAbuseTools) return false;
  if (config.disabledTools.includes(meta.slug)) return false;
  if (config.enabledTools.length > 0 && !config.enabledTools.includes(meta.slug)) return false;
  if (config.disabledCategories.includes(meta.category)) return false;
  return true;
}

/** Safe subset sent to Client Components. Contains no secrets. */
export type PublicConfig = {
  appName: string;
  serverTools: boolean;
  authMode: AuthMode;
  authScope: AuthScope;
  signedIn: boolean;
  allowAbuseTools: boolean;
  disabledTools: string[];
  disabledCategories: CategoryId[];
  enabledTools: string[];
  defaultTheme: ThemePreference;
  basePath: string;
  version: string;
  buildId: string;
};

export function toPublicConfig(config: ServerConfig, signedIn: boolean): PublicConfig {
  return {
    appName: config.appName,
    serverTools: config.serverTools,
    authMode: config.authMode,
    authScope: config.authScope,
    signedIn,
    allowAbuseTools: config.allowAbuseTools,
    disabledTools: config.disabledTools,
    disabledCategories: config.disabledCategories,
    enabledTools: config.enabledTools,
    defaultTheme: config.defaultTheme,
    basePath: config.basePath,
    version: config.version,
    buildId: config.buildId,
  };
}
