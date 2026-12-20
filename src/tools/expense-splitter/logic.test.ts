import { describe, expect, it } from 'vitest';
import { minimiseTransfers, settle, splitEvenly, summaryText, toCents, type Expense } from './logic';

const exp = (amountCents: number, paidBy: number, splitAmong: number[] = [], description = ''): Expense => ({ description, amountCents, paidBy, splitAmong });

describe('expense splitter', () => {
  it('parses money to integer cents', () => {
    expect(toCents('12')).toBe(1200);
    expect(toCents('12.5')).toBe(1250);
    expect(toCents('12,50')).toBe(1250);
    expect(toCents('1,234.56')).toBe(123456);
    expect(toCents('.99')).toBe(99);
    expect(toCents('0.1')).toBe(10);
    expect(toCents('12.345')).toBeNull();
    expect(toCents('-5')).toBeNull();
    expect(toCents('')).toBeNull();
    expect(toCents('abc')).toBeNull();
  });

  it('splits with leftover cents so parts add up exactly', () => {
    expect(splitEvenly(1000, 3)).toEqual([334, 333, 333]);
    expect(splitEvenly(2, 3)).toEqual([1, 1, 0]);
    expect(splitEvenly(100, 0)).toEqual([]);
  });

  it('settles a simple trip', () => {
    // A paid 90 for everyone; B paid 30 for everyone. Each share is 40.
    const result = settle(3, [exp(9000, 0), exp(3000, 1)]);
    if (!result.ok) throw new Error(result.error);
    expect(result.totalCents).toBe(12000);
    expect(result.balances.map((b) => b.netCents)).toEqual([5000, -1000, -4000]);
    expect(result.transfers).toEqual([
      { from: 2, to: 0, amountCents: 4000 },
      { from: 1, to: 0, amountCents: 1000 },
    ]);
  });

  it('respects partial splits', () => {
    // Dinner 60 paid by A shared only by A and B; taxi 30 paid by C for all.
    const result = settle(3, [exp(6000, 0, [0, 1]), exp(3000, 2)]);
    if (!result.ok) throw new Error(result.error);
    expect(result.balances.map((b) => b.shareCents)).toEqual([4000, 4000, 1000]);
    expect(result.balances.map((b) => b.netCents)).toEqual([2000, -4000, 2000]);
    expect(result.transfers).toHaveLength(2);
    expect(result.transfers.reduce((sum, t) => sum + t.amountCents, 0)).toBe(4000);
  });

  it('always balances to zero, even with awkward cents', () => {
    const result = settle(3, [exp(1000, 0), exp(1000, 1), exp(1, 2), exp(997, 0, [1, 2])]);
    if (!result.ok) throw new Error(result.error);
    expect(result.balances.reduce((sum, b) => sum + b.netCents, 0)).toBe(0);
    const net = result.balances.map((b) => b.netCents);
    for (const t of result.transfers) {
      net[t.from]! += t.amountCents;
      net[t.to]! -= t.amountCents;
    }
    expect(net).toEqual([0, 0, 0]);
  });

  it('uses at most n − 1 transfers', () => {
    const balances = [500, 300, -200, -200, -400].map((netCents, person) => ({ person, paidCents: 0, shareCents: 0, netCents }));
    expect(minimiseTransfers(balances).length).toBeLessThanOrEqual(4);
  });

  it('reports a settled group and validates input', () => {
    const result = settle(2, [exp(1000, 0, [0]), exp(500, 1, [1])]);
    if (!result.ok) throw new Error(result.error);
    expect(result.transfers).toEqual([]);
    expect(summaryText(['Ana', 'Ben'], result)).toContain('Everyone is settled up.');
    expect(settle(1, []).ok).toBe(false);
    expect(settle(2, [exp(100, 5)])).toMatchObject({ ok: false, error: 'Expense 1: choose who paid.' });
    expect(settle(2, [exp(100, 0, [3], 'Taxi')])).toMatchObject({ ok: false, error: expect.stringContaining('Taxi') });
  });

  it('writes a chat-friendly summary', () => {
    const result = settle(2, [exp(2000, 0)]);
    if (!result.ok) throw new Error(result.error);
    expect(summaryText(['Ana', 'Ben'], result)).toBe('Total spent: $20.00\n\nTo settle up:\n• Ben pays Ana $10.00');
  });
});

describe('expense splitter storage', () => {
  it('accepts valid state and drops broken entries', async () => {
    const { sanitizeState } = await import('./logic');
    const state = sanitizeState({
      version: 1,
      currency: 'EUR',
      people: [{ id: 1, name: 'Ana' }, { id: 2, name: 'Ben' }, { id: 'x', name: 'Bad' }],
      expenses: [
        { id: 1, description: 'Hotel', amount: '120', paidBy: 1, splitAmong: [1, 2, 99] },
        { id: 2, description: 'Ghost', amount: '5', paidBy: 42, splitAmong: [] },
        { id: 3, description: 3, amount: '5', paidBy: 1, splitAmong: [] },
      ],
    });
    expect(state).toEqual({
      version: 1,
      currency: 'EUR',
      people: [{ id: 1, name: 'Ana' }, { id: 2, name: 'Ben' }],
      expenses: [{ id: 1, description: 'Hotel', amount: '120', paidBy: 1, splitAmong: [1, 2] }],
    });
    expect(sanitizeState({ version: 2 })).toBeNull();
    expect(sanitizeState(null)).toBeNull();
    expect(sanitizeState({ version: 1, people: [{ id: 1, name: 'A' }, { id: 1, name: 'B' }], expenses: [] })).toBeNull();
    expect(sanitizeState({ version: 1, currency: 'nope', people: [], expenses: [] })?.currency).toBe('USD');
  });

  it('maps ids to indexes and flags unreadable amounts', async () => {
    const { toSettleInput } = await import('./logic');
    const result = toSettleInput({
      people: [{ id: 7, name: 'Ana' }, { id: 3, name: 'Ben' }],
      expenses: [
        { id: 1, description: 'Food', amount: '10', paidBy: 3, splitAmong: [7] },
        { id: 2, description: 'Bad', amount: 'ten', paidBy: 7, splitAmong: [] },
      ],
    });
    expect(result.invalid).toEqual([2]);
    expect(result.expenses).toEqual([{ description: 'Food', amountCents: 1000, paidBy: 1, splitAmong: [0] }]);
  });
});
