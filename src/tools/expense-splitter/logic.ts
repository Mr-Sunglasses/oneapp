export type Expense = {
  description: string;
  /** Amount in minor units (cents). */
  amountCents: number;
  /** Index into the people list. */
  paidBy: number;
  /** Indexes of people sharing this expense; empty means everyone. */
  splitAmong: number[];
};

export type Balance = { person: number; paidCents: number; shareCents: number; netCents: number };
export type Transfer = { from: number; to: number; amountCents: number };

export type SettleResult =
  | { ok: true; balances: Balance[]; transfers: Transfer[]; totalCents: number }
  | { ok: false; error: string };

/** Parse a money string to integer cents. Accepts "12", "12.5", "12,50", "1,234.56". */
export function toCents(input: string): number | null {
  const trimmed = input.trim().replace(/[\s\u00a0]/g, '');
  if (!trimmed) return null;
  const commaCount = (trimmed.match(/,/g) ?? []).length;
  const cleaned = commaCount === 1 && !trimmed.includes('.') && /,\d{1,2}$/.test(trimmed) ? trimmed.replace(',', '.') : trimmed.replace(/,/g, '');
  if (!/^(\d+)(\.\d{0,2})?$/.test(cleaned) && !/^\.\d{1,2}$/.test(cleaned)) return null;
  const [whole = '0', fraction = ''] = cleaned.split('.');
  const cents = Number(whole || '0') * 100 + Number(fraction.padEnd(2, '0') || '0');
  return Number.isSafeInteger(cents) ? cents : null;
}

/**
 * Split `amountCents` across `count` shares. Leftover cents go one each to the
 * first shares, so the parts always add up exactly to the amount.
 */
export function splitEvenly(amountCents: number, count: number): number[] {
  if (count <= 0) return [];
  const base = Math.floor(amountCents / count);
  const remainder = amountCents - base * count;
  return Array.from({ length: count }, (_, i) => base + (i < remainder ? 1 : 0));
}

/**
 * Greedy settle-up: repeatedly match the person owed the most with the person
 * who owes the most. Produces at most n − 1 payments and is what people expect
 * from apps like this (exact minimisation is NP-hard and rarely differs).
 */
export function minimiseTransfers(balances: Balance[]): Transfer[] {
  const creditors = balances.filter((b) => b.netCents > 0).map((b) => ({ person: b.person, left: b.netCents }));
  const debtors = balances.filter((b) => b.netCents < 0).map((b) => ({ person: b.person, left: -b.netCents }));
  const transfers: Transfer[] = [];
  const byLargest = (a: { left: number; person: number }, b: { left: number; person: number }) => b.left - a.left || a.person - b.person;
  while (creditors.length > 0 && debtors.length > 0) {
    creditors.sort(byLargest);
    debtors.sort(byLargest);
    const creditor = creditors[0]!;
    const debtor = debtors[0]!;
    const amount = Math.min(creditor.left, debtor.left);
    transfers.push({ from: debtor.person, to: creditor.person, amountCents: amount });
    creditor.left -= amount;
    debtor.left -= amount;
    if (creditor.left === 0) creditors.shift();
    if (debtor.left === 0) debtors.shift();
  }
  return transfers;
}

export function settle(peopleCount: number, expenses: Expense[]): SettleResult {
  if (peopleCount < 2) return { ok: false, error: 'Add at least two people.' };
  const paid = new Array<number>(peopleCount).fill(0);
  const share = new Array<number>(peopleCount).fill(0);
  let total = 0;
  for (const [i, expense] of expenses.entries()) {
    const name = expense.description.trim() || `Expense ${i + 1}`;
    if (!Number.isSafeInteger(expense.amountCents) || expense.amountCents < 0) return { ok: false, error: `${name}: enter a valid amount.` };
    if (!Number.isInteger(expense.paidBy) || expense.paidBy < 0 || expense.paidBy >= peopleCount) return { ok: false, error: `${name}: choose who paid.` };
    const among = expense.splitAmong.length > 0 ? [...new Set(expense.splitAmong)].sort((a, b) => a - b) : [...Array(peopleCount).keys()];
    if (among.some((p) => !Number.isInteger(p) || p < 0 || p >= peopleCount)) return { ok: false, error: `${name}: the split includes someone who is not in the group.` };
    paid[expense.paidBy]! += expense.amountCents;
    total += expense.amountCents;
    // Rotate who absorbs leftover cents so repeated small expenses stay fair.
    const parts = splitEvenly(expense.amountCents, among.length);
    const offset = i % among.length;
    among.forEach((person, j) => {
      share[person]! += parts[(j - offset + among.length) % among.length]!;
    });
  }
  const balances: Balance[] = paid.map((paidCents, person) => ({ person, paidCents, shareCents: share[person]!, netCents: paidCents - share[person]! }));
  return { ok: true, balances, transfers: minimiseTransfers(balances), totalCents: total };
}

export function formatCents(cents: number, currency = 'USD'): string {
  const value = cents / 100;
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(value);
  } catch {
    return value.toFixed(2);
  }
}

/** Plain-text settle-up summary for copying into a group chat. */
export function summaryText(names: string[], result: Extract<SettleResult, { ok: true }>, currency = 'USD'): string {
  const lines = [`Total spent: ${formatCents(result.totalCents, currency)}`, ''];
  if (result.transfers.length === 0) lines.push('Everyone is settled up.');
  else {
    lines.push('To settle up:');
    for (const t of result.transfers) lines.push(`• ${names[t.from]} pays ${names[t.to]} ${formatCents(t.amountCents, currency)}`);
  }
  return lines.join('\n');
}

// ---- Local, on-device persistence (same pattern as the scratchpad) ----

export const STORAGE_KEY = 'oneapp:v1:expense-splitter';
export const MAX_PEOPLE = 20;
export const MAX_EXPENSES = 200;

export type StoredPerson = { id: number; name: string };
export type StoredExpense = { id: number; description: string; amount: string; paidBy: number; splitAmong: number[] };
export type StoredState = { version: 1; currency: string; people: StoredPerson[]; expenses: StoredExpense[] };

const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const isId = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

/** Validate state read back from localStorage; anything malformed is dropped. */
export function sanitizeState(input: unknown): StoredState | null {
  if (!isRecord(input) || input.version !== 1) return null;
  const currency = typeof input.currency === 'string' && /^[A-Z]{3}$/.test(input.currency) ? input.currency : 'USD';
  const people = (Array.isArray(input.people) ? input.people : [])
    .filter((p): p is StoredPerson => isRecord(p) && isId(p.id) && typeof p.name === 'string')
    .slice(0, MAX_PEOPLE)
    .map((p) => ({ id: p.id, name: p.name.slice(0, 60) }));
  const ids = new Set(people.map((p) => p.id));
  if (ids.size !== people.length) return null;
  const expenses = (Array.isArray(input.expenses) ? input.expenses : [])
    .filter((e): e is StoredExpense => isRecord(e) && isId(e.id) && typeof e.description === 'string' && typeof e.amount === 'string' && isId(e.paidBy) && Array.isArray(e.splitAmong))
    .filter((e) => ids.has(e.paidBy))
    .slice(0, MAX_EXPENSES)
    .map((e) => ({
      id: e.id,
      description: e.description.slice(0, 120),
      amount: e.amount.slice(0, 20),
      paidBy: e.paidBy,
      splitAmong: e.splitAmong.filter((id): id is number => isId(id) && ids.has(id)),
    }));
  return { version: 1, currency, people, expenses };
}

/** Map stored, id-based state onto the index-based settle() input. */
export function toSettleInput(state: Pick<StoredState, 'people' | 'expenses'>): { expenses: Expense[]; invalid: number[] } {
  const index = new Map(state.people.map((p, i) => [p.id, i]));
  const invalid: number[] = [];
  const expenses: Expense[] = [];
  for (const e of state.expenses) {
    const cents = toCents(e.amount);
    if (cents === null) {
      invalid.push(e.id);
      continue;
    }
    expenses.push({
      description: e.description,
      amountCents: cents,
      paidBy: index.get(e.paidBy) ?? -1,
      splitAmong: e.splitAmong.map((id) => index.get(id)).filter((i): i is number => i !== undefined),
    });
  }
  return { expenses, invalid };
}
