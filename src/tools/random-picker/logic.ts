export type ByteSource = (length: number) => Uint8Array;
const secure: ByteSource = (length) => crypto.getRandomValues(new Uint8Array(length));

export function randomInt(min: number, max: number, random: ByteSource = secure): number {
  if (!Number.isFinite(min) || !Number.isFinite(max)) throw new Error('Enter valid numbers.');
  const low = Math.ceil(Math.min(min, max));
  const high = Math.floor(Math.max(min, max));
  if (high < low) throw new Error('The range contains no integers. Widen it.');
  const span = high - low + 1;
  if (span > 0x100000000) throw new Error('Range is too large.');
  const limit = Math.floor(0x100000000 / span) * span;
  for (let attempt = 0; attempt < 1000; attempt += 1) {
    const bytes = random(4);
    const value = ((bytes[0]! << 24) | (bytes[1]! << 16) | (bytes[2]! << 8) | bytes[3]!) >>> 0;
    if (value < limit) return low + (value % span);
  }
  throw new Error('Random source failed.');
}

export function parseCountInput(input: string): number | null {
  const trimmed = input.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return Number.isSafeInteger(value) ? value : null;
}

export function rollDice(sides: number, count: number, random: ByteSource = secure): number[] {
  if (!Number.isInteger(sides) || sides < 2 || sides > 1000) throw new Error('Dice need between 2 and 1000 sides.');
  const n = Math.max(1, Math.min(50, Math.round(count)));
  return Array.from({ length: n }, () => randomInt(1, sides, random));
}

export function flipCoins(count: number, random: ByteSource = secure): Array<'Heads' | 'Tails'> {
  const n = Math.max(1, Math.min(100, Math.round(count)));
  return Array.from({ length: n }, () => (randomInt(0, 1, random) === 0 ? 'Heads' : 'Tails'));
}

export function pickFromList(input: string, random: ByteSource = secure): { winner: string; count: number } {
  const items = input.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (items.length === 0) throw new Error('Enter at least one item, one per line.');
  return { winner: items[randomInt(0, items.length - 1, random)]!, count: items.length };
}
