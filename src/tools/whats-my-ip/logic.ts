export type IpFamily = 'ipv4' | 'ipv6' | 'unknown';

export const IP_FAMILY_LABELS: Record<IpFamily, string> = {
  ipv4: 'IPv4',
  ipv6: 'IPv6',
  unknown: 'Unknown',
};

export type WhatsMyIpResponse = {
  /** False when the server could not see a client address (no trusted proxy header). */
  known: boolean;
  ip: string;
  family: IpFamily;
  /** Whether this instance is configured to trust at least one proxy hop. */
  trustProxy: boolean;
  checkedAt: string;
  message?: string;
};

// No node:net here: this module is imported by the browser bundle too.
export function isIpv4(value: string): boolean {
  const parts = value.split('.');
  if (parts.length !== 4) return false;
  return parts.every((part) => /^(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/.test(part));
}

export function isIpv6(value: string): boolean {
  if (!value.includes(':') || !/^[0-9a-fA-F:.]+$/.test(value)) return false;
  const doubleIndex = value.indexOf('::');
  if (doubleIndex !== -1 && value.indexOf('::', doubleIndex + 1) !== -1) return false;
  const groups = value.split(':');
  const last = groups[groups.length - 1] ?? '';
  if (last.includes('.')) {
    if (!isIpv4(last)) return false;
    groups.pop();
  }
  if (doubleIndex !== -1) {
    return groups.filter((group) => group !== '').length <= 7;
  }
  return groups.length === 8 && groups.every((group) => /^[0-9a-fA-F]{1,4}$/.test(group));
}

export function classifyIp(value: string): IpFamily {
  const cleaned = value.trim().replace(/^\[|\]$/g, '');
  if (isIpv4(cleaned)) return 'ipv4';
  if (isIpv6(cleaned)) return 'ipv6';
  return 'unknown';
}

export function buildIpResponse(ip: string, trustProxy: boolean, now: number = Date.now()): WhatsMyIpResponse {
  const value = ip.trim();
  const known = value.length > 0 && value.toLowerCase() !== 'unknown' && classifyIp(value) !== 'unknown';
  return {
    known,
    ip: known ? value : '',
    family: known ? classifyIp(value) : 'unknown',
    trustProxy,
    checkedAt: new Date(now).toISOString(),
    ...(known
      ? {}
      : {
          message:
            'This server could not determine your IP address. It may be receiving requests directly, or no trusted proxy is configured to pass the client address.',
        }),
  };
}

export function formatIpResponse(response: WhatsMyIpResponse): string {
  if (!response.known) return `What's my IP\n${response.message ?? 'The server could not determine your IP address.'}`;
  return [
    `Your IP address: ${response.ip}`,
    `Family: ${IP_FAMILY_LABELS[response.family]}`,
    `Trusted proxy configured: ${response.trustProxy ? 'yes' : 'no'}`,
  ].join('\n');
}
