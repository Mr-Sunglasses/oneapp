import ipaddr from 'ipaddr.js';

export type SubnetResult = {
  ok: true;
  version: 4 | 6;
  cidr: string;
  network: string;
  mask: string;
  firstHost: string;
  lastHost: string;
  broadcast: string | null;
  totalAddresses: string;
  usableHosts: string;
};

function formatBig(value: bigint): string {
  return value.toLocaleString('en-US');
}

function makeAddress(bytes: number[]): ipaddr.IPv4 | ipaddr.IPv6 {
  return ipaddr.fromByteArray(bytes) as ipaddr.IPv4 | ipaddr.IPv6;
}

function display(address: ipaddr.IPv4 | ipaddr.IPv6): string {
  return address.kind() === 'ipv6' ? address.toString() : address.toNormalizedString();
}

export function calculateSubnet(input: string): SubnetResult | { ok: false; error: string } {
  const value = input.trim();
  if (!value) return { ok: false, error: 'Enter an address in CIDR notation, for example 192.168.1.10/24.' };
  try {
    const [address, prefix] = ipaddr.parseCIDR(value);
    const version = address.kind() === 'ipv6' ? 6 : 4;
    const bits = version === 6 ? 128 : 32;
    const bytes = address.toByteArray();
    const maskBytes = Array.from({ length: bytes.length }, (_, index) => {
      const remaining = prefix - index * 8;
      return remaining >= 8 ? 255 : remaining <= 0 ? 0 : (0xff << (8 - remaining)) & 0xff;
    });
    const networkBytes = bytes.map((byte, index) => byte & maskBytes[index]!);
    const broadcastBytes = bytes.map((byte, index) => byte | (~maskBytes[index]! & 0xff));
    const total = 1n << BigInt(bits - prefix);
    const isV4 = version === 4;
    let firstBytes = [...networkBytes];
    let lastBytes = [...broadcastBytes];
    let usable: bigint;
    if (isV4) {
      if (prefix >= 31) { usable = total; }
      else {
        usable = total - 2n;
        firstBytes = [...networkBytes]; firstBytes[firstBytes.length - 1] = (firstBytes[firstBytes.length - 1]! + 1) & 0xff;
        lastBytes = [...broadcastBytes]; lastBytes[lastBytes.length - 1] = (lastBytes[lastBytes.length - 1]! - 1 + 256) & 0xff;
      }
    } else {
      usable = prefix >= 127 ? total : total - 1n;
      // RFC 6164: both addresses in an IPv6 /127 are usable, matching IPv4 /31.
      if (prefix <= 126) {
        firstBytes = [...networkBytes];
        firstBytes[firstBytes.length - 1] = (firstBytes[firstBytes.length - 1]! + 1) & 0xff;
      }
    }
    return {
      ok: true,
      version,
      cidr: `${display(address)}/${prefix}`,
      network: display(makeAddress(networkBytes)),
      mask: display(makeAddress(maskBytes)),
      firstHost: display(makeAddress(firstBytes)),
      lastHost: display(makeAddress(lastBytes)),
      broadcast: isV4 ? display(makeAddress(broadcastBytes)) : null,
      totalAddresses: formatBig(total),
      usableHosts: formatBig(usable),
    };
  } catch {
    return { ok: false, error: 'Enter a valid IPv4 or IPv6 address followed by /prefix, e.g. 10.0.0.0/8 or 2001:db8::/32.' };
  }
}
