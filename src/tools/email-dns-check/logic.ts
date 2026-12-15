export type DomainValidation = { ok: true; name: string } | { ok: false; error: string };

/**
 * Strict hostname normalisation shared by the server and the UI: no scheme,
 * path, port, email or IP address. Unicode names become punycode.
 */
export function normalizeDomain(input: string): DomainValidation {
  const raw = input.trim().toLowerCase();
  if (!raw) return { ok: false, error: 'Enter a domain name, for example example.com.' };
  if (/[\s/:@?#\\]/.test(raw)) {
    return { ok: false, error: 'Enter a domain name only, without https://, paths, ports or an @ sign.' };
  }
  let name = raw.replace(/\.+$/, '');
  try {
    name = new URL(`http://${name}`).hostname.replace(/\.+$/, '');
  } catch {
    return { ok: false, error: 'That does not look like a valid domain name.' };
  }
  if (name.length === 0 || name.length > 253) {
    return { ok: false, error: 'Domain names must be between 1 and 253 characters.' };
  }
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(name) || name.includes(':')) {
    return { ok: false, error: 'Enter a domain name, not an IP address.' };
  }
  const labels = name.split('.');
  if (labels.length < 2) return { ok: false, error: 'Enter a full domain name with a dot, for example example.com.' };
  for (const label of labels) {
    if (label.length === 0 || label.length > 63) {
      return { ok: false, error: 'Each part of a domain name must be 1 to 63 characters long.' };
    }
    if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)) {
      return { ok: false, error: 'Domain parts may contain letters, digits and hyphens, and cannot start or end with a hyphen.' };
    }
  }
  return { ok: true, name };
}

export type CheckStatus = 'pass' | 'issue' | 'missing' | 'error' | 'skipped';

export const CHECK_STATUS_LABELS: Record<CheckStatus, string> = {
  pass: 'Pass',
  issue: 'Issue',
  missing: 'Missing',
  error: 'Error',
  skipped: 'Skipped',
};

export type MxRecord = { exchange: string; priority: number };
export type MxCheck = { status: CheckStatus; records: MxRecord[]; message?: string };

export type SpfCheck = {
  status: CheckStatus;
  records: string[];
  all?: string;
  issues: string[];
  message?: string;
};

export type DmarcPolicy = 'none' | 'quarantine' | 'reject';

export type DmarcCheck = {
  status: CheckStatus;
  record?: string;
  policy?: DmarcPolicy;
  subdomainPolicy?: DmarcPolicy;
  rua: string[];
  pct?: number;
  issues: string[];
  message?: string;
};

export type DkimCheck = {
  status: CheckStatus;
  selector: string | null;
  record?: string;
  keyType?: string;
  keyBytes?: number;
  issues: string[];
  message?: string;
};

export type EmailDnsResponse = {
  domain: string;
  selector: string | null;
  elapsedMs: number;
  mx: MxCheck;
  spf: SpfCheck;
  dmarc: DmarcCheck;
  dkim: DkimCheck;
  summary: Record<CheckStatus, number>;
};

/** DNS resolves TXT records as chunks; a record is the concatenation of its chunks. */
export function joinTxtChunks(records: string[][]): string[] {
  return records.map((chunks) => (Array.isArray(chunks) ? chunks.join('') : ''));
}

export type SpfParse = { valid: boolean; all?: string; mechanisms: string[]; issues: string[] };

export function parseSpf(record: string): SpfParse {
  const tokens = record.trim().split(/\s+/).filter(Boolean);
  const issues: string[] = [];
  const valid = tokens[0]?.toLowerCase() === 'v=spf1';
  if (!valid) issues.push('The record must start with v=spf1.');
  const mechanisms = tokens.slice(1);
  if (mechanisms.length === 0) issues.push('The record lists no mechanisms.');
  const allTokens = mechanisms.filter((token) => /^[+\-~?]?all$/i.test(token));
  if (allTokens.length === 0) issues.push('There is no all mechanism, so the default result is neutral.');
  if (allTokens.length > 1) issues.push('There is more than one all mechanism.');
  return { valid, ...(allTokens[0] ? { all: allTokens[0].toLowerCase() } : {}), mechanisms, issues };
}

export type DmarcParse = {
  valid: boolean;
  policy?: DmarcPolicy;
  subdomainPolicy?: DmarcPolicy;
  rua: string[];
  pct?: number;
  issues: string[];
};

const DMARC_POLICIES = new Set<DmarcPolicy>(['none', 'quarantine', 'reject']);

function parseTags(record: string): Map<string, string> {
  const tags = new Map<string, string>();
  for (const part of record.split(';')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const index = trimmed.indexOf('=');
    if (index <= 0) continue;
    const key = trimmed.slice(0, index).trim().toLowerCase();
    const value = trimmed.slice(index + 1).trim();
    if (key && !tags.has(key)) tags.set(key, value);
  }
  return tags;
}

export function parseDmarc(record: string): DmarcParse {
  const tags = parseTags(record);
  const issues: string[] = [];
  const version = tags.get('v')?.toUpperCase();
  const valid = version === 'DMARC1';
  if (!valid) issues.push('The record must start with v=DMARC1.');

  const policyValue = tags.get('p')?.toLowerCase();
  const policy = policyValue && DMARC_POLICIES.has(policyValue as DmarcPolicy) ? (policyValue as DmarcPolicy) : undefined;
  if (!policy) issues.push('The p= policy must be none, quarantine or reject.');

  const subdomainValue = tags.get('sp')?.toLowerCase();
  const subdomainPolicy =
    subdomainValue && DMARC_POLICIES.has(subdomainValue as DmarcPolicy) ? (subdomainValue as DmarcPolicy) : undefined;
  if (subdomainValue && !subdomainPolicy) issues.push('The sp= policy must be none, quarantine or reject.');

  const rua = (tags.get('rua') ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);

  let pct: number | undefined;
  const pctValue = tags.get('pct');
  if (pctValue !== undefined) {
    const parsed = Number.parseInt(pctValue, 10);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 100) issues.push('The pct= value must be a number from 0 to 100.');
    else pct = parsed;
  }

  return {
    valid,
    ...(policy ? { policy } : {}),
    ...(subdomainPolicy ? { subdomainPolicy } : {}),
    rua,
    ...(pct !== undefined ? { pct } : {}),
    issues,
  };
}

export type DkimParse = { valid: boolean; keyType?: string; keyBytes?: number; issues: string[] };

/**
 * Rough size of the decoded public key block in bytes. The value includes the
 * DER encoding overhead, so the UI presents it as an estimate, not a key size.
 */
function isBase64Block(value: string): boolean {
  let padding = 0;
  let hasData = false;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (
      (code >= 48 && code <= 57) ||
      (code >= 65 && code <= 90) ||
      (code >= 97 && code <= 122) ||
      code === 43 ||
      code === 47
    ) {
      if (padding > 0) return false;
      hasData = true;
      continue;
    }
    if (code === 61) {
      padding += 1;
      if (padding > 2) return false;
      continue;
    }
    return false;
  }
  return hasData;
}

export function estimateKeyBytes(base64: string): number | undefined {
  const cleaned = base64.replace(/\s+/g, '');
  if (!cleaned || !isBase64Block(cleaned)) return undefined;
  const padding = cleaned.endsWith('==') ? 2 : cleaned.endsWith('=') ? 1 : 0;
  const bytes = Math.floor((cleaned.length * 3) / 4) - padding;
  return bytes > 0 ? bytes : undefined;
}

export function parseDkim(record: string): DkimParse {
  const tags = parseTags(record);
  const issues: string[] = [];
  const version = tags.get('v');
  if (version !== undefined && version.toUpperCase() !== 'DKIM1') {
    issues.push('The v= tag must be DKIM1 when present.');
  }
  const publicKey = tags.get('p');
  if (!publicKey) issues.push('The record has no p= public key.');
  const keyType = tags.get('k')?.toLowerCase();
  const keyBytes = publicKey ? estimateKeyBytes(publicKey) : undefined;
  return {
    valid: Boolean(publicKey) && (version === undefined || version.toUpperCase() === 'DKIM1'),
    ...(keyType ? { keyType } : {}),
    ...(keyBytes !== undefined ? { keyBytes } : {}),
    issues,
  };
}

/** True for resolver codes that mean "this name or record type has no data". */
export function isMissingDnsError(code: string | undefined): boolean {
  return code === 'ENOTFOUND' || code === 'NXDOMAIN' || code === 'ENODATA';
}

/** Short, safe messages for resolver failures. */
export function describeEmailDnsError(code: string | undefined): string {
  if (isMissingDnsError(code)) return 'No DNS records were found for this name.';
  switch (code) {
    case 'ETIMEOUT':
    case 'ETIMEDOUT':
      return 'The DNS server did not answer in time.';
    case 'ESERVFAIL':
    case 'SERVFAIL':
      return 'The DNS server failed to answer (SERVFAIL).';
    case 'EREFUSED':
    case 'REFUSED':
      return 'The DNS server refused the query.';
    default:
      return 'The DNS query failed.';
  }
}

export function summarizeChecks(checks: Array<{ status: CheckStatus }>): Record<CheckStatus, number> {
  const summary: Record<CheckStatus, number> = { pass: 0, issue: 0, missing: 0, error: 0, skipped: 0 };
  for (const check of checks) summary[check.status] += 1;
  return summary;
}

function formatIssues(issues: string[]): string[] {
  return issues.map((issue) => `  - ${issue}`);
}

export function formatEmailDnsResponse(response: EmailDnsResponse): string {
  const lines: string[] = [`Email DNS check for ${response.domain}`];
  lines.push(`DKIM selector: ${response.selector ?? 'not checked'}`);
  lines.push('');
  lines.push(`MX: ${CHECK_STATUS_LABELS[response.mx.status]}`);
  for (const record of response.mx.records) lines.push(`  ${record.priority} ${record.exchange}`);
  if (response.mx.message) lines.push(`  ${response.mx.message}`);
  lines.push(`SPF: ${CHECK_STATUS_LABELS[response.spf.status]}`);
  for (const record of response.spf.records) lines.push(`  ${record}`);
  lines.push(...formatIssues(response.spf.issues));
  if (response.spf.message) lines.push(`  ${response.spf.message}`);
  lines.push(`DMARC: ${CHECK_STATUS_LABELS[response.dmarc.status]}`);
  if (response.dmarc.record) lines.push(`  ${response.dmarc.record}`);
  lines.push(...formatIssues(response.dmarc.issues));
  if (response.dmarc.message) lines.push(`  ${response.dmarc.message}`);
  lines.push(`DKIM: ${CHECK_STATUS_LABELS[response.dkim.status]}`);
  if (response.dkim.record) lines.push(`  ${response.dkim.record}`);
  if (response.dkim.keyBytes !== undefined) lines.push(`  Key block: ~${response.dkim.keyBytes} bytes (including encoding overhead)`);
  lines.push(...formatIssues(response.dkim.issues));
  if (response.dkim.message) lines.push(`  ${response.dkim.message}`);
  lines.push('');
  const parts = (Object.keys(response.summary) as CheckStatus[])
    .filter((status) => response.summary[status] > 0)
    .map((status) => `${response.summary[status]} ${CHECK_STATUS_LABELS[status].toLowerCase()}`);
  lines.push(`Summary: ${parts.join(', ')}`);
  lines.push(`(${response.elapsedMs} ms)`);
  return lines.join('\n');
}
