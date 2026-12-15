import { describe, expect, it } from 'vitest';
import { generateIds, nanoid, NANOID_ALPHABETS, ulid, ulidTimestamp, uuidV4, uuidV7, type BytesSource } from './logic';

function fixedBytes(fill = 0xab): BytesSource {
  return (length) => new Uint8Array(length).fill(fill);
}

function sequenceBytes(): BytesSource {
  let next = 0;
  return (length) => Uint8Array.from({ length }, () => (next += 17) & 0xff);
}

describe('ID generator logic', () => {
  it('creates RFC 4122 version 4 UUIDs', () => {
    const id = uuidV4(fixedBytes(0xff));
    expect(id).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff');
    expect(uuidV4()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('creates sortable UUID v7 values with the embedded timestamp', () => {
    const timestamp = 1_700_000_000_000;
    const a = uuidV7(timestamp, fixedBytes(0x11));
    const b = uuidV7(timestamp + 1000, fixedBytes(0x11));
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(a < b).toBe(true);
    expect(a.slice(0, 8)).toBe('018bcfe5');
  });

  it('creates Crockford Base32 ULIDs that decode back to the timestamp', () => {
    const timestamp = 1_700_000_000_000;
    const id = ulid(timestamp, fixedBytes(0xff));
    expect(id).toHaveLength(26);
    expect(id).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
    expect(ulidTimestamp(id)).toBe(timestamp);
    expect(ulidTimestamp('not-a-ulid')).toBeNull();
    expect(ulid(timestamp + 1, fixedBytes(0x01)) > id).toBe(true);
  });

  it('creates NanoIDs with a chosen alphabet and rejects bad settings', () => {
    const id = nanoid(12, NANOID_ALPHABETS.hex!.chars, sequenceBytes());
    expect(id).toHaveLength(12);
    expect(id).toMatch(/^[0-9a-f]{12}$/);
    expect(nanoid()).toHaveLength(21);
    expect(() => nanoid(0)).toThrow();
    expect(() => nanoid(10, 'a')).toThrow();
    expect(() => nanoid(10, 'aa')).toThrow();
  });

  it('generates a bounded, deterministic batch', () => {
    const options = { kind: 'uuid4' as const, count: 5, nanoidSize: 21, nanoidAlphabet: NANOID_ALPHABETS.urlsafe!.chars, timestamp: 1_700_000_000_000 };
    const first = generateIds(options, sequenceBytes());
    const second = generateIds(options, sequenceBytes());
    expect(first).toHaveLength(5);
    expect(first).toEqual(second);
    expect(new Set(first).size).toBeGreaterThan(1);
    expect(generateIds({ ...options, kind: 'ulid', count: 500 }, fixedBytes())).toHaveLength(100);
    expect(generateIds({ ...options, kind: 'nanoid', count: 3 }, fixedBytes(0x00))).toEqual([
      'u'.repeat(21),
      'u'.repeat(21),
      'u'.repeat(21),
    ]);
  });
});
