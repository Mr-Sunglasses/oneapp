import { buildQrSvg, type QrResult } from '../qr-code-generator/logic';

export type WifiSecurity = 'WPA' | 'WEP' | 'nopass';

export type WifiSecurityOption = {
  value: WifiSecurity;
  label: string;
  hint: string;
};

export const WIFI_SECURITY_OPTIONS: WifiSecurityOption[] = [
  { value: 'WPA', label: 'WPA / WPA2 / WPA3', hint: 'Most home and office routers.' },
  { value: 'WEP', label: 'WEP (legacy)', hint: 'Older routers only — WEP is insecure.' },
  { value: 'nopass', label: 'None (open network)', hint: 'No password is needed to join.' },
];

export function securityLabel(security: WifiSecurity): string {
  if (security === 'WEP') return 'WEP';
  if (security === 'nopass') return 'Open';
  return 'WPA / WPA2 / WPA3';
}

export type WifiConfig = {
  ssid: string;
  password: string;
  security: WifiSecurity;
  hidden: boolean;
};

/** Escape the characters reserved by the WIFI: QR payload format. */
export function escapeWifiValue(value: string): string {
  return value.replace(/([\\;,:"])/g, '\\$1');
}

/**
 * Build the standard Wi-Fi QR payload:
 * `WIFI:T:<WPA|WEP|nopass>;S:<ssid>;P:<password>;H:true;;`
 * Empty password and hidden-network fields are omitted.
 */
export function buildWifiPayload(config: WifiConfig): string {
  const parts: string[] = [`T:${config.security};`];
  if (config.ssid.length > 0) parts.push(`S:${escapeWifiValue(config.ssid)};`);
  if (config.security !== 'nopass' && config.password.length > 0) {
    parts.push(`P:${escapeWifiValue(config.password)};`);
  }
  if (config.hidden) parts.push('H:true;');
  return `WIFI:${parts.join('')}`;
}

export type WifiValidation =
  | { ok: true; payload: string; warnings: string[] }
  | { ok: false; error: string; warnings: string[] };

export function validateWifiConfig(config: WifiConfig): WifiValidation {
  const warnings: string[] = [];
  if (config.ssid.trim().length === 0) {
    return { ok: false, error: 'Enter the network name (SSID).', warnings };
  }
  if (new TextEncoder().encode(config.ssid).length > 32) {
    return { ok: false, error: 'Wi-Fi network names can be at most 32 bytes long.', warnings };
  }

  const password = config.security === 'nopass' ? '' : config.password;
  if (config.security === 'nopass') {
    if (config.password.length > 0) {
      warnings.push('Open networks do not use a password, so it is left out of the QR code.');
    }
  } else if (password.length === 0) {
    warnings.push('No password entered — most protected networks need one to connect.');
  } else if (config.security === 'WPA' && password.length < 8) {
    warnings.push('WPA passwords are usually at least 8 characters long.');
  } else if (config.security === 'WEP') {
    const validLength =
      password.length === 5 ||
      password.length === 13 ||
      password.length === 10 ||
      password.length === 26;
    if (!validLength) {
      warnings.push('WEP keys are usually 5 or 13 characters, or 10 or 26 hex digits.');
    }
  }

  return {
    ok: true,
    payload: buildWifiPayload({ ...config, password }),
    warnings,
  };
}

export function buildWifiQrSvg(config: WifiConfig, border = 2): QrResult {
  const check = validateWifiConfig(config);
  if (!check.ok) return { ok: false, error: check.error };
  return buildQrSvg(check.payload, { ecc: 'medium', border });
}

export function maskPassword(password: string): string {
  if (!password) return 'No password';
  return '••••••••';
}

export const WIFI_CARD_NETWORK_LABEL = 'Network';
export const WIFI_CARD_SECURITY_LABEL = 'Security';
export const WIFI_CARD_PASSWORD_LABEL = 'Password';
export const WIFI_CARD_HIDDEN_LABEL = 'Hidden network';
export const WIFI_CARD_INSTRUCTION = 'Scan with camera to connect';

export type WifiCardLabels = {
  networkLabel: string;
  securityLabel: string;
  passwordLabel: string;
  hiddenLabel: string;
  instruction: string;
  ssid: string;
  security: string;
  password: string;
  hidden: boolean;
  payload: string;
};

/** Everything the printable card displays, with the password masked unless revealed. */
export function wifiCardLabels(config: WifiConfig, revealPassword: boolean): WifiCardLabels {
  const payload = buildWifiPayload({
    ...config,
    password: config.security === 'nopass' ? '' : config.password,
  });
  const showPassword = config.security !== 'nopass' && config.password.length > 0;
  return {
    networkLabel: WIFI_CARD_NETWORK_LABEL,
    securityLabel: WIFI_CARD_SECURITY_LABEL,
    passwordLabel: WIFI_CARD_PASSWORD_LABEL,
    hiddenLabel: WIFI_CARD_HIDDEN_LABEL,
    instruction: WIFI_CARD_INSTRUCTION,
    ssid: config.ssid,
    security: securityLabel(config.security),
    password: showPassword ? (revealPassword ? config.password : maskPassword(config.password)) : 'No password',
    hidden: config.hidden,
    payload,
  };
}

export function wifiOutputName(ssid: string, extension: 'svg' | 'png'): string {
  const slug = ssid
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 40);
  return `wifi-${slug || 'network'}.${extension}`;
}
