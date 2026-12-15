export type DecodedJwt = {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  signature: string;
  signingInput: string;
  algorithm: string;
};

function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function base64UrlToString(value: string): string {
  return new TextDecoder('utf-8', { fatal: true }).decode(base64UrlToBytes(value));
}

export function formatJwtTime(value: unknown): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  const milliseconds = value * 1000;
  if (!Number.isFinite(milliseconds) || Math.abs(milliseconds) > 8.64e15) return '—';
  try {
    return new Date(milliseconds).toISOString();
  } catch {
    return '—';
  }
}

export function decodeJwt(token: string): { ok: true; jwt: DecodedJwt } | { ok: false; error: string } {
  const parts = token.trim().split('.');
  if (parts.length !== 3) return { ok: false, error: 'A JWT has three dot-separated parts: header.payload.signature.' };
  try {
    const header = JSON.parse(base64UrlToString(parts[0]!)) as Record<string, unknown>;
    const payload = JSON.parse(base64UrlToString(parts[1]!)) as Record<string, unknown>;
    if (!header || typeof header !== 'object' || Array.isArray(header)) return { ok: false, error: 'JWT header is not a JSON object.' };
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return { ok: false, error: 'JWT payload is not a JSON object.' };
    return {
      ok: true,
      jwt: {
        header,
        payload,
        signature: parts[2]!,
        signingInput: `${parts[0]}.${parts[1]}`,
        algorithm: typeof header.alg === 'string' ? header.alg : 'unknown',
      },
    };
  } catch {
    return { ok: false, error: 'Could not decode the token. Header and payload must be Base64url-encoded JSON.' };
  }
}

const HMAC_HASHES: Record<string, string> = { HS256: 'SHA-256', HS384: 'SHA-384', HS512: 'SHA-512' };

export async function verifyJwtHmac(token: string, secret: string): Promise<{ ok: true; valid: boolean } | { ok: false; error: string }> {
  const decoded = decodeJwt(token);
  if (!decoded.ok) return decoded;
  const hash = HMAC_HASHES[decoded.jwt.algorithm];
  if (!hash) return { ok: false, error: `Only HS256, HS384 and HS512 verification is supported in the browser. Token uses ${decoded.jwt.algorithm}.` };
  if (!secret) return { ok: false, error: 'Enter the HMAC secret to verify the signature.' };
  let signatureBytes: Uint8Array<ArrayBuffer>;
  try {
    signatureBytes = base64UrlToBytes(decoded.jwt.signature);
  } catch {
    return { ok: true, valid: false };
  }
  try {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash }, false, ['verify']);
    const valid = await crypto.subtle.verify('HMAC', key, signatureBytes, new TextEncoder().encode(decoded.jwt.signingInput));
    return { ok: true, valid };
  } catch {
    return { ok: false, error: 'Signature verification failed.' };
  }
}

export function claimTimeSummary(payload: Record<string, unknown>): Array<{ claim: string; value: string }> {
  return ['iat', 'nbf', 'exp']
    .filter((claim) => payload[claim] !== undefined)
    .map((claim) => ({ claim, value: formatJwtTime(payload[claim]) }));
}
