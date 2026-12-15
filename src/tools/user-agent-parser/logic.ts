import { UAParser } from 'ua-parser-js';

export const MAX_USER_AGENT_LENGTH = 2048;

export type ParsedUserAgent = {
  ua: string;
  browser: { name?: string; version?: string; major?: string };
  engine: { name?: string; version?: string };
  os: { name?: string; version?: string };
  device: { vendor?: string; model?: string; type?: string };
  cpu: { architecture?: string };
};

export type UserAgentParseResult =
  | { ok: true; parsed: ParsedUserAgent }
  | { ok: false; error: string };

export type UserAgentSample = { label: string; ua: string };

/** A few representative strings for one-tap examples on a phone. */
export const SAMPLE_USER_AGENTS: UserAgentSample[] = [
  {
    label: 'Chrome on Windows',
    ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  },
  {
    label: 'Safari on iPhone',
    ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Mobile/15E148 Safari/604.1',
  },
  {
    label: 'Chrome on Android',
    ua: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Mobile Safari/537.36',
  },
  {
    label: 'Safari on iPad',
    ua: 'Mozilla/5.0 (iPad; CPU OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1',
  },
  {
    label: 'Googlebot',
    ua: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  },
];

const DEVICE_TYPE_LABELS: Record<string, string> = {
  mobile: 'Mobile',
  tablet: 'Tablet',
  console: 'Console',
  smarttv: 'Smart TV',
  wearable: 'Wearable',
  embedded: 'Embedded',
};

export function deviceTypeLabel(type: string | undefined): string {
  if (!type) return '';
  return DEVICE_TYPE_LABELS[type] ?? `${type.charAt(0).toUpperCase()}${type.slice(1)}`;
}

export function parseUserAgent(input: string): UserAgentParseResult {
  const ua = input.trim();
  if (!ua) return { ok: false, error: 'Paste or type a user-agent string first.' };
  if (ua.length > MAX_USER_AGENT_LENGTH) {
    return { ok: false, error: `User-agent strings over ${MAX_USER_AGENT_LENGTH} characters are not supported.` };
  }

  try {
    const parsed = new UAParser(ua).getResult();
    return {
      ok: true,
      parsed: {
        ua,
        browser: { name: parsed.browser.name, version: parsed.browser.version, major: parsed.browser.major },
        engine: { name: parsed.engine.name, version: parsed.engine.version },
        os: { name: parsed.os.name, version: parsed.os.version },
        device: { vendor: parsed.device.vendor, model: parsed.device.model, type: parsed.device.type },
        cpu: { architecture: parsed.cpu.architecture },
      },
    };
  } catch {
    return { ok: false, error: 'That user-agent string could not be parsed.' };
  }
}

export function formatNameVersion(part: { name?: string; version?: string }): string {
  const name = part.name?.trim();
  const version = part.version?.trim();
  if (name && version) return `${name} ${version}`;
  return name || version || '';
}

/** "Google Pixel 7 · Mobile", "Apple iPhone · Mobile" or just the available half. */
export function formatDevice(device: { vendor?: string; model?: string; type?: string }): string {
  const name = [device.vendor?.trim(), device.model?.trim()].filter(Boolean).join(' ');
  const type = deviceTypeLabel(device.type);
  if (name && type) return `${name} · ${type}`;
  return name || type;
}

export function hasDetectedData(parsed: ParsedUserAgent): boolean {
  return Boolean(
    parsed.browser.name ||
      parsed.browser.version ||
      parsed.engine.name ||
      parsed.engine.version ||
      parsed.os.name ||
      parsed.os.version ||
      parsed.device.vendor ||
      parsed.device.model ||
      parsed.device.type ||
      parsed.cpu.architecture,
  );
}

export function formatSummary(parsed: ParsedUserAgent): string {
  const unknown = 'Not detected';
  return [
    `Browser: ${formatNameVersion(parsed.browser) || unknown}`,
    `Engine: ${formatNameVersion(parsed.engine) || unknown}`,
    `OS: ${formatNameVersion(parsed.os) || unknown}`,
    `Device: ${formatDevice(parsed.device) || unknown}`,
    `CPU: ${parsed.cpu.architecture?.trim() || unknown}`,
    `User agent: ${parsed.ua}`,
  ].join('\n');
}

export function toJson(parsed: ParsedUserAgent): string {
  return JSON.stringify(
    {
      userAgent: parsed.ua,
      browser: {
        name: parsed.browser.name ?? null,
        version: parsed.browser.version ?? null,
        major: parsed.browser.major ?? null,
      },
      engine: {
        name: parsed.engine.name ?? null,
        version: parsed.engine.version ?? null,
      },
      os: {
        name: parsed.os.name ?? null,
        version: parsed.os.version ?? null,
      },
      device: {
        vendor: parsed.device.vendor ?? null,
        model: parsed.device.model ?? null,
        type: parsed.device.type ?? null,
      },
      cpu: {
        architecture: parsed.cpu.architecture ?? null,
      },
    },
    null,
    2,
  );
}
