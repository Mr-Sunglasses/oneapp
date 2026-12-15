import { describe, expect, it } from 'vitest';
import {
  buildWifiPayload,
  buildWifiQrSvg,
  escapeWifiValue,
  maskPassword,
  securityLabel,
  validateWifiConfig,
  WIFI_CARD_INSTRUCTION,
  wifiCardLabels,
  wifiOutputName,
  WIFI_SECURITY_OPTIONS,
  type WifiConfig,
} from './logic';

const base: WifiConfig = { ssid: 'Home WiFi', password: 'secret123', security: 'WPA', hidden: false };

describe('wifi-qr-card logic', () => {
  it('escapes reserved characters with backslashes', () => {
    expect(escapeWifiValue('Cafe;Guest')).toBe('Cafe\\;Guest');
    expect(escapeWifiValue('a,b:c"d\\e')).toBe('a\\,b\\:c\\"d\\\\e');
    expect(escapeWifiValue('plain')).toBe('plain');
  });

  it('builds the WIFI payload in the standard field order', () => {
    expect(buildWifiPayload(base)).toBe('WIFI:T:WPA;S:Home WiFi;P:secret123;');
    expect(buildWifiPayload({ ...base, hidden: true })).toBe('WIFI:T:WPA;S:Home WiFi;P:secret123;H:true;');
    expect(buildWifiPayload({ ...base, security: 'WEP' })).toBe('WIFI:T:WEP;S:Home WiFi;P:secret123;');
    expect(buildWifiPayload({ ...base, ssid: 'A;B', password: 'p:a,ss"x\\y' })).toBe(
      'WIFI:T:WPA;S:A\\;B;P:p\\:a\\,ss\\"x\\\\y;',
    );
  });

  it('omits empty passwords and handles open networks', () => {
    expect(buildWifiPayload({ ...base, password: '' })).toBe('WIFI:T:WPA;S:Home WiFi;');
    expect(buildWifiPayload({ ...base, security: 'nopass', password: 'ignored' })).toBe(
      'WIFI:T:nopass;S:Home WiFi;',
    );
    expect(buildWifiPayload({ ...base, security: 'nopass', password: '', hidden: true })).toBe(
      'WIFI:T:nopass;S:Home WiFi;H:true;',
    );
  });

  it('maps security options to payload tokens and labels', () => {
    expect(WIFI_SECURITY_OPTIONS.map((option) => option.value)).toEqual(['WPA', 'WEP', 'nopass']);
    expect(securityLabel('WPA')).toBe('WPA / WPA2 / WPA3');
    expect(securityLabel('WEP')).toBe('WEP');
    expect(securityLabel('nopass')).toBe('Open');
  });

  it('rejects an empty SSID and warns about missing or questionable passwords', () => {
    expect(validateWifiConfig({ ...base, ssid: '' })).toMatchObject({ ok: false });
    expect(validateWifiConfig({ ...base, ssid: '   ' }).ok).toBe(false);
    expect(validateWifiConfig({ ...base, ssid: 'x'.repeat(33) }).ok).toBe(false);

    const open = validateWifiConfig({ ...base, security: 'nopass', password: '' });
    expect(open.ok).toBe(true);
    if (open.ok) {
      expect(open.warnings).toEqual([]);
      expect(open.payload).toBe('WIFI:T:nopass;S:Home WiFi;');
    }

    const openWithPassword = validateWifiConfig({ ...base, security: 'nopass', password: 'unused' });
    expect(openWithPassword.ok).toBe(true);
    if (openWithPassword.ok) {
      expect(openWithPassword.warnings.join(' ')).toContain('left out');
      expect(openWithPassword.payload).not.toContain('P:');
    }

    const noPassword = validateWifiConfig({ ...base, password: '' });
    expect(noPassword.ok).toBe(true);
    if (noPassword.ok) expect(noPassword.warnings.join(' ')).toContain('No password');

    const shortWpa = validateWifiConfig({ ...base, password: 'abc' });
    expect(shortWpa.ok).toBe(true);
    if (shortWpa.ok) expect(shortWpa.warnings.join(' ')).toContain('8 characters');

    const oddWep = validateWifiConfig({ ...base, security: 'WEP', password: 'abc' });
    expect(oddWep.ok).toBe(true);
    if (oddWep.ok) expect(oddWep.warnings.join(' ')).toContain('WEP keys');

    const goodWep = validateWifiConfig({ ...base, security: 'WEP', password: 'abcde' });
    expect(goodWep.ok).toBe(true);
    if (goodWep.ok) expect(goodWep.warnings).toEqual([]);
  });

  it('produces a crisp SVG for the payload', () => {
    const qr = buildWifiQrSvg({ ...base, ssid: 'Café;Guest' });
    expect(qr.ok).toBe(true);
    if (qr.ok) {
      expect(qr.svg).toContain('<svg');
      expect(qr.svg).toContain('shape-rendering="crispEdges"');
      expect(qr.svg).not.toContain('Café;Guest');
    }
    expect(buildWifiQrSvg({ ...base, ssid: '' }).ok).toBe(false);
  });

  it('masks the password on the card unless revealed', () => {
    const hidden = wifiCardLabels(base, false);
    expect(hidden.password).toBe(maskPassword('secret123'));
    expect(hidden.password).not.toContain('secret123');
    expect(hidden.security).toBe('WPA / WPA2 / WPA3');
    expect(hidden.instruction).toBe(WIFI_CARD_INSTRUCTION);
    expect(hidden.securityLabel).toBe('Security');
    expect(hidden.passwordLabel).toBe('Password');
    expect(hidden.networkLabel).toBe('Network');

    const revealed = wifiCardLabels({ ...base, hidden: true }, true);
    expect(revealed.password).toBe('secret123');
    expect(revealed.hidden).toBe(true);
    expect(revealed.hiddenLabel).toBe('Hidden network');

    expect(wifiCardLabels({ ...base, security: 'nopass', password: 'x' }, true).password).toBe('No password');
    expect(wifiCardLabels({ ...base, password: '' }, true).password).toBe('No password');
  });

  it('creates safe filenames from the SSID', () => {
    expect(wifiOutputName('Home WiFi', 'png')).toBe('wifi-home-wifi.png');
    expect(wifiOutputName('Café Guest / 5G', 'svg')).toBe('wifi-cafe-guest-5g.svg');
    expect(wifiOutputName('   ', 'png')).toBe('wifi-network.png');
    expect(wifiOutputName('../etc/passwd', 'svg')).toBe('wifi-etc-passwd.svg');
  });
});
