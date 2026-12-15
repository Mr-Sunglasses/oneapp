import 'reflect-metadata';
import * as x509 from '@peculiar/x509';

export type SanEntry = { type: string; value: string };
export type Fingerprints = { sha256: string | null; sha1: string | null };
export type PublicKeySummary = { algorithm: string; size: string | null };
export type ValidityStatus = 'valid' | 'expired' | 'not-yet-valid';

export type CertificateDetails = {
  kind: 'certificate';
  subject: string;
  issuer: string;
  serialNumber: { hex: string; decimal: string };
  notBefore: string;
  notAfter: string;
  validity: { status: ValidityStatus; daysRemaining: number };
  version: string;
  signatureAlgorithm: string;
  publicKey: PublicKeySummary;
  sans: SanEntry[];
  keyUsage: string[];
  extendedKeyUsage: string[];
  basicConstraints: { ca: boolean; pathLength: number | null } | null;
  subjectKeyIdentifier: string | null;
  authorityKeyIdentifier: string | null;
  fingerprints: Fingerprints;
  selfSigned: boolean;
  signatureValid: boolean | null;
};

export type CsrAttribute = { oid: string; name: string };

export type CsrDetails = {
  kind: 'csr';
  subject: string;
  signatureAlgorithm: string;
  publicKey: PublicKeySummary;
  sans: SanEntry[];
  attributes: CsrAttribute[];
  fingerprints: Fingerprints;
  signatureValid: boolean | null;
};

export type DecodedDetails = CertificateDetails | CsrDetails;
export type DecodeResult = { ok: true; details: DecodedDetails } | { ok: false; error: string };

export const SAN_OID = '2.5.29.17';
export const KEY_USAGE_OID = '2.5.29.15';
export const EXTENDED_KEY_USAGE_OID = '2.5.29.37';
export const BASIC_CONSTRAINTS_OID = '2.5.29.19';
export const SUBJECT_KEY_ID_OID = '2.5.29.14';
export const AUTHORITY_KEY_ID_OID = '2.5.29.35';
export const EXTENSION_REQUEST_OID = '1.2.840.113549.1.9.14';
export const CHALLENGE_PASSWORD_OID = '1.2.840.113549.1.9.7';

const CERTIFICATE_PEM = /-----BEGIN (?:TRUSTED )?CERTIFICATE-----[\s\S]*?-----END (?:TRUSTED )?CERTIFICATE-----/;
const CSR_PEM = /-----BEGIN (?:NEW )?CERTIFICATE REQUEST-----[\s\S]*?-----END (?:NEW )?CERTIFICATE REQUEST-----/;

export type PemType = 'certificate' | 'csr';

export function detectPemType(input: string): PemType | null {
  if (CSR_PEM.test(input)) return 'csr';
  if (CERTIFICATE_PEM.test(input)) return 'certificate';
  return null;
}

export function extractPemBlock(input: string): { type: PemType; text: string } | null {
  const csr = CSR_PEM.exec(input);
  if (csr) return { type: 'csr', text: csr[0] };
  const certificate = CERTIFICATE_PEM.exec(input);
  if (certificate) return { type: 'certificate', text: certificate[0] };
  return null;
}

export function formatFingerprint(value: ArrayBuffer | Uint8Array): string {
  const bytes = value instanceof Uint8Array ? value : new Uint8Array(value);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0').toUpperCase()).join(':');
}

export function formatUtcDateTime(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return `${date.toISOString().slice(0, 19).replace('T', ' ')} UTC`;
}

export function formatSerialHex(value: string): string {
  const clean = value.replace(/[^0-9a-f]/gi, '').toLowerCase();
  if (!clean) return '';
  const padded = clean.length % 2 === 1 ? `0${clean}` : clean;
  return (padded.match(/.{2}/g) ?? []).join(':').toUpperCase();
}

export function serialToDecimal(value: string): string {
  const clean = value.replace(/[^0-9a-f]/gi, '');
  if (!clean) return '';
  try {
    return BigInt(`0x${clean}`).toString(10);
  } catch {
    return '';
  }
}

const DAY_MS = 86_400_000;

export function validityStatus(notBefore: Date | string, notAfter: Date | string, now: Date = new Date()): { status: ValidityStatus; daysRemaining: number } {
  const from = notBefore instanceof Date ? notBefore : new Date(notBefore);
  const to = notAfter instanceof Date ? notAfter : new Date(notAfter);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return { status: 'valid', daysRemaining: 0 };
  if (now.getTime() < from.getTime()) return { status: 'not-yet-valid', daysRemaining: Math.ceil((from.getTime() - now.getTime()) / DAY_MS) };
  if (now.getTime() > to.getTime()) return { status: 'expired', daysRemaining: Math.floor((to.getTime() - now.getTime()) / DAY_MS) };
  return { status: 'valid', daysRemaining: Math.floor((to.getTime() - now.getTime()) / DAY_MS) };
}

export function certificateVersion(cert: x509.X509Certificate): string {
  const asn = (cert as unknown as { asn?: { tbsCertificate?: { version?: number } } }).asn;
  const version = asn?.tbsCertificate?.version ?? 0;
  return `v${version + 1}`;
}

type AlgorithmLike = {
  name?: string;
  hash?: { name?: string } | string;
  modulusLength?: number;
  namedCurve?: string;
};

export function formatSignatureAlgorithm(algorithm: AlgorithmLike): string {
  const name = algorithm.name?.trim() || 'Unknown';
  const hash = typeof algorithm.hash === 'string' ? algorithm.hash : algorithm.hash?.name;
  if (!hash || name.toLowerCase().startsWith('ed')) return name;
  return `${name} with ${hash}`;
}

export function formatPublicKey(algorithm: AlgorithmLike): PublicKeySummary {
  const name = algorithm.name?.trim() || 'Unknown';
  if (name.toUpperCase().startsWith('RSA')) {
    return { algorithm: 'RSA', size: algorithm.modulusLength ? `${algorithm.modulusLength} bits` : null };
  }
  if (name === 'ECDSA' || name === 'ECDH') {
    return { algorithm: 'ECDSA', size: algorithm.namedCurve ?? null };
  }
  if (name.toLowerCase() === 'ed25519' || name.toLowerCase() === 'ed448') {
    return { algorithm: name, size: name.toLowerCase() === 'ed25519' ? '256-bit' : '448-bit' };
  }
  return { algorithm: name, size: null };
}

const SAN_LABELS: Record<string, string> = {
  dns: 'DNS',
  ip: 'IP',
  email: 'Email',
  url: 'URI',
  guid: 'GUID',
  upn: 'UPN',
  dn: 'DN',
  registeredId: 'Registered ID',
};

export function normalizeSans(items: ReadonlyArray<{ type: string; value: string }>): SanEntry[] {
  return items.map((item) => ({ type: SAN_LABELS[item.type] ?? item.type, value: item.value }));
}

const KEY_USAGE_NAMES: Array<[number, string]> = [
  [x509.KeyUsageFlags.digitalSignature, 'Digital signature'],
  [x509.KeyUsageFlags.nonRepudiation, 'Non-repudiation'],
  [x509.KeyUsageFlags.keyEncipherment, 'Key encipherment'],
  [x509.KeyUsageFlags.dataEncipherment, 'Data encipherment'],
  [x509.KeyUsageFlags.keyAgreement, 'Key agreement'],
  [x509.KeyUsageFlags.keyCertSign, 'Certificate signing'],
  [x509.KeyUsageFlags.cRLSign, 'CRL signing'],
  [x509.KeyUsageFlags.encipherOnly, 'Encipher only'],
  [x509.KeyUsageFlags.decipherOnly, 'Decipher only'],
];

export function formatKeyUsages(flags: number): string[] {
  return KEY_USAGE_NAMES.filter(([flag]) => (flags & flag) !== 0).map(([, label]) => label);
}

const EKU_NAMES: Record<string, string> = {
  '1.3.6.1.5.5.7.3.1': 'TLS server authentication',
  '1.3.6.1.5.5.7.3.2': 'TLS client authentication',
  '1.3.6.1.5.5.7.3.3': 'Code signing',
  '1.3.6.1.5.5.7.3.4': 'Email protection',
  '1.3.6.1.5.5.7.3.8': 'Time stamping',
  '1.3.6.1.5.5.7.3.9': 'OCSP signing',
};

export function formatExtendedKeyUsages(usages: ReadonlyArray<unknown>): string[] {
  return usages.map((usage) => {
    const value = String(usage);
    return EKU_NAMES[value] ?? value;
  });
}

const ATTRIBUTE_NAMES: Record<string, string> = {
  [EXTENSION_REQUEST_OID]: 'Extension request',
  [CHALLENGE_PASSWORD_OID]: 'Challenge password',
};

export function formatAttributeName(oid: string): string {
  return ATTRIBUTE_NAMES[oid] ?? oid;
}

function findExtension(extensions: x509.Extension[], type: string): x509.Extension | null {
  return extensions.find((extension) => extension.type === type) ?? null;
}

function readExtension<T extends x509.Extension>(extensions: x509.Extension[], type: string, ctor: new (raw: BufferSource) => T): T | null {
  const extension = findExtension(extensions, type);
  if (!extension) return null;
  try {
    return new ctor(extension.rawData);
  } catch {
    return null;
  }
}

function readSans(extensions: x509.Extension[]): SanEntry[] {
  const sant = readExtension(extensions, SAN_OID, x509.SubjectAlternativeNameExtension);
  return sant ? normalizeSans(sant.names.items) : [];
}

function csrExtensions(csr: x509.Pkcs10CertificateRequest): x509.Extension[] {
  if (csr.extensions.length > 0) return csr.extensions;
  const attribute = csr.getAttribute(EXTENSION_REQUEST_OID);
  if (!attribute) return [];
  try {
    if (attribute instanceof x509.ExtensionsAttribute) return attribute.items;
    return new x509.ExtensionsAttribute(attribute.rawData).items;
  } catch {
    return [];
  }
}

async function digestHex(value: ArrayBuffer, algorithm: 'SHA-1' | 'SHA-256'): Promise<string | null> {
  try {
    if (typeof crypto === 'undefined' || !crypto.subtle) return null;
    const digest = await crypto.subtle.digest(algorithm, value);
    return formatFingerprint(digest);
  } catch {
    return null;
  }
}

async function computeFingerprints(raw: ArrayBuffer): Promise<Fingerprints> {
  const [sha256, sha1] = await Promise.all([digestHex(raw, 'SHA-256'), digestHex(raw, 'SHA-1')]);
  return { sha256, sha1 };
}

async function safeBool(action: () => Promise<boolean>): Promise<boolean | null> {
  try {
    return await action();
  } catch {
    return null;
  }
}

async function decodeCertificate(pem: string, now: Date): Promise<DecodeResult> {
  let certificate: x509.X509Certificate;
  try {
    certificate = new x509.X509Certificate(pem);
  } catch {
    return { ok: false, error: 'Could not parse that certificate. Check that the PEM block is complete and unmodified.' };
  }

  try {
    const extensions = certificate.extensions;
    const keyUsage = readExtension(extensions, KEY_USAGE_OID, x509.KeyUsagesExtension);
    const extendedKeyUsage = readExtension(extensions, EXTENDED_KEY_USAGE_OID, x509.ExtendedKeyUsageExtension);
    const basicConstraints = readExtension(extensions, BASIC_CONSTRAINTS_OID, x509.BasicConstraintsExtension);
    const subjectKeyId = readExtension(extensions, SUBJECT_KEY_ID_OID, x509.SubjectKeyIdentifierExtension);
    const authorityKeyId = readExtension(extensions, AUTHORITY_KEY_ID_OID, x509.AuthorityKeyIdentifierExtension);
    const selfSigned = (await safeBool(() => certificate.isSelfSigned())) ?? false;

    return {
      ok: true,
      details: {
        kind: 'certificate',
        subject: certificate.subject,
        issuer: certificate.issuer,
        serialNumber: { hex: formatSerialHex(certificate.serialNumber), decimal: serialToDecimal(certificate.serialNumber) },
        notBefore: certificate.notBefore.toISOString(),
        notAfter: certificate.notAfter.toISOString(),
        validity: validityStatus(certificate.notBefore, certificate.notAfter, now),
        version: certificateVersion(certificate),
        signatureAlgorithm: formatSignatureAlgorithm(certificate.signatureAlgorithm),
        publicKey: formatPublicKey(certificate.publicKey.algorithm),
        sans: readSans(extensions),
        keyUsage: keyUsage ? formatKeyUsages(keyUsage.usages) : [],
        extendedKeyUsage: extendedKeyUsage ? formatExtendedKeyUsages(extendedKeyUsage.usages) : [],
        basicConstraints: basicConstraints ? { ca: basicConstraints.ca, pathLength: basicConstraints.pathLength ?? null } : null,
        subjectKeyIdentifier: subjectKeyId?.keyId ?? null,
        authorityKeyIdentifier: authorityKeyId?.keyId ?? null,
        fingerprints: await computeFingerprints(certificate.rawData),
        selfSigned,
        signatureValid: selfSigned ? await safeBool(() => certificate.verify()) : null,
      },
    };
  } catch {
    return { ok: false, error: 'That certificate parsed, but its fields could not be read. It may be malformed.' };
  }
}

async function decodeCsr(pem: string): Promise<DecodeResult> {
  let csr: x509.Pkcs10CertificateRequest;
  try {
    csr = new x509.Pkcs10CertificateRequest(pem);
  } catch {
    return { ok: false, error: 'Could not parse that certificate request. Check that the PEM block is complete and unmodified.' };
  }

  try {
    const extensions = csrExtensions(csr);
    return {
      ok: true,
      details: {
        kind: 'csr',
        subject: csr.subject,
        signatureAlgorithm: formatSignatureAlgorithm(csr.signatureAlgorithm),
        publicKey: formatPublicKey(csr.publicKey.algorithm),
        sans: readSans(extensions),
        attributes: csr.attributes.map((attribute) => ({ oid: attribute.type, name: formatAttributeName(attribute.type) })),
        fingerprints: await computeFingerprints(csr.rawData),
        signatureValid: await safeBool(() => csr.verify()),
      },
    };
  } catch {
    return { ok: false, error: 'That certificate request parsed, but its fields could not be read. It may be malformed.' };
  }
}

function normalizePemLabels(type: PemType, text: string): string {
  if (type === 'csr') {
    return text
      .replace(/-----BEGIN (?:NEW )?CERTIFICATE REQUEST-----/, '-----BEGIN CERTIFICATE REQUEST-----')
      .replace(/-----END (?:NEW )?CERTIFICATE REQUEST-----/, '-----END CERTIFICATE REQUEST-----');
  }
  return text
    .replace(/-----BEGIN TRUSTED CERTIFICATE-----/, '-----BEGIN CERTIFICATE-----')
    .replace(/-----END TRUSTED CERTIFICATE-----/, '-----END CERTIFICATE-----');
}

function normalizeRawInput(input: string): string | null {
  const compact = input.replace(/\s+/g, '');
  if (compact.length < 16) return null;
  if (/^[0-9a-f]+$/i.test(compact) && compact.length % 2 === 0) return compact;
  if (/^[A-Za-z0-9+/]+={0,2}$/.test(compact)) return compact;
  return null;
}

/**
 * Auto-detects PEM certificates and PKCS#10 requests. A bare Base64 or hex
 * DER blob is accepted too, and tried as both types.
 */
export async function decodeCertificateInput(input: string, now: Date = new Date()): Promise<DecodeResult> {
  const trimmed = input.trim();
  if (trimmed.length === 0) return { ok: false, error: 'Paste a PEM certificate or certificate request to decode.' };

  const block = extractPemBlock(trimmed);
  if (block?.type === 'certificate') return decodeCertificate(normalizePemLabels('certificate', block.text), now);
  if (block?.type === 'csr') return decodeCsr(normalizePemLabels('csr', block.text));

  const raw = normalizeRawInput(trimmed);
  if (!raw) {
    return {
      ok: false,
      error: 'That is not a PEM block. Expected -----BEGIN CERTIFICATE----- or -----BEGIN CERTIFICATE REQUEST-----.',
    };
  }

  const certificate = await decodeCertificate(raw, now);
  if (certificate.ok) return certificate;
  const csr = await decodeCsr(raw);
  if (csr.ok) return csr;
  return { ok: false, error: 'Could not decode that DER data as an X.509 certificate or certificate request.' };
}
