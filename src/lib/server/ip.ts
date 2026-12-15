import { isIP } from 'node:net';

function parseIPv4(address: string): number[] | null {
  const parts = address.split('.');
  if (parts.length !== 4) return null;
  const bytes: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (n < 0 || n > 255) return null;
    bytes.push(n);
  }
  return bytes;
}

function parseIPv6(address: string): number[] | null {
  let input = address.toLowerCase();
  const zone = input.indexOf('%');
  if (zone !== -1) input = input.slice(0, zone);
  if (!input.includes(':')) return null;

  // Convert a trailing dotted IPv4 part (e.g. ::ffff:127.0.0.1) to two hextets.
  const lastColon = input.lastIndexOf(':');
  const tail = input.slice(lastColon + 1);
  if (tail.includes('.')) {
    const v4 = parseIPv4(tail);
    if (!v4) return null;
    const hi = ((v4[0]! << 8) | v4[1]!).toString(16);
    const lo = ((v4[2]! << 8) | v4[3]!).toString(16);
    input = `${input.slice(0, lastColon + 1)}${hi}:${lo}`;
  }

  const halves = input.split('::');
  if (halves.length > 2) return null;
  const parseSide = (side: string): number[] | null => {
    if (!side) return [];
    const groups = side.split(':');
    const out: number[] = [];
    for (const group of groups) {
      if (!/^[0-9a-f]{1,4}$/.test(group)) return null;
      out.push(Number.parseInt(group, 16));
    }
    return out;
  };

  if (halves.length === 1) {
    const groups = parseSide(halves[0]!);
    if (!groups || groups.length !== 8) return null;
    return groups.flatMap((group) => [group >> 8, group & 0xff]);
  }

  const left = parseSide(halves[0]!);
  const right = parseSide(halves[1]!);
  if (!left || !right) return null;
  const missing = 8 - left.length - right.length;
  if (missing < 1) return null;
  const groups = [...left, ...Array<number>(missing).fill(0), ...right];
  return groups.flatMap((group) => [group >> 8, group & 0xff]);
}

function inPrefix(bytes: number[], prefix: number[], bits: number): boolean {
  const fullBytes = Math.floor(bits / 8);
  for (let i = 0; i < fullBytes; i += 1) {
    if (bytes[i] !== prefix[i]) return false;
  }
  const remaining = bits % 8;
  if (remaining === 0) return true;
  const mask = (0xff << (8 - remaining)) & 0xff;
  return ((bytes[fullBytes] ?? 0) & mask) === ((prefix[fullBytes] ?? 0) & mask);
}

const BLOCKED_V4: Array<[number[], number]> = [
  [[0, 0, 0, 0], 8], // "this" network
  [[10, 0, 0, 0], 8], // private
  [[100, 64, 0, 0], 10], // carrier-grade NAT (also Alibaba metadata 100.100.100.200)
  [[127, 0, 0, 0], 8], // loopback
  [[169, 254, 0, 0], 16], // link-local, including cloud metadata 169.254.169.254
  [[172, 16, 0, 0], 12], // private
  [[192, 0, 0, 0], 24], // IETF protocol assignments
  [[192, 0, 2, 0], 24], // documentation
  [[192, 88, 99, 0], 24], // deprecated 6to4 relay anycast
  [[192, 168, 0, 0], 16], // private
  [[198, 18, 0, 0], 15], // benchmarking
  [[198, 51, 100, 0], 24], // documentation
  [[203, 0, 113, 0], 24], // documentation
  [[224, 0, 0, 0], 4], // multicast
  [[240, 0, 0, 0], 4], // reserved + broadcast
];

const BLOCKED_V6: Array<[number[], number]> = [
  [Array(16).fill(0), 128], // ::
  [[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1], 128], // ::1
  [Array(12).fill(0), 96], // IPv4-compatible (deprecated ::/96, embeds an IPv4 address)
  [[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0xff, 0xff], 96], // IPv4-mapped (also handled below)
  [[0, 0, 0, 0, 0, 0, 0, 0, 0xff, 0xff, 0, 0], 96], // IPv4-translated
  [[0x00, 0x64, 0xff, 0x9b, 0, 0, 0, 0, 0, 0, 0, 0], 96], // NAT64 well-known prefix
  [[0x00, 0x64, 0xff, 0x9b, 0x00, 0x01], 48], // NAT64 local-use
  [[0x01, 0x00, 0, 0, 0, 0, 0, 0], 64], // discard-only
  [[0x20, 0x01, 0x00, 0x00], 32], // Teredo
  [[0x20, 0x01, 0x00, 0x02, 0x00, 0x00], 48], // benchmarking
  [[0x20, 0x01, 0x00, 0x10], 28], // ORCHID
  [[0x20, 0x01, 0x0d, 0xb8], 32], // documentation
  [[0x20, 0x02], 16], // 6to4 (can embed private IPv4)
  [[0xfc, 0x00], 7], // unique local (includes AWS fd00:ec2::254)
  [[0xfe, 0x80], 10], // link-local
  [[0xff, 0x00], 8], // multicast
];

/**
 * True when an address must not be contacted by server-side lookups.
 * Covers loopback, private, link-local, multicast, documentation, IPv4-mapped
 * and NAT64 ranges plus common cloud metadata addresses (plan section 7.7).
 */
export function isBlockedAddress(address: string, allowPrivateTargets = false): boolean {
  const cleaned = address.trim().replace(/^\[|\]$/g, '');
  const family = isIP(cleaned);
  if (family === 4) {
    const bytes = parseIPv4(cleaned);
    if (!bytes) return true;
    if (allowPrivateTargets) return false;
    return BLOCKED_V4.some(([prefix, bits]) => inPrefix(bytes, prefix, bits));
  }
  if (family === 6) {
    const bytes = parseIPv6(cleaned);
    if (!bytes) return true;
    if (allowPrivateTargets) return false;
    // The block list includes IPv4-compatible, IPv4-mapped, IPv4-translated,
    // NAT64, 6to4 and Teredo prefixes in full, so no embedded IPv4 address can
    // slip through.
    return BLOCKED_V6.some(([prefix, bits]) => inPrefix(bytes, prefix, bits));
  }
  return true;
}

export function isIpLiteral(value: string): 4 | 6 | 0 {
  return isIP(value.trim().replace(/^\[|\]$/g, '')) as 4 | 6 | 0;
}
