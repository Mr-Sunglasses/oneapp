export type DomainValidation = { ok: true; name: string } | { ok: false; error: string };

/**
 * Strict hostname validation for TLS checks: no scheme, path, query, port or
 * IP address. Unicode names become punycode before labels are checked.
 */
export function normalizeDomain(input: string): DomainValidation {
  const raw = input.trim().toLowerCase();
  if (!raw) return { ok: false, error: 'Enter a hostname, for example example.com.' };
  if (/[\s/:@?#\\]/.test(raw)) {
    return { ok: false, error: 'Enter a hostname only, without https://, paths, ports or an @ sign.' };
  }
  let name = raw.replace(/\.+$/, '');
  try {
    name = new URL(`http://${name}`).hostname.replace(/\.+$/, '');
  } catch {
    return { ok: false, error: 'That does not look like a valid hostname.' };
  }
  if (name.length === 0 || name.length > 253) {
    return { ok: false, error: 'Hostnames must be between 1 and 253 characters.' };
  }
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(name) || name.includes(':')) {
    return { ok: false, error: 'Enter a hostname, not an IP address.' };
  }
  const labels = name.split('.');
  if (labels.length < 2) return { ok: false, error: 'Enter a full hostname with a dot, for example example.com.' };
  for (const label of labels) {
    if (label.length === 0 || label.length > 63) {
      return { ok: false, error: 'Each part of a hostname must be 1 to 63 characters long.' };
    }
    if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)) {
      return { ok: false, error: 'Hostname parts may contain letters, digits and hyphens, and cannot start or end with a hyphen.' };
    }
  }
  return { ok: true, name };
}

export const EXPIRING_SOON_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export type CertificateStatus = 'valid' | 'expiring' | 'expired' | 'invalid';

export const CERTIFICATE_STATUS_LABELS: Record<CertificateStatus, string> = {
  valid: 'Valid',
  expiring: 'Expiring soon',
  expired: 'Expired',
  invalid: 'Invalid',
};

/** What the TLS connector tells us about the peer; no Node types so the UI can use it. */
export type CertificatePeerInput = {
  authorized: boolean;
  authorizationError?: string;
  subjectCommonName?: string;
  subjectOrganization?: string;
  issuerCommonName?: string;
  issuerOrganization?: string;
  validFrom?: string;
  validTo?: string;
  serialNumber?: string;
  fingerprint256?: string;
  subjectAltNames?: string[];
  protocol?: string;
  cipher?: string;
  chainLength?: number;
};

export type CertificateDetails = {
  subjectCommonName: string;
  subjectOrganization: string;
  issuerCommonName: string;
  issuerOrganization: string;
  validFrom: string;
  validTo: string;
  daysRemaining: number | null;
  serialNumber: string;
  fingerprint256: string;
  subjectAltNames: string[];
  protocol: string;
  cipher: string;
  chainLength: number;
  authorized: boolean;
  authorizationError?: string;
};

export type CertificateReport = {
  ok: true;
  host: string;
  checkedAt: string;
  elapsedMs: number;
  status: CertificateStatus;
  certificate: CertificateDetails;
};

export type CertificateCheckFailure = { ok: false; host: string; elapsedMs: number; message: string };

export type CertificateCheckResponse = CertificateReport | CertificateCheckFailure;

/** Parse an ISO date and return whole days from now; null when the date is unusable. */
export function daysUntil(isoDate: string | undefined, now: number = Date.now()): number | null {
  if (!isoDate) return null;
  const time = Date.parse(isoDate);
  if (!Number.isFinite(time)) return null;
  return Math.floor((time - now) / DAY_MS);
}

export function classifyCertificate(daysRemaining: number | null, authorized: boolean): CertificateStatus {
  if (daysRemaining === null) return 'invalid';
  if (daysRemaining < 0) return 'expired';
  if (!authorized) return 'invalid';
  if (daysRemaining <= EXPIRING_SOON_DAYS) return 'expiring';
  return 'valid';
}

/** Map OpenSSL/TLS verification codes to short user-facing text. */
export function describeAuthorizationError(code: string | undefined): string | undefined {
  if (!code) return undefined;
  const value = code.toUpperCase();
  if (value.includes('CERT_HAS_EXPIRED')) return 'The certificate has expired.';
  if (value.includes('NOT_YET_VALID')) return 'The certificate is not valid yet.';
  if (value.includes('SELF_SIGNED')) return 'The certificate is self-signed and not trusted.';
  if (value.includes('UNABLE_TO_VERIFY') || value.includes('UNABLE_TO_GET_ISSUER')) {
    return 'The certificate chain could not be verified.';
  }
  if (value.includes('ALTNAME') || value.includes('HOSTNAME_MISMATCH')) {
    return 'The certificate does not match this hostname.';
  }
  if (value.includes('CERT_REVOKED')) return 'The certificate has been revoked.';
  return 'The certificate is not trusted by this server.';
}

/** Map socket error codes to short user-facing text; never returns internals. */
export function describeTlsError(code: string | undefined): string {
  switch (code) {
    case 'ETIMEDOUT':
    case 'TLS_TIMEOUT':
      return 'The server did not complete the TLS handshake in time.';
    case 'ECONNREFUSED':
      return 'The server refused the connection on port 443.';
    case 'ECONNRESET':
      return 'The server closed the connection before sending a certificate.';
    case 'ENOTFOUND':
    case 'EAI_AGAIN':
      return 'The hostname could not be resolved.';
    case 'EHOSTUNREACH':
    case 'ENETUNREACH':
      return 'The server could not be reached.';
    case 'ABORT_ERR':
      return 'The check was cancelled.';
    default:
      return 'Could not read a certificate from port 443.';
  }
}

/** Node reports SANs as `DNS:example.com, IP Address:1.2.3.4`; flatten them. */
export function parseSubjectAltNames(value: string | string[] | undefined): string[] {
  if (!value) return [];
  const entries = Array.isArray(value) ? value : value.split(',');
  const names: string[] = [];
  for (const entry of entries) {
    if (typeof entry !== 'string') continue;
    const cleaned = entry
      .trim()
      .replace(/^DNS:/i, '')
      .replace(/^IP Address:/i, '')
      .replace(/^email:/i, '')
      .trim();
    if (cleaned && !names.includes(cleaned)) names.push(cleaned);
  }
  return names;
}

export function evaluateCertificate(input: {
  peer: CertificatePeerInput;
  now?: number;
}): { checkedAt: string; status: CertificateStatus; certificate: CertificateDetails } {
  const now = input.now ?? Date.now();
  const peer = input.peer;
  const validFrom = toIso(peer.validFrom);
  const validTo = toIso(peer.validTo);
  const daysRemaining = daysUntil(validTo, now);
  const certificate: CertificateDetails = {
    subjectCommonName: peer.subjectCommonName ?? '',
    subjectOrganization: peer.subjectOrganization ?? '',
    issuerCommonName: peer.issuerCommonName ?? '',
    issuerOrganization: peer.issuerOrganization ?? '',
    validFrom,
    validTo,
    daysRemaining,
    serialNumber: peer.serialNumber ?? '',
    fingerprint256: peer.fingerprint256 ?? '',
    subjectAltNames: peer.subjectAltNames ?? [],
    protocol: peer.protocol ?? '',
    cipher: peer.cipher ?? '',
    chainLength: peer.chainLength ?? 1,
    authorized: peer.authorized,
    ...(peer.authorized ? {} : { authorizationError: describeAuthorizationError(peer.authorizationError) ?? 'The certificate is not trusted by this server.' }),
  };
  return {
    checkedAt: new Date(now).toISOString(),
    status: classifyCertificate(daysRemaining, peer.authorized),
    certificate,
  };
}

function toIso(value: string | undefined): string {
  if (!value) return '';
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : '';
}

export function formatCertificateSummary(response: CertificateCheckResponse): string {
  if (!response.ok) return `SSL certificate check for ${response.host}\n${response.message}`;
  const cert = response.certificate;
  const lines = [
    `SSL certificate check for ${response.host}`,
    `Status: ${CERTIFICATE_STATUS_LABELS[response.status]}`,
    `Trusted: ${cert.authorized ? 'Yes' : `No${cert.authorizationError ? ` — ${cert.authorizationError}` : ''}`}`,
  ];
  if (cert.subjectCommonName) lines.push(`Subject: ${cert.subjectCommonName}`);
  if (cert.subjectOrganization) lines.push(`Organization: ${cert.subjectOrganization}`);
  if (cert.issuerCommonName || cert.issuerOrganization) {
    lines.push(`Issuer: ${[cert.issuerOrganization, cert.issuerCommonName].filter(Boolean).join(' — ')}`);
  }
  if (cert.validFrom) lines.push(`Valid from: ${cert.validFrom.slice(0, 10)}`);
  if (cert.validTo) {
    const days = cert.daysRemaining;
    lines.push(`Valid to: ${cert.validTo.slice(0, 10)}${days === null ? '' : days < 0 ? ' (expired)' : ` (${days} days left)`}`);
  }
  if (cert.subjectAltNames.length > 0) lines.push(`Names: ${cert.subjectAltNames.join(', ')}`);
  if (cert.serialNumber) lines.push(`Serial: ${cert.serialNumber}`);
  if (cert.fingerprint256) lines.push(`SHA-256: ${cert.fingerprint256}`);
  if (cert.protocol || cert.cipher) lines.push(`TLS: ${[cert.protocol, cert.cipher].filter(Boolean).join(' / ')}`);
  lines.push(`Chain length: ${cert.chainLength}`);
  return lines.join('\n');
}
