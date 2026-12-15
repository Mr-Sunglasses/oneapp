export const KEY_ALGORITHMS = ['rsa', 'ecdsa', 'ed25519'] as const;
export type KeyAlgorithm = (typeof KEY_ALGORITHMS)[number];

export const RSA_MODULUS_PRESETS = [2048, 3072, 4096] as const;
export const RSA_HASHES = ['SHA-256', 'SHA-384', 'SHA-512'] as const;
export type RsaHash = (typeof RSA_HASHES)[number];
export const RSA_PURPOSES = ['signing', 'encryption'] as const;
export type RsaPurpose = (typeof RSA_PURPOSES)[number];
export const EC_CURVES = ['P-256', 'P-384'] as const;
export type EcCurve = (typeof EC_CURVES)[number];

export type KeyOptions = {
  algorithm: KeyAlgorithm;
  rsaModulusLength: (typeof RSA_MODULUS_PRESETS)[number];
  rsaHash: RsaHash;
  rsaPurpose: RsaPurpose;
  ecCurve: EcCurve;
  comment: string;
};

export const DEFAULT_KEY_OPTIONS: KeyOptions = {
  algorithm: 'rsa',
  rsaModulusLength: 2048,
  rsaHash: 'SHA-256',
  rsaPurpose: 'signing',
  ecCurve: 'P-256',
  comment: '',
};

export const SSH_KEY_TYPES: Record<KeyAlgorithm, string> = {
  rsa: 'ssh-rsa',
  ecdsa: 'ecdsa-sha2-nistp256',
  ed25519: 'ssh-ed25519',
};

const CURVE_INFO: Record<EcCurve, { oid: string; sshName: string; hash: string }> = {
  'P-256': { oid: '1.2.840.10045.3.1.7', sshName: 'nistp256', hash: 'SHA-256' },
  'P-384': { oid: '1.3.132.0.34', sshName: 'nistp384', hash: 'SHA-384' },
};

const OID_RSA = '1.2.840.113549.1.1.1';
const OID_EC = '1.2.840.10045.2.1';
const OID_ED25519 = '1.3.101.112';

export function isKeyAlgorithm(value: string): value is KeyAlgorithm {
  return (KEY_ALGORITHMS as readonly string[]).includes(value);
}

export function normalizeKeyOptions(partial: Partial<KeyOptions> | undefined): KeyOptions {
  const source = partial ?? {};
  const algorithm = source.algorithm && isKeyAlgorithm(source.algorithm) ? source.algorithm : DEFAULT_KEY_OPTIONS.algorithm;
  return {
    algorithm,
    rsaModulusLength: (RSA_MODULUS_PRESETS as readonly number[]).includes(source.rsaModulusLength ?? -1)
      ? (source.rsaModulusLength as KeyOptions['rsaModulusLength'])
      : DEFAULT_KEY_OPTIONS.rsaModulusLength,
    rsaHash: source.rsaHash && (RSA_HASHES as readonly string[]).includes(source.rsaHash) ? source.rsaHash : DEFAULT_KEY_OPTIONS.rsaHash,
    rsaPurpose: source.rsaPurpose && (RSA_PURPOSES as readonly string[]).includes(source.rsaPurpose)
      ? source.rsaPurpose
      : DEFAULT_KEY_OPTIONS.rsaPurpose,
    ecCurve: source.ecCurve && (EC_CURVES as readonly string[]).includes(source.ecCurve) ? source.ecCurve : DEFAULT_KEY_OPTIONS.ecCurve,
    comment: normalizeSshComment(source.comment ?? ''),
  };
}

export function validateKeyOptions(options: KeyOptions): string | null {
  if (!isKeyAlgorithm(options.algorithm)) return 'Choose RSA, ECDSA or Ed25519.';
  if (options.algorithm === 'rsa' && !(RSA_MODULUS_PRESETS as readonly number[]).includes(options.rsaModulusLength)) {
    return 'RSA keys must be 2048, 3072 or 4096 bits.';
  }
  if (options.algorithm === 'ecdsa' && !(EC_CURVES as readonly string[]).includes(options.ecCurve)) {
    return 'ECDSA keys must use the P-256 or P-384 curve.';
  }
  if (options.comment.length > 100) return 'The SSH comment is limited to 100 characters.';
  return null;
}

export function algorithmLabel(options: KeyOptions): string {
  if (options.algorithm === 'rsa') {
    const purpose = options.rsaPurpose === 'encryption' ? 'RSA-OAEP' : 'RSASSA-PKCS1-v1_5';
    return `RSA ${options.rsaModulusLength} · ${options.rsaHash} · ${purpose}`;
  }
  if (options.algorithm === 'ecdsa') return `ECDSA ${options.ecCurve} · ${CURVE_INFO[options.ecCurve].hash}`;
  return 'Ed25519';
}

export function sshKeyType(options: KeyOptions): string {
  if (options.algorithm === 'ecdsa') return `ecdsa-sha2-${CURVE_INFO[options.ecCurve].sshName}`;
  return SSH_KEY_TYPES[options.algorithm];
}

export function keyFileNames(options: KeyOptions): { privatePem: string; publicPem: string; publicSsh: string } {
  if (options.algorithm === 'rsa') {
    return {
      privatePem: `rsa-${options.rsaModulusLength}-private-key.pem`,
      publicPem: `rsa-${options.rsaModulusLength}-public-key.pem`,
      publicSsh: 'id_rsa.pub',
    };
  }
  if (options.algorithm === 'ecdsa') {
    const curve = options.ecCurve.toLowerCase();
    return {
      privatePem: `ecdsa-${curve}-private-key.pem`,
      publicPem: `ecdsa-${curve}-public-key.pem`,
      publicSsh: 'id_ecdsa.pub',
    };
  }
  return { privatePem: 'ed25519-private-key.pem', publicPem: 'ed25519-public-key.pem', publicSsh: 'id_ed25519.pub' };
}

export function normalizeSshComment(comment: string): string {
  return comment.trim().replace(/\s+/g, ' ').slice(0, 100);
}

export function base64FromBytes(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunk) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunk));
  }
  return btoa(binary);
}

export function bytesFromBase64(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export function toPem(label: string, data: ArrayBuffer | Uint8Array): string {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const lines = base64FromBytes(bytes).match(/.{1,64}/g) ?? [];
  return `-----BEGIN ${label}-----\n${lines.join('\n')}\n-----END ${label}-----\n`;
}

export function pemToDer(pem: string): Uint8Array<ArrayBuffer> {
  const match = /-----BEGIN ([A-Z0-9 ]+)-----([\s\S]+?)-----END \1-----/.exec(pem.trim());
  if (!match) throw new Error('That does not look like a PEM block.');
  try {
    return bytesFromBase64((match[2] ?? '').replace(/\s+/g, ''));
  } catch {
    throw new Error('The PEM block does not contain valid Base64.');
  }
}

/* ------------------------------------------------------------------ *
 * SSH wire format (RFC 4251): uint32 lengths, big-endian numbers.
 * ------------------------------------------------------------------ */

export function encodeSshUint32(value: number): Uint8Array<ArrayBuffer> {
  if (!Number.isInteger(value) || value < 0 || value > 0xffffffff) throw new Error('SSH uint32 out of range.');
  const bytes = new Uint8Array(new ArrayBuffer(4));
  new DataView(bytes.buffer).setUint32(0, value, false);
  return bytes;
}

export function encodeSshString(value: string | Uint8Array): Uint8Array<ArrayBuffer> {
  const body = typeof value === 'string' ? new TextEncoder().encode(value) : value;
  return concatBytes([encodeSshUint32(body.length), body]);
}

/** SSH mpint: unsigned BIG-ENDIAN with an extra leading zero when the high bit is set. */
export function encodeSshMpint(value: Uint8Array): Uint8Array<ArrayBuffer> {
  let start = 0;
  while (start < value.length && value[start] === 0) start += 1;
  const trimmed = value.subarray(start);
  if (trimmed.length === 0) return encodeSshUint32(0);
  const negative = (trimmed[0]! & 0x80) !== 0;
  const body = negative ? concatBytes([new Uint8Array([0]), trimmed]) : trimmed;
  return concatBytes([encodeSshUint32(body.length), body]);
}

export function concatBytes(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const output = new Uint8Array(new ArrayBuffer(total));
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}

/* ------------------------------------------------------------------ *
 * Minimal DER reader for SubjectPublicKeyInfo (RSA / ECDSA / Ed25519).
 * ------------------------------------------------------------------ */

type DerNode = { tag: number; contentStart: number; contentEnd: number };

export type ParsedPublicKey =
  | { kind: 'rsa'; modulus: Uint8Array; exponent: Uint8Array }
  | { kind: 'ec'; curve: EcCurve; point: Uint8Array }
  | { kind: 'ed25519'; key: Uint8Array };

function readDerNode(bytes: Uint8Array, offset: number): DerNode {
  if (offset + 2 > bytes.length) throw new Error('Truncated DER data.');
  const tag = bytes[offset]!;
  let length = bytes[offset + 1]!;
  let cursor = offset + 2;
  if (length & 0x80) {
    const count = length & 0x7f;
    if (count === 0 || count > 4) throw new Error('Unsupported DER length.');
    length = 0;
    for (let index = 0; index < count; index += 1) {
      if (cursor >= bytes.length) throw new Error('Truncated DER length.');
      length = length * 256 + bytes[cursor]!;
      cursor += 1;
    }
  }
  const contentEnd = cursor + length;
  if (contentEnd > bytes.length) throw new Error('Truncated DER data.');
  return { tag, contentStart: cursor, contentEnd };
}

function derChildren(bytes: Uint8Array, node: DerNode): DerNode[] {
  const children: DerNode[] = [];
  let offset = node.contentStart;
  while (offset < node.contentEnd) {
    const child = readDerNode(bytes, offset);
    children.push(child);
    offset = child.contentEnd;
  }
  return children;
}

function decodeOid(bytes: Uint8Array, node: DerNode): string {
  if (node.tag !== 0x06) throw new Error('Expected an OID.');
  const values: number[] = [];
  let current = 0;
  for (let index = node.contentStart; index < node.contentEnd; index += 1) {
    const byte = bytes[index]!;
    current = current * 128 + (byte & 0x7f);
    if ((byte & 0x80) === 0) {
      values.push(current);
      current = 0;
    }
  }
  if (values.length === 0) throw new Error('Invalid OID.');
  const first = values[0]!;
  const firstArc = first < 40 ? 0 : first < 80 ? 1 : 2;
  return [firstArc, first - firstArc * 40, ...values.slice(1)].join('.');
}

function readBitString(bytes: Uint8Array, node: DerNode): Uint8Array {
  if (node.tag !== 0x03) throw new Error('Expected a BIT STRING.');
  if (bytes[node.contentStart] !== 0) throw new Error('Unsupported BIT STRING padding.');
  return bytes.subarray(node.contentStart + 1, node.contentEnd);
}

export function parseSpkiPublicKey(input: ArrayBuffer | Uint8Array | string): ParsedPublicKey {
  const bytes = typeof input === 'string' ? pemToDer(input) : input instanceof Uint8Array ? input : new Uint8Array(input);
  const root = readDerNode(bytes, 0);
  const [algorithm, keyData] = derChildren(bytes, root);
  if (!algorithm || !keyData) throw new Error('Not a SubjectPublicKeyInfo structure.');
  const algorithmParts = derChildren(bytes, algorithm);
  const keyOid = algorithmParts[0] ? decodeOid(bytes, algorithmParts[0]) : '';

  if (keyOid === OID_RSA) {
    const bitString = readBitString(bytes, keyData);
    const inner = readDerNode(bitString, 0);
    const [modulus, exponent] = derChildren(bitString, inner);
    if (!modulus || !exponent) throw new Error('Incomplete RSA public key.');
    return {
      kind: 'rsa',
      modulus: readInteger(bitString, modulus),
      exponent: readInteger(bitString, exponent),
    };
  }

  if (keyOid === OID_EC) {
    const curveOid = algorithmParts[1] ? decodeOid(bytes, algorithmParts[1]) : '';
    const curve = (Object.keys(CURVE_INFO) as EcCurve[]).find((name) => CURVE_INFO[name].oid === curveOid);
    if (!curve) throw new Error('Only the P-256 and P-384 curves are supported for SSH output.');
    return { kind: 'ec', curve, point: readBitString(bytes, keyData) };
  }

  if (keyOid === OID_ED25519) {
    const key = readBitString(bytes, keyData);
    if (key.length !== 32) throw new Error('Invalid Ed25519 public key length.');
    return { kind: 'ed25519', key };
  }

  throw new Error('Unsupported public key algorithm.');
}

function readInteger(bytes: Uint8Array, node: DerNode): Uint8Array {
  if (node.tag !== 0x02) throw new Error('Expected an INTEGER.');
  let start = node.contentStart;
  while (start < node.contentEnd - 1 && bytes[start] === 0) start += 1;
  return bytes.subarray(start, node.contentEnd);
}

/** Format a SubjectPublicKeyInfo (DER/PEM/raw) as an OpenSSH `authorized_keys` line. */
export function buildOpenSshPublicKey(input: ArrayBuffer | Uint8Array | string, comment = ''): string {
  const parsed = parseSpkiPublicKey(input);
  let type: string;
  let parts: Uint8Array[];

  if (parsed.kind === 'rsa') {
    type = 'ssh-rsa';
    parts = [encodeSshString(type), encodeSshMpint(parsed.exponent), encodeSshMpint(parsed.modulus)];
  } else if (parsed.kind === 'ec') {
    const info = CURVE_INFO[parsed.curve];
    type = `ecdsa-sha2-${info.sshName}`;
    parts = [encodeSshString(type), encodeSshString(info.sshName), encodeSshString(parsed.point)];
  } else {
    type = 'ssh-ed25519';
    parts = [encodeSshString(type), encodeSshString(parsed.key)];
  }

  const blob = base64FromBytes(concatBytes(parts));
  const suffix = normalizeSshComment(comment);
  return `${type} ${blob}${suffix ? ` ${suffix}` : ''}`;
}

export type GeneratedKeyPair = {
  algorithm: KeyAlgorithm;
  label: string;
  publicKeyPem: string;
  privateKeyPem: string;
  sshPublicKey: string;
  sshApplicable: boolean;
  filenames: { privatePem: string; publicPem: string; publicSsh: string };
};

function isCryptoKeyPair(value: CryptoKey | CryptoKeyPair): value is CryptoKeyPair {
  return 'privateKey' in value && 'publicKey' in value;
}

export async function generateKeyPair(rawOptions: KeyOptions): Promise<GeneratedKeyPair> {
  const options = normalizeKeyOptions(rawOptions);
  const validation = validateKeyOptions(options);
  if (validation) throw new Error(validation);
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Web Crypto is unavailable. Open OneApp over HTTPS in a modern browser.');
  }

  let pair: CryptoKeyPair;
  if (options.algorithm === 'rsa') {
    const params: RsaHashedKeyGenParams = {
      name: options.rsaPurpose === 'encryption' ? 'RSA-OAEP' : 'RSASSA-PKCS1-v1_5',
      modulusLength: options.rsaModulusLength,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: options.rsaHash,
    };
    const usages: KeyUsage[] = options.rsaPurpose === 'encryption' ? ['encrypt', 'decrypt'] : ['sign', 'verify'];
    const generated = await crypto.subtle.generateKey(params, true, usages);
    if (!isCryptoKeyPair(generated)) throw new Error('The browser did not return an RSA key pair.');
    pair = generated;
  } else if (options.algorithm === 'ecdsa') {
    const generated = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: options.ecCurve }, true, ['sign', 'verify']);
    if (!isCryptoKeyPair(generated)) throw new Error('The browser did not return an ECDSA key pair.');
    pair = generated;
  } else {
    const generated = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
    if (!isCryptoKeyPair(generated)) throw new Error('The browser did not return an Ed25519 key pair.');
    pair = generated;
  }

  const [spki, pkcs8] = await Promise.all([
    crypto.subtle.exportKey('spki', pair.publicKey),
    crypto.subtle.exportKey('pkcs8', pair.privateKey),
  ]);

  return {
    algorithm: options.algorithm,
    label: algorithmLabel(options),
    publicKeyPem: toPem('PUBLIC KEY', spki),
    privateKeyPem: toPem('PRIVATE KEY', pkcs8),
    sshPublicKey: buildOpenSshPublicKey(spki, options.comment),
    sshApplicable: !(options.algorithm === 'rsa' && options.rsaPurpose === 'encryption'),
    filenames: keyFileNames(options),
  };
}

/** Ed25519 is supported by current Chrome, Edge, Firefox and Safari; older browsers need a fallback. */
export async function detectEd25519Support(): Promise<boolean> {
  try {
    if (typeof crypto === 'undefined' || !crypto.subtle) return false;
    const generated = await crypto.subtle.generateKey({ name: 'Ed25519' }, false, ['sign', 'verify']);
    return isCryptoKeyPair(generated);
  } catch {
    return false;
  }
}
