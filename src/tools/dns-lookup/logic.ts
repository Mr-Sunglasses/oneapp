export const DNS_RECORD_TYPES = ['A', 'AAAA', 'MX', 'TXT', 'NS', 'CNAME', 'SOA', 'CAA', 'SRV'] as const;
export type DnsRecordType = (typeof DNS_RECORD_TYPES)[number];

export const DEFAULT_DNS_TYPES: DnsRecordType[] = ['A', 'AAAA', 'MX', 'TXT', 'NS'];

export const DNS_TYPE_HELP: Record<DnsRecordType, string> = {
  A: 'IPv4 address',
  AAAA: 'IPv6 address',
  MX: 'Mail servers',
  TXT: 'Verification and SPF/DMARC text',
  NS: 'Name servers',
  CNAME: 'Canonical name alias',
  SOA: 'Start of authority',
  CAA: 'Certificate issuance rules',
  SRV: 'Service location',
};

export type DnsMxRecord = { exchange: string; priority: number };
export type DnsSoaRecord = {
  nsname: string;
  hostmaster: string;
  serial: number;
  refresh: number;
  retry: number;
  expire: number;
  minttl: number;
};
export type DnsCaaRecord = { critical: number; issue?: string; issuewild?: string; iodef?: string };
export type DnsSrvRecord = { name: string; port: number; priority: number; weight: number };

export type DnsResults = {
  A?: string[];
  AAAA?: string[];
  MX?: DnsMxRecord[];
  TXT?: string[][];
  NS?: string[];
  CNAME?: string[];
  SOA?: DnsSoaRecord;
  CAA?: DnsCaaRecord[];
  SRV?: DnsSrvRecord[];
};

export type DnsLookupResponse = {
  name: string;
  elapsedMs: number;
  results: DnsResults;
  errors: Partial<Record<DnsRecordType, string>>;
};

export type DomainResult = { ok: true; name: string } | { ok: false; error: string };

/**
 * Accept a hostname only (not a URL, IP address or email). Unicode names are
 * converted to punycode with the WHATWG URL parser before labels are checked.
 */
export function normalizeDomain(input: string): DomainResult {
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

export function sortRecordTypes(types: DnsRecordType[]): DnsRecordType[] {
  const set = new Set(types);
  return DNS_RECORD_TYPES.filter((type) => set.has(type));
}

export function formatDnsResponse(response: DnsLookupResponse): string {
  const lines: string[] = [`DNS lookup for ${response.name}`, ''];
  for (const type of sortRecordTypes(Object.keys(response.results) as DnsRecordType[])) {
    const value = response.results[type];
    if (value === undefined) continue;
    lines.push(`${type}:`);
    if (type === 'TXT') {
      for (const chunks of value as string[][]) lines.push(`  ${chunks.join('')}`);
    } else if (type === 'MX') {
      for (const record of value as DnsMxRecord[]) lines.push(`  ${record.priority} ${record.exchange}`);
    } else if (type === 'SOA') {
      const soa = value as DnsSoaRecord;
      lines.push(`  ${soa.nsname} ${soa.hostmaster} serial=${soa.serial} refresh=${soa.refresh} retry=${soa.retry} expire=${soa.expire} minttl=${soa.minttl}`);
    } else if (type === 'CAA') {
      for (const record of value as DnsCaaRecord[]) {
        const parts = [record.issue && `issue=${record.issue}`, record.issuewild && `issuewild=${record.issuewild}`, record.iodef && `iodef=${record.iodef}`].filter(Boolean);
        lines.push(`  ${record.critical} ${parts.join(' ')}`);
      }
    } else if (type === 'SRV') {
      for (const record of value as DnsSrvRecord[]) lines.push(`  ${record.priority} ${record.weight} ${record.port} ${record.name}`);
    } else {
      for (const record of value as string[]) lines.push(`  ${record}`);
    }
    lines.push('');
  }
  for (const type of sortRecordTypes(Object.keys(response.errors) as DnsRecordType[])) {
    lines.push(`${type}: ${response.errors[type]}`);
  }
  lines.push(`(${response.elapsedMs} ms)`);
  return lines.join('\n');
}

/** Turn raw resolver error codes into short, safe messages (no internal details). */
export function describeDnsError(code: string | undefined): string {
  switch (code) {
    case 'ENOTFOUND':
    case 'NXDOMAIN':
      return 'Domain not found (NXDOMAIN).';
    case 'ENODATA':
      return 'No records of this type.';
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
      return 'No records returned.';
  }
}
