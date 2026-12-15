import { lookup as dnsLookup } from 'node:dns/promises';
import { connect as tlsConnect, type DetailedPeerCertificate } from 'node:tls';
import { z } from 'zod';
import { isBlockedAddress } from '@/lib/server/ip';
import type { ServerToolContext, ServerToolModule } from '../_server';
import {
  describeTlsError,
  evaluateCertificate,
  normalizeDomain,
  parseSubjectAltNames,
  type CertificateCheckResponse,
  type CertificatePeerInput,
} from './logic';

export const sslCheckSchema = z.object({
  host: z
    .string()
    .min(1)
    .max(300)
    .superRefine((value, context) => {
      const host = normalizeDomain(value);
      if (!host.ok) context.addIssue({ code: 'custom', message: host.error });
    }),
});

export type SslCheckInput = z.infer<typeof sslCheckSchema>;

export type LookupAddress = { address: string; family: number };
export type LookupLike = (hostname: string) => Promise<LookupAddress[]>;

/** A readable slice of node:tls PeerCertificate, injectable in tests. */
export type TlsConnectionResult = {
  authorized: boolean;
  authorizationError?: string;
  subject?: Record<string, string | string[] | undefined>;
  issuer?: Record<string, string | string[] | undefined>;
  validFrom?: string;
  validTo?: string;
  serialNumber?: string;
  fingerprint256?: string;
  subjectAltNames?: string[];
  protocol?: string;
  cipher?: string;
  chainLength?: number;
};

export type TlsConnectorOptions = { host: string; signal?: AbortSignal; timeoutMs: number };
export type TlsConnector = (address: string, options: TlsConnectorOptions) => Promise<TlsConnectionResult>;

export type CertificateCheckOptions = {
  allowPrivateTargets?: boolean;
  lookup?: LookupLike;
  signal?: AbortSignal;
  timeoutMs?: number;
  now?: number;
};

const TLS_PORT = 443;
const DEFAULT_TIMEOUT_MS = 8000;

/** Resolution failures that are safe to show to the user. */
export class CertificateLookupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CertificateLookupError';
  }
}

const defaultLookup: LookupLike = async (hostname) => {
  const addresses = await dnsLookup(hostname, { all: true, verbatim: true });
  return addresses.map((entry) => ({ address: entry.address, family: entry.family }));
};

export async function resolvePublicAddress(
  host: string,
  lookup: LookupLike,
  allowPrivateTargets: boolean,
): Promise<LookupAddress> {
  let addresses: LookupAddress[];
  try {
    addresses = await lookup(host);
  } catch {
    throw new CertificateLookupError('The hostname could not be resolved.');
  }
  if (addresses.length === 0) throw new CertificateLookupError('The hostname did not resolve to any address.');
  if (!allowPrivateTargets && addresses.some((entry) => isBlockedAddress(entry.address))) {
    throw new CertificateLookupError('This hostname points to a private or reserved address, so the check was blocked.');
  }
  return addresses[0]!;
}

function readName(record: Record<string, string | string[] | undefined> | undefined, key: string): string | undefined {
  if (!record) return undefined;
  const value = record[key];
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value[0];
  return undefined;
}

function toPeerInput(peer: TlsConnectionResult): CertificatePeerInput {
  const subjectCommonName = readName(peer.subject, 'CN');
  const subjectOrganization = readName(peer.subject, 'O');
  const issuerCommonName = readName(peer.issuer, 'CN');
  const issuerOrganization = readName(peer.issuer, 'O');
  return {
    authorized: peer.authorized,
    ...(peer.authorizationError ? { authorizationError: peer.authorizationError } : {}),
    ...(subjectCommonName ? { subjectCommonName } : {}),
    ...(subjectOrganization ? { subjectOrganization } : {}),
    ...(issuerCommonName ? { issuerCommonName } : {}),
    ...(issuerOrganization ? { issuerOrganization } : {}),
    ...(peer.validFrom ? { validFrom: peer.validFrom } : {}),
    ...(peer.validTo ? { validTo: peer.validTo } : {}),
    ...(peer.serialNumber ? { serialNumber: peer.serialNumber } : {}),
    ...(peer.fingerprint256 ? { fingerprint256: peer.fingerprint256 } : {}),
    ...(peer.subjectAltNames ? { subjectAltNames: peer.subjectAltNames } : {}),
    ...(peer.protocol ? { protocol: peer.protocol } : {}),
    ...(peer.cipher ? { cipher: peer.cipher } : {}),
    ...(peer.chainLength !== undefined ? { chainLength: peer.chainLength } : {}),
  };
}

/**
 * Connect on port 443 only, after every resolved address has passed the SSRF
 * block list, and read the certificate even when it is expired or self-signed.
 */
export async function performCertificateCheck(
  host: string,
  connector: TlsConnector = connectToCertificate,
  options: CertificateCheckOptions = {},
): Promise<CertificateCheckResponse> {
  const started = Date.now();
  const target = normalizeDomain(host);
  if (!target.ok) throw new Error(target.error);

  let address: LookupAddress;
  try {
    address = await resolvePublicAddress(target.name, options.lookup ?? defaultLookup, options.allowPrivateTargets ?? false);
  } catch (error) {
    const message = error instanceof CertificateLookupError ? error.message : 'The hostname could not be resolved.';
    return { ok: false, host: target.name, message, elapsedMs: Date.now() - started };
  }

  try {
    const peer = await connector(address.address, {
      host: target.name,
      signal: options.signal,
      timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    });
    const evaluated = evaluateCertificate({ peer: toPeerInput(peer), now: options.now ?? Date.now() });
    return { ok: true, host: target.name, elapsedMs: Date.now() - started, ...evaluated };
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? String((error as { code?: unknown }).code) : undefined;
    return { ok: false, host: target.name, message: describeTlsError(code), elapsedMs: Date.now() - started };
  }
}

function countCertificateChain(cert: DetailedPeerCertificate | undefined): number {
  if (!cert || !cert.fingerprint256) return 0;
  const seen = new Set<string>();
  let current: DetailedPeerCertificate | undefined = cert;
  let count = 0;
  while (current && current.fingerprint256 && !seen.has(current.fingerprint256) && count < 10) {
    seen.add(current.fingerprint256);
    count += 1;
    current = current.issuerCertificate === current ? undefined : current.issuerCertificate;
  }
  return count || 1;
}

/** Production TLS connector. The socket is destroyed on every exit path. */
export function connectToCertificate(
  address: string,
  { host, signal, timeoutMs }: TlsConnectorOptions,
): Promise<TlsConnectionResult> {
  return new Promise<TlsConnectionResult>((resolve, reject) => {
    if (signal?.aborted) {
      reject(Object.assign(new Error('aborted'), { code: 'ABORT_ERR' }));
      return;
    }
    const socket = tlsConnect({
      host: address,
      port: TLS_PORT,
      servername: host,
      rejectUnauthorized: false,
      timeout: timeoutMs,
    });
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener('abort', onAbort);
      socket.destroy();
      fn();
    };
    const onAbort = () => finish(() => reject(Object.assign(new Error('aborted'), { code: 'ABORT_ERR' })));

    signal?.addEventListener('abort', onAbort, { once: true });

    socket.once('secureConnect', () => {
      try {
        const cert = socket.getPeerCertificate(true);
        const result: TlsConnectionResult = {
          authorized: socket.authorized,
          ...(socket.authorizationError ? { authorizationError: String(socket.authorizationError) } : {}),
          subject: cert?.subject ?? {},
          issuer: cert?.issuer ?? {},
          ...(cert?.valid_from ? { validFrom: cert.valid_from } : {}),
          ...(cert?.valid_to ? { validTo: cert.valid_to } : {}),
          ...(cert?.serialNumber ? { serialNumber: cert.serialNumber } : {}),
          ...(cert?.fingerprint256 ? { fingerprint256: cert.fingerprint256 } : {}),
          subjectAltNames: parseSubjectAltNames(cert?.subjectaltname),
          ...(socket.getProtocol() ? { protocol: socket.getProtocol()! } : {}),
          ...(socket.getCipher()?.name ? { cipher: socket.getCipher().name } : {}),
          chainLength: countCertificateChain(cert),
        };
        finish(() => resolve(result));
      } catch {
        finish(() => reject(Object.assign(new Error('Could not read the certificate'), { code: 'CERT_READ' })));
      }
    });
    socket.once('timeout', () => finish(() => reject(Object.assign(new Error('TLS handshake timed out'), { code: 'ETIMEDOUT' }))));
    socket.once('error', (error: NodeJS.ErrnoException) => finish(() => reject(error)));
    socket.once('close', () => finish(() => reject(Object.assign(new Error('Connection closed'), { code: 'ECONNRESET' }))));
  });
}

const check = {
  schema: sslCheckSchema,
  async handler(input: SslCheckInput, { config, signal }: ServerToolContext): Promise<CertificateCheckResponse> {
    return performCertificateCheck(input.host, connectToCertificate, {
      signal,
      allowPrivateTargets: config.allowPrivateTargets,
      timeoutMs: DEFAULT_TIMEOUT_MS,
    });
  },
};

const serverModule: ServerToolModule = { check };
export default serverModule;
