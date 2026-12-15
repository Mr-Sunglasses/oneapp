import { describe, expect, it } from 'vitest';
import {
  DEFAULT_KEY_OPTIONS,
  algorithmLabel,
  buildOpenSshPublicKey,
  bytesFromBase64,
  encodeSshMpint,
  encodeSshString,
  encodeSshUint32,
  generateKeyPair,
  isKeyAlgorithm,
  keyFileNames,
  normalizeKeyOptions,
  normalizeSshComment,
  parseSpkiPublicKey,
  pemToDer,
  sshKeyType,
  toPem,
  validateKeyOptions,
} from './logic';

const ED25519_SPKI = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAQRb8r4hSdJBqZLbT5VuYMIiZOQvkKQJu+g+o2eOVZWE=
-----END PUBLIC KEY-----`;
const ED25519_SSH =
  'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIEEW/K+IUnSQamS20+VbmDCImTkL5CkCbvoPqNnjlWVh test@oneapp';

const ECDSA_SPKI = `-----BEGIN PUBLIC KEY-----
MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE1L1P+9mV7FaL5mx3hl7oVm8vCxG2
eUbuoM8VqdpFoMAXK0+Rog6DaIbC/H76mNupK3DOmkafoygo/obN+op/Ag==
-----END PUBLIC KEY-----`;
const ECDSA_SSH =
  'ecdsa-sha2-nistp256 AAAAE2VjZHNhLXNoYTItbmlzdHAyNTYAAAAIbmlzdHAyNTYAAABBBNS9T/vZlexWi+Zsd4Ze6FZvLwsRtnlG7qDPFanaRaDAFytPkaIOg2iGwvx++pjbqStwzppGn6MoKP6GzfqKfwI= test@oneapp';

const RSA_SPKI = `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEArLfWHGtnL+yxcpO5+eFG
OWaYbQMiaE+kz8DahTuQPTYNXh8EbPUnKBm3VcGGiQDfLd0l9hRq77Bg853tp+mr
ebYu3FPBcbXCt6mxAJRIg1hEoId3w5STTJ1SQSIAtnGFJ2JyPZBTzshQ6hP+2A7h
TgOGPHT0VCPCcVCySy2DwJFzaSOAvzUouBt3RpWQXI1SxzcNWofZFG+p/J3AfED5
pq1bOPcT56CuLMofXLs87V6rCxPfQ715P3n8x3BhPcZ+Q6LXqf8AMdV8NA590f8O
Wx7ec3NLSa0GpnqBD3MyDD4qTWySBJazuRvRLIP4aTaZm2pxxfia/j9v0eXrpFmj
1QIDAQAB
-----END PUBLIC KEY-----`;
const RSA_SSH =
  'ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAABAQCst9Yca2cv7LFyk7n54UY5ZphtAyJoT6TPwNqFO5A9Ng1eHwRs9ScoGbdVwYaJAN8t3SX2FGrvsGDzne2n6at5ti7cU8FxtcK3qbEAlEiDWESgh3fDlJNMnVJBIgC2cYUnYnI9kFPOyFDqE/7YDuFOA4Y8dPRUI8JxULJLLYPAkXNpI4C/NSi4G3dGlZBcjVLHNw1ah9kUb6n8ncB8QPmmrVs49xPnoK4syh9cuzztXqsLE99DvXk/efzHcGE9xn5Dotep/wAx1Xw0Dn3R/w5bHt5zc0tJrQameoEPczIMPipNbJIElrO5G9Esg/hpNpmbanHF+Jr+P2/R5eukWaPV test@oneapp';

function bytes(...values: number[]): Uint8Array {
  return new Uint8Array(values);
}

describe('key generator wire helpers', () => {
  it('encodes SSH uint32, string and mpint values', () => {
    expect([...encodeSshUint32(0x01020304)]).toEqual([1, 2, 3, 4]);
    expect(() => encodeSshUint32(-1)).toThrow();
    expect(() => encodeSshUint32(0x1_0000_0000)).toThrow();
    expect([...encodeSshString('abc')]).toEqual([0, 0, 0, 3, 97, 98, 99]);
    expect([...encodeSshString('')]).toEqual([0, 0, 0, 0]);

    // leading zeros are stripped
    expect([...encodeSshMpint(bytes(0, 0, 1, 0, 1))]).toEqual([0, 0, 0, 3, 1, 0, 1]);
    // high bit set adds a leading zero to keep the number positive
    expect([...encodeSshMpint(bytes(0x80, 0x01))]).toEqual([0, 0, 0, 3, 0, 0x80, 0x01]);
    // zero is encoded as an empty string
    expect([...encodeSshMpint(bytes(0, 0))]).toEqual([0, 0, 0, 0]);
  });

  it('wraps and unwraps PEM with 64-character lines', () => {
    const der = bytes(...Array.from({ length: 130 }, (_, index) => index % 256));
    const pem = toPem('PUBLIC KEY', der);
    expect(pem.startsWith('-----BEGIN PUBLIC KEY-----\n')).toBe(true);
    expect(pem.endsWith('\n-----END PUBLIC KEY-----\n')).toBe(true);
    const body = pem.split('\n').slice(1, -2);
    expect(body.length).toBe(3);
    expect(body.slice(0, 2).every((line) => line.length === 64)).toBe(true);
    expect([...pemToDer(pem)]).toEqual([...der]);
    // CRLF and surrounding text-free PEM are accepted
    expect([...pemToDer(pem.replace(/\n/g, '\r\n'))]).toEqual([...der]);
    expect(() => pemToDer('not a pem')).toThrow();
    expect(() => pemToDer('-----BEGIN X-----\n@@@@\n-----END X-----')).toThrow();
    expect([...bytesFromBase64('AQID')]).toEqual([1, 2, 3]);
  });

  it('parses SPKI fixtures and matches ssh-keygen output', () => {
    const ed = parseSpkiPublicKey(ED25519_SPKI);
    expect(ed.kind).toBe('ed25519');
    if (ed.kind === 'ed25519') expect(ed.key).toHaveLength(32);
    expect(buildOpenSshPublicKey(ED25519_SPKI, 'test@oneapp')).toBe(ED25519_SSH);
    expect(buildOpenSshPublicKey(ED25519_SPKI)).toBe(ED25519_SSH.replace(' test@oneapp', ''));

    const ec = parseSpkiPublicKey(ECDSA_SPKI);
    expect(ec).toMatchObject({ kind: 'ec', curve: 'P-256' });
    expect(buildOpenSshPublicKey(ECDSA_SPKI, 'test@oneapp')).toBe(ECDSA_SSH);

    const rsa = parseSpkiPublicKey(RSA_SPKI);
    expect(rsa.kind).toBe('rsa');
    if (rsa.kind === 'rsa') {
      expect(rsa.modulus).toHaveLength(256);
      expect([...rsa.exponent]).toEqual([1, 0, 1]);
    }
    expect(buildOpenSshPublicKey(RSA_SPKI, 'test@oneapp')).toBe(RSA_SSH);

    // Raw DER and ArrayBuffer inputs work the same way.
    const der = pemToDer(ED25519_SPKI);
    expect(buildOpenSshPublicKey(der, 'test@oneapp')).toBe(ED25519_SSH);
    expect(buildOpenSshPublicKey(der.buffer, 'test@oneapp')).toBe(ED25519_SSH);
  });

  it('rejects malformed SPKI data', () => {
    expect(() => parseSpkiPublicKey('-----BEGIN PUBLIC KEY-----\nAAAA\n-----END PUBLIC KEY-----')).toThrow();
    expect(() => parseSpkiPublicKey(new Uint8Array())).toThrow();
  });
});

describe('key generator options', () => {
  it('normalises defaults and invalid values', () => {
    expect(normalizeKeyOptions(undefined)).toEqual(DEFAULT_KEY_OPTIONS);
    expect(normalizeKeyOptions({ algorithm: 'ed25519', rsaModulusLength: 1 as never, ecCurve: 'P-521' as never })).toMatchObject({
      algorithm: 'ed25519',
      rsaModulusLength: 2048,
      ecCurve: 'P-256',
    });
    expect(isKeyAlgorithm('rsa')).toBe(true);
    expect(isKeyAlgorithm('dsa')).toBe(false);
    expect(normalizeSshComment('  ada   lovelace  ')).toBe('ada lovelace');
    expect(normalizeSshComment('x'.repeat(200))).toHaveLength(100);
  });

  it('validates options and derives filenames and labels', () => {
    expect(validateKeyOptions(DEFAULT_KEY_OPTIONS)).toBeNull();
    expect(validateKeyOptions({ ...DEFAULT_KEY_OPTIONS, rsaModulusLength: 1024 as never })).toContain('2048');
    expect(validateKeyOptions({ ...DEFAULT_KEY_OPTIONS, ecCurve: 'P-521' as never, algorithm: 'ecdsa' })).toContain('P-256');

    expect(keyFileNames({ ...DEFAULT_KEY_OPTIONS, algorithm: 'rsa', rsaModulusLength: 3072 })).toEqual({
      privatePem: 'rsa-3072-private-key.pem',
      publicPem: 'rsa-3072-public-key.pem',
      publicSsh: 'id_rsa.pub',
    });
    expect(keyFileNames({ ...DEFAULT_KEY_OPTIONS, algorithm: 'ecdsa', ecCurve: 'P-384' }).publicSsh).toBe('id_ecdsa.pub');
    expect(keyFileNames({ ...DEFAULT_KEY_OPTIONS, algorithm: 'ed25519' })).toEqual({
      privatePem: 'ed25519-private-key.pem',
      publicPem: 'ed25519-public-key.pem',
      publicSsh: 'id_ed25519.pub',
    });

    expect(algorithmLabel({ ...DEFAULT_KEY_OPTIONS, rsaModulusLength: 4096, rsaHash: 'SHA-512' })).toBe('RSA 4096 · SHA-512 · RSASSA-PKCS1-v1_5');
    expect(algorithmLabel({ ...DEFAULT_KEY_OPTIONS, algorithm: 'ecdsa', ecCurve: 'P-384' })).toBe('ECDSA P-384 · SHA-384');
    expect(algorithmLabel({ ...DEFAULT_KEY_OPTIONS, algorithm: 'ed25519' })).toBe('Ed25519');
    expect(sshKeyType({ ...DEFAULT_KEY_OPTIONS, algorithm: 'ecdsa', ecCurve: 'P-384' })).toBe('ecdsa-sha2-nistp384');
  });

  it('reports Web Crypto availability as a clear error when unsupported', async () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
    Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true });
    try {
      await expect(generateKeyPair({ ...DEFAULT_KEY_OPTIONS, algorithm: 'ecdsa' })).rejects.toThrow('Web Crypto is unavailable');
    } finally {
      if (original) Object.defineProperty(globalThis, 'crypto', original);
    }
  });
});
