import { describe, expect, it } from 'vitest';
import {
  deviceTypeLabel,
  formatDevice,
  formatNameVersion,
  formatSummary,
  hasDetectedData,
  MAX_USER_AGENT_LENGTH,
  parseUserAgent,
  SAMPLE_USER_AGENTS,
  toJson,
  type ParsedUserAgent,
} from './logic';

const CHROME_WINDOWS =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Mobile/15E148 Safari/604.1';
const ANDROID_CHROME =
  'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Mobile Safari/537.36';
const IPAD_SAFARI =
  'Mozilla/5.0 (iPad; CPU OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1';
const GOOGLEBOT = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';

function parse(input: string): ParsedUserAgent {
  const result = parseUserAgent(input);
  if (!result.ok) throw new Error(result.error);
  return result.parsed;
}

describe('user-agent parser logic', () => {
  it('parses desktop Chrome on Windows', () => {
    const parsed = parse(CHROME_WINDOWS);
    expect(parsed.ua).toBe(CHROME_WINDOWS);
    expect(parsed.browser.name).toBe('Chrome');
    expect(parsed.browser.version).toBe('120.0.0.0');
    expect(parsed.browser.major).toBe('120');
    expect(parsed.engine.name).toBe('Blink');
    expect(parsed.engine.version).toBe('120.0.0.0');
    expect(parsed.os.name).toBe('Windows');
    expect(parsed.os.version).toBe('10');
    expect(parsed.cpu.architecture).toBe('amd64');
    expect(parsed.device.model).toBeUndefined();
    expect(hasDetectedData(parsed)).toBe(true);
  });

  it('parses iPhone Safari and reports device metadata', () => {
    const parsed = parse(IPHONE_SAFARI);
    expect(parsed.browser.name).toBe('Mobile Safari');
    expect(parsed.browser.version).toBe('17.1');
    expect(parsed.browser.major).toBe('17');
    expect(parsed.engine.name).toBe('WebKit');
    expect(parsed.os.name).toBe('iOS');
    expect(parsed.os.version).toBe('17.1');
    expect(parsed.device).toMatchObject({ vendor: 'Apple', model: 'iPhone', type: 'mobile' });
    expect(formatDevice(parsed.device)).toBe('Apple iPhone · Mobile');
  });

  it('parses Android Chrome with a device model', () => {
    const parsed = parse(ANDROID_CHROME);
    expect(parsed.browser.name).toBe('Mobile Chrome');
    expect(parsed.browser.version).toBe('119.0.0.0');
    expect(parsed.os.name).toBe('Android');
    expect(parsed.os.version).toBe('13');
    expect(parsed.device).toMatchObject({ vendor: 'Google', model: 'Pixel 7', type: 'mobile' });
    expect(formatDevice(parsed.device)).toBe('Google Pixel 7 · Mobile');
  });

  it('parses an iPad as a tablet', () => {
    const parsed = parse(IPAD_SAFARI);
    expect(parsed.os.name).toBe('iOS');
    expect(parsed.os.version).toBe('16.6');
    expect(parsed.device.type).toBe('tablet');
    expect(formatDevice(parsed.device)).toBe('Apple iPad · Tablet');
  });

  it('handles bots and unknown strings without pretending to know', () => {
    const bot = parse(GOOGLEBOT);
    expect(hasDetectedData(bot)).toBe(false);
    expect(formatNameVersion(bot.browser)).toBe('');
    expect(formatDevice(bot.device)).toBe('');
    expect(formatSummary(bot)).toContain('Browser: Not detected');
    expect(formatSummary(bot)).toContain(`User agent: ${GOOGLEBOT}`);

    const unknown = parse('curl/8.4.0');
    expect(hasDetectedData(unknown)).toBe(false);
    const json = JSON.parse(toJson(unknown)) as { browser: { name: string | null }; userAgent: string };
    expect(json.userAgent).toBe('curl/8.4.0');
    expect(json.browser.name).toBeNull();
  });

  it('trims input, rejects empty input and caps length', () => {
    const trimmed = parse(`  ${CHROME_WINDOWS}  `);
    expect(trimmed.ua).toBe(CHROME_WINDOWS);
    expect(parseUserAgent('   ')).toEqual({ ok: false, error: 'Paste or type a user-agent string first.' });
    expect(parseUserAgent(`x${'a'.repeat(MAX_USER_AGENT_LENGTH)}`).ok).toBe(false);
  });

  it('formats a readable summary and structured JSON', () => {
    const parsed = parse(CHROME_WINDOWS);
    const summary = formatSummary(parsed);
    expect(summary).toBe(
      [
        'Browser: Chrome 120.0.0.0',
        'Engine: Blink 120.0.0.0',
        'OS: Windows 10',
        'Device: Not detected',
        'CPU: amd64',
        `User agent: ${CHROME_WINDOWS}`,
      ].join('\n'),
    );

    const json = JSON.parse(toJson(parsed)) as {
      userAgent: string;
      browser: { name: string; version: string; major: string };
      engine: { name: string; version: string };
      os: { name: string; version: string };
      device: { vendor: string | null; model: string | null; type: string | null };
      cpu: { architecture: string };
    };
    expect(json.userAgent).toBe(CHROME_WINDOWS);
    expect(json.browser).toEqual({ name: 'Chrome', version: '120.0.0.0', major: '120' });
    expect(json.engine).toEqual({ name: 'Blink', version: '120.0.0.0' });
    expect(json.os).toEqual({ name: 'Windows', version: '10' });
    expect(json.device).toEqual({ vendor: null, model: null, type: null });
    expect(json.cpu).toEqual({ architecture: 'amd64' });
  });

  it('provides sample user agents that all parse', () => {
    expect(SAMPLE_USER_AGENTS.length).toBeGreaterThanOrEqual(4);
    for (const sample of SAMPLE_USER_AGENTS) {
      const result = parseUserAgent(sample.ua);
      expect(result.ok, sample.label).toBe(true);
    }
    const labels = SAMPLE_USER_AGENTS.map((sample) => sample.label);
    expect(labels).toContain('Safari on iPhone');
    expect(labels).toContain('Googlebot');
  });

  it('formats partial parts and device types gracefully', () => {
    expect(formatNameVersion({ name: 'Firefox' })).toBe('Firefox');
    expect(formatNameVersion({ version: '1.2' })).toBe('1.2');
    expect(formatNameVersion({})).toBe('');
    expect(formatDevice({ model: 'Pixel 7' })).toBe('Pixel 7');
    expect(formatDevice({ type: 'smarttv' })).toBe('Smart TV');
    expect(formatDevice({ vendor: 'Sony', type: 'console' })).toBe('Sony · Console');
    expect(formatDevice({})).toBe('');
    expect(deviceTypeLabel('mobile')).toBe('Mobile');
    expect(deviceTypeLabel('embedded')).toBe('Embedded');
    expect(deviceTypeLabel('headset')).toBe('Headset');
    expect(deviceTypeLabel(undefined)).toBe('');
  });
});
