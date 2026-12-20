import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  getServerConfig,
  isToolEnabled,
  resetPasswordAuthWarningForTests,
  resetProxyHopsWarningForTests,
  toPublicConfig,
} from '@/lib/server/config';
import urlShortenerMeta from '@/tools/url-shortener/meta';
import fileDropMeta from '@/tools/file-drop/meta';
import encryptedPastebinMeta from '@/tools/encrypted-pastebin/meta';

const CONFIG_ENV_KEYS = [
  'APP_NAME',
  'SERVER_TOOLS',
  'ENABLED_TOOLS',
  'DISABLED_TOOLS',
  'DISABLED_CATEGORIES',
  'ALLOW_ABUSE_TOOLS',
  'AUTH_MODE',
  'AUTH_SCOPE',
  'AUTH_PASSWORD_HASH',
  'AUTH_PASSWORD',
  'SESSION_SECRET',
  'SESSION_TTL_HOURS',
  'SESSION_VERSION',
  'AUTH_PROXY_HEADER',
  'CLIENT_IP_HEADER',
  'TRUST_PROXY_HOPS',
  'ALLOW_PRIVATE_TARGETS',
  'RATE_LIMIT_PER_MIN',
  'GLOBAL_RATE_LIMIT_PER_MIN',
  'GLOBAL_CONCURRENCY',
  'DNS_RESOLVERS',
  'DATA_DIR',
  'PASTE_MAX_BYTES',
  'FILEDROP_MAX_BYTES',
  'FILEDROP_MAX_TOTAL_BYTES',
  'LOG_LEVEL',
  'BASE_PATH',
  'SEARCH_INDEXING',
  'CONFIG_FILE',
  'APP_VERSION',
  'APP_BUILD_ID',
] as const;

let savedEnv: Record<string, string | undefined> = {};
const tempDirs: string[] = [];

function tempConfigFile(): string {
  const dir = mkdtempSync(join(tmpdir(), 'oneapp-config-'));
  tempDirs.push(dir);
  return join(dir, 'config.json');
}

beforeEach(() => {
  savedEnv = {};
  for (const key of CONFIG_ENV_KEYS) {
    savedEnv[key] = process.env[key];
    delete process.env[key];
  }
  resetPasswordAuthWarningForTests();
  resetProxyHopsWarningForTests();
});

afterEach(() => {
  for (const key of CONFIG_ENV_KEYS) {
    const value = savedEnv[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('config parsing', () => {
  it('defaults auth mode and scope when unset or empty', () => {
    const defaultConfig = getServerConfig();
    expect(defaultConfig.authMode).toBe('none');
    expect(defaultConfig.authScope).toBe('server-tools');

    process.env.AUTH_MODE = '';
    process.env.AUTH_SCOPE = '   ';
    const emptyConfig = getServerConfig();
    expect(emptyConfig.authMode).toBe('none');
    expect(emptyConfig.authScope).toBe('server-tools');
  });

  it('parses all valid auth modes and scopes', () => {
    for (const mode of ['none', 'password', 'proxy'] as const) {
      process.env.AUTH_MODE = mode;
      expect(getServerConfig().authMode).toBe(mode);
    }
    process.env.AUTH_MODE = 'PASSWORD';
    expect(getServerConfig().authMode).toBe('password');

    for (const scope of ['server-tools', 'all'] as const) {
      process.env.AUTH_SCOPE = scope;
      expect(getServerConfig().authScope).toBe(scope);
    }
  });

  it('throws loudly for unknown non-empty AUTH_MODE values', () => {
    process.env.AUTH_MODE = 'bogus';
    expect(() => getServerConfig()).toThrow(/AUTH_MODE/);
    expect(() => getServerConfig()).toThrow(/bogus/);
  });

  it('throws loudly for unknown non-empty AUTH_SCOPE values', () => {
    process.env.AUTH_SCOPE = 'everything';
    expect(() => getServerConfig()).toThrow(/AUTH_SCOPE/);
    expect(() => getServerConfig()).toThrow(/everything/);
  });

  it('normalizes BASE_PATH', () => {
    process.env.BASE_PATH = 'oneapp/';
    expect(getServerConfig().basePath).toBe('/oneapp');
    process.env.BASE_PATH = ' /oneapp// ';
    expect(getServerConfig().basePath).toBe('/oneapp');
    process.env.BASE_PATH = '/';
    expect(getServerConfig().basePath).toBe('');
    process.env.BASE_PATH = '/nested/path/';
    expect(getServerConfig().basePath).toBe('/nested/path');
  });

  it('parses and clamps session TTL and file drop total quota', () => {
    const defaults = getServerConfig();
    expect(defaults.sessionTtlHours).toBe(720);
    expect(defaults.sessionVersion).toBe('1');
    expect(defaults.fileDropMaxTotalBytes).toBe(1024 * 1024 * 1024);

    process.env.SESSION_TTL_HOURS = '0';
    process.env.SESSION_VERSION = '  v2  ';
    process.env.FILEDROP_MAX_TOTAL_BYTES = '1';
    const clampedLow = getServerConfig();
    expect(clampedLow.sessionTtlHours).toBe(1);
    expect(clampedLow.sessionVersion).toBe('v2');
    expect(clampedLow.fileDropMaxTotalBytes).toBe(1024 * 1024);

    process.env.SESSION_TTL_HOURS = '999999';
    process.env.FILEDROP_MAX_TOTAL_BYTES = '999999999999999999';
    const clampedHigh = getServerConfig();
    expect(clampedHigh.sessionTtlHours).toBe(8760);
    expect(clampedHigh.fileDropMaxTotalBytes).toBe(1024 * 1024 * 1024 * 1024);

    process.env.SESSION_TTL_HOURS = 'not-a-number';
    process.env.SESSION_VERSION = '   ';
    process.env.FILEDROP_MAX_TOTAL_BYTES = '';
    const fallback = getServerConfig();
    expect(fallback.sessionTtlHours).toBe(720);
    expect(fallback.sessionVersion).toBe('1');
    expect(fallback.fileDropMaxTotalBytes).toBe(1024 * 1024 * 1024);
  });

  it('logs one warning when TRUST_PROXY_HOPS=0 and server tools are enabled', () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      process.env.TRUST_PROXY_HOPS = '0';
      process.env.SERVER_TOOLS = 'on';
      expect(() => getServerConfig()).not.toThrow();
      expect(() => getServerConfig()).not.toThrow();
      expect(spy).toHaveBeenCalledTimes(1);
      const line = String(spy.mock.calls[0]?.[0] ?? '');
      expect(line).toContain('TRUST_PROXY_HOPS=0');
      expect(line).toContain('one per-IP rate-limit bucket');
      expect(line).toContain('reverse proxy');
      expect(line).toContain('TRUST_PROXY_HOPS=1');

      spy.mockClear();
      resetProxyHopsWarningForTests();
      process.env.SERVER_TOOLS = 'off';
      expect(() => getServerConfig()).not.toThrow();
      expect(spy).not.toHaveBeenCalled();

      spy.mockClear();
      resetProxyHopsWarningForTests();
      process.env.SERVER_TOOLS = 'on';
      process.env.TRUST_PROXY_HOPS = '1';
      expect(() => getServerConfig()).not.toThrow();
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });

  it('accepts AUTH_PASSWORD as an alternative and warns once for short or ambiguous config', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      process.env.AUTH_MODE = 'password';
      process.env.SESSION_SECRET = 'test-session-secret-that-is-long-enough';
      process.env.AUTH_PASSWORD = 'correct-horse-battery';
      expect(getServerConfig().authPassword).toBe('correct-horse-battery');
      expect(errorSpy).not.toHaveBeenCalled();

      errorSpy.mockClear();
      resetPasswordAuthWarningForTests();
      process.env.AUTH_PASSWORD = 'short';
      expect(getServerConfig().authPassword).toBe('short');
      expect(errorSpy).toHaveBeenCalledTimes(1);
      const shortLine = String(errorSpy.mock.calls[0]?.[0] ?? '');
      expect(shortLine).toContain('AUTH_PASSWORD must be at least 8 characters');
      expect(shortLine).not.toContain('short');

      warnSpy.mockClear();
      process.env.AUTH_PASSWORD = 'correct-horse-battery';
      process.env.AUTH_PASSWORD_HASH = 'scrypt$16384$8$1$c2FsdA==$aGFzaA==';
      expect(() => getServerConfig()).not.toThrow();
      expect(() => getServerConfig()).not.toThrow();
      expect(warnSpy).toHaveBeenCalledTimes(1);
      const precedenceLine = String(warnSpy.mock.calls[0]?.[0] ?? '');
      expect(precedenceLine).toContain('AUTH_PASSWORD_HASH takes precedence');
      expect(precedenceLine).not.toContain('correct-horse-battery');
    } finally {
      warnSpy.mockRestore();
      errorSpy.mockRestore();
    }
  });

  it('normalizes CLIENT_IP_HEADER and suppresses the TRUST_PROXY_HOPS=0 warning', () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      process.env.TRUST_PROXY_HOPS = '0';
      process.env.SERVER_TOOLS = 'on';
      process.env.CLIENT_IP_HEADER = ' CF-Connecting-IP ';
      const config = getServerConfig();
      expect(config.clientIpHeader).toBe('cf-connecting-ip');
      expect(spy).not.toHaveBeenCalled();

      process.env.CLIENT_IP_HEADER = 'not a header';
      expect(getServerConfig().clientIpHeader).toBe('');
    } finally {
      spy.mockRestore();
    }
  });

  it('defaults SEARCH_INDEXING off and parses explicit on/off values', () => {
    expect(getServerConfig().searchIndexing).toBe(false);
    process.env.SEARCH_INDEXING = 'on';
    expect(getServerConfig().searchIndexing).toBe(true);
    process.env.SEARCH_INDEXING = 'true';
    expect(getServerConfig().searchIndexing).toBe(true);
    process.env.SEARCH_INDEXING = 'off';
    expect(getServerConfig().searchIndexing).toBe(false);
  });

  it('defaults version to the release version and allows APP_VERSION override', () => {
    expect(getServerConfig().version).toBe('1.2.0');
    process.env.APP_VERSION = '1.2.3-test';
    expect(getServerConfig().version).toBe('1.2.3-test');
  });

  it('exposes buildId in server and public config', () => {
    expect(getServerConfig().buildId).toBe('dev');
    process.env.APP_BUILD_ID = 'build-abc';
    const config = getServerConfig();
    expect(config.buildId).toBe('build-abc');
    expect(toPublicConfig(config, true).buildId).toBe('build-abc');
  });

  it('logs one clear error when password mode lacks credentials or has a short secret', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      process.env.AUTH_MODE = 'password';
      expect(() => getServerConfig()).not.toThrow();
      expect(() => getServerConfig()).not.toThrow();
      expect(spy).toHaveBeenCalledTimes(1);
      const line = String(spy.mock.calls[0]?.[0] ?? '');
      expect(line).toContain('AUTH_MODE=password');
      expect(line).toContain('AUTH_PASSWORD_HASH');
      expect(line).toContain('SESSION_SECRET');

      spy.mockClear();
      resetPasswordAuthWarningForTests();
      process.env.AUTH_PASSWORD_HASH = 'scrypt$16384$8$1$c2FsdA==$aGFzaA==';
      process.env.SESSION_SECRET = 'too-short';
      expect(() => getServerConfig()).not.toThrow();
      expect(spy).toHaveBeenCalledTimes(1);
      expect(String(spy.mock.calls[0]?.[0] ?? '')).toContain('at least 16 characters');

      spy.mockClear();
      resetPasswordAuthWarningForTests();
      process.env.SESSION_SECRET = 'test-session-secret-that-is-long-enough';
      expect(() => getServerConfig()).not.toThrow();
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });
});

describe('abuse tool gating', () => {
  it('keeps risk-flagged abuse tools off unless ALLOW_ABUSE_TOOLS is enabled', () => {
    const defaultConfig = getServerConfig();
    expect(defaultConfig.allowAbuseTools).toBe(false);
    expect(isToolEnabled(urlShortenerMeta, defaultConfig)).toBe(false);
    expect(isToolEnabled(fileDropMeta, defaultConfig)).toBe(false);
    expect(isToolEnabled(encryptedPastebinMeta, defaultConfig)).toBe(true);

    process.env.ALLOW_ABUSE_TOOLS = 'on';
    const enabledConfig = getServerConfig();
    expect(enabledConfig.allowAbuseTools).toBe(true);
    expect(isToolEnabled(urlShortenerMeta, enabledConfig)).toBe(true);
    expect(isToolEnabled(fileDropMeta, enabledConfig)).toBe(true);
  });
});

describe('CONFIG_FILE defaults', () => {
  it('ignores malformed JSON and wrong types without throwing', () => {
    const path = tempConfigFile();
    process.env.CONFIG_FILE = path;

    writeFileSync(path, '{not json');
    expect(getServerConfig().defaultTheme).toBe('system');

    writeFileSync(path, JSON.stringify({ theme: 42, favourites: 'qr-code-generator' }));
    expect(getServerConfig().defaultTheme).toBe('system');

    writeFileSync(path, JSON.stringify({ theme: { name: 'dark' }, favourites: { a: 1 } }));
    expect(getServerConfig().defaultTheme).toBe('system');

    writeFileSync(path, JSON.stringify(['not', 'an', 'object']));
    expect(getServerConfig().defaultTheme).toBe('system');
  });

  it('accepts valid themes and ignores removed favourites keys', () => {
    const path = tempConfigFile();
    process.env.CONFIG_FILE = path;
    writeFileSync(path, JSON.stringify({ theme: 'dark', favourites: ['word-counter', 'qr-code-generator'] }));
    const config = getServerConfig();
    expect(config.defaultTheme).toBe('dark');
    expect('defaultFavourites' in config).toBe(false);
    expect('defaultFavourites' in toPublicConfig(config, false)).toBe(false);

    writeFileSync(path, JSON.stringify({ theme: 'light' }));
    expect(getServerConfig().defaultTheme).toBe('light');

    writeFileSync(path, JSON.stringify({ theme: 'SYSTEM' }));
    expect(getServerConfig().defaultTheme).toBe('system');

    writeFileSync(path, JSON.stringify({ theme: 'blue' }));
    expect(getServerConfig().defaultTheme).toBe('system');
  });

  it('picks up changes to the file without restarting', () => {
    const path = tempConfigFile();
    process.env.CONFIG_FILE = path;

    writeFileSync(path, '{"theme":"dark"}');
    expect(getServerConfig().defaultTheme).toBe('dark');

    writeFileSync(path, '{"theme":"blue"}');
    const future = new Date(Date.now() + 5000);
    utimesSync(path, future, future);
    expect(getServerConfig().defaultTheme).toBe('system');

    writeFileSync(path, '{"theme":"light"}');
    expect(getServerConfig().defaultTheme).toBe('light');
  });
});
