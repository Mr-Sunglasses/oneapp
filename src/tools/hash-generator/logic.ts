export const HASH_ALGORITHMS = ['MD5', 'SHA-1', 'SHA-256', 'SHA-512', 'SHA3-256'] as const;
export type HashAlgorithm = (typeof HASH_ALGORITHMS)[number];

export const HASH_ALGORITHM_HELP: Record<HashAlgorithm, string> = {
  MD5: 'Legacy checksum only — not collision resistant.',
  'SHA-1': 'Legacy only — not collision resistant.',
  'SHA-256': 'Recommended default for integrity and signatures.',
  'SHA-512': 'Longer SHA-2 digest, common on 64-bit platforms.',
  'SHA3-256': 'Keccak-based SHA-3 with 256-bit output.',
};

export function isHashAlgorithm(value: string): value is HashAlgorithm {
  return (HASH_ALGORITHMS as readonly string[]).includes(value);
}

export function normalizeExpectedDigest(value: string): string {
  // Accept `sha256sum`-style lines ("<digest>  filename") and uppercase hex.
  const firstToken = value.trim().split(/\s+/)[0] ?? '';
  return firstToken.replace(/^0x/i, '').toLowerCase();
}

/** Compare a computed digest with a user-supplied one without leaking timing. */
export function digestsMatch(computed: string, expected: string): boolean {
  const a = normalizeExpectedDigest(computed);
  const b = normalizeExpectedDigest(expected);
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function formatChecksumLine(algorithm: HashAlgorithm, digest: string, fileName: string): string {
  const command = algorithm.toLowerCase().replace('-', '');
  return `${digest}  ${fileName}\n# ${command}sum compatible: ${command}sum -c <file>`;
}

export function isLikelyHashInput(value: string): boolean {
  return /^[a-f0-9]{32,128}$/i.test(value.trim());
}
