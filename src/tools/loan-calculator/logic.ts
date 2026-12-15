export const PAYMENT_FREQUENCIES = ['monthly', 'biweekly', 'weekly'] as const;
export type PaymentFrequency = (typeof PAYMENT_FREQUENCIES)[number];

export const PERIODS_PER_YEAR: Record<PaymentFrequency, number> = {
  monthly: 12,
  biweekly: 26,
  weekly: 52,
};

export const FREQUENCY_LABELS: Record<PaymentFrequency, string> = {
  monthly: 'Monthly',
  biweekly: 'Every 2 weeks',
  weekly: 'Weekly',
};

export const TERM_UNITS = ['years', 'months'] as const;
export type TermUnit = (typeof TERM_UNITS)[number];

export const COMPOUND_FREQUENCIES = ['monthly', 'annual'] as const;
export type CompoundFrequency = (typeof COMPOUND_FREQUENCIES)[number];

export const COMPOUND_FREQUENCY_LABELS: Record<CompoundFrequency, string> = {
  monthly: 'Monthly',
  annual: 'Annually',
};

export const MAX_ANNUAL_RATE_PERCENT = 100;
export const MAX_TERM_MONTHS = 600;
export const MAX_SCHEDULE_PAYMENTS = 3000;
export const MAX_COMPOUND_YEARS = 100;

export function parseAmountInput(input: string): number {
  const trimmed = input.trim().replace(/\s+/g, '');
  if (!trimmed) return Number.NaN;
  let normalized = trimmed;
  if (/^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(normalized)) {
    normalized = normalized.replace(/,/g, '');
  } else {
    normalized = normalized.replace(',', '.');
  }
  return Number(normalized);
}

export function formatAmount(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const safe = Math.abs(value) < 0.005 ? 0 : value;
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function formatTerm(months: number): string {
  if (!Number.isFinite(months) || months < 0) return '—';
  const total = Math.round(months);
  const years = Math.floor(total / 12);
  const remaining = total % 12;
  if (years > 0 && remaining > 0) return `${years} yr ${remaining} mo`;
  if (years > 0) return `${years} yr`;
  return `${remaining} mo`;
}

/* -------------------------------------------------------------------------- */
/* Loan amortization                                                          */
/* -------------------------------------------------------------------------- */

export type LoanInput = {
  principal: number;
  annualRatePercent: number;
  termValue: number;
  termUnit: TermUnit;
  frequency: PaymentFrequency;
  extraPayment?: number;
};

export type LoanScheduleEntry = {
  period: number;
  payment: number;
  principalPaid: number;
  interestPaid: number;
  extraPaid: number;
  balance: number;
};

export type YearlyLoanSummary = {
  year: number;
  principalPaid: number;
  interestPaid: number;
  endingBalance: number;
};

export type LoanResult =
  | {
      ok: true;
      periodicPayment: number;
      periodicRate: number;
      periodsPerYear: number;
      scheduledPayments: number;
      actualPayments: number;
      payoffMonths: number;
      totalInterest: number;
      totalPaid: number;
      schedule: LoanScheduleEntry[];
      yearly: YearlyLoanSummary[];
    }
  | { ok: false; error: string };

export function groupLoanScheduleByYear(
  schedule: LoanScheduleEntry[],
  periodsPerYear: number,
): YearlyLoanSummary[] {
  const years = new Map<number, YearlyLoanSummary>();
  for (const entry of schedule) {
    const year = Math.ceil(entry.period / periodsPerYear);
    const current = years.get(year) ?? {
      year,
      principalPaid: 0,
      interestPaid: 0,
      endingBalance: entry.balance,
    };
    current.principalPaid += entry.principalPaid;
    current.interestPaid += entry.interestPaid;
    current.endingBalance = entry.balance;
    years.set(year, current);
  }
  return [...years.values()].sort((a, b) => a.year - b.year);
}

export function calculateLoan(input: LoanInput): LoanResult {
  const { principal, annualRatePercent, termValue, termUnit, frequency } = input;
  const extraPayment = input.extraPayment ?? 0;

  if (!Number.isFinite(principal) || principal < 0) {
    return { ok: false, error: 'Enter a loan amount of zero or more.' };
  }
  if (!Number.isFinite(annualRatePercent) || annualRatePercent < 0) {
    return { ok: false, error: 'Enter an annual interest rate of zero or more.' };
  }
  if (annualRatePercent > MAX_ANNUAL_RATE_PERCENT) {
    return {
      ok: false,
      error: `Enter an annual interest rate of ${MAX_ANNUAL_RATE_PERCENT}% or less.`,
    };
  }
  if (!Number.isFinite(termValue) || termValue <= 0) {
    return { ok: false, error: 'Enter a loan term greater than zero.' };
  }
  const rawMonths = termUnit === 'years' ? termValue * 12 : termValue;
  const termMonths = Math.round(rawMonths);
  if (!Number.isFinite(termMonths) || termMonths < 1) {
    return { ok: false, error: 'The loan term must be at least one month.' };
  }
  if (termMonths > MAX_TERM_MONTHS) {
    return {
      ok: false,
      error: `The loan term must be ${MAX_TERM_MONTHS / 12} years (${MAX_TERM_MONTHS} months) or less.`,
    };
  }
  const periodsPerYear = PERIODS_PER_YEAR[frequency];
  if (!periodsPerYear) {
    return { ok: false, error: 'Choose a payment frequency.' };
  }
  if (!Number.isFinite(extraPayment) || extraPayment < 0) {
    return { ok: false, error: 'Enter an extra payment of zero or more.' };
  }

  const scheduledPayments = Math.max(1, Math.round((termMonths * periodsPerYear) / 12));
  if (scheduledPayments > MAX_SCHEDULE_PAYMENTS) {
    return { ok: false, error: 'That term would create too many payments to schedule.' };
  }

  const monthlyRate = annualRatePercent / 100 / 12;
  const periodicRate =
    monthlyRate === 0 ? 0 : Math.pow(1 + monthlyRate, 12 / periodsPerYear) - 1;
  const periodicPayment =
    principal === 0
      ? 0
      : periodicRate === 0
        ? principal / scheduledPayments
        : (principal * periodicRate) / (1 - Math.pow(1 + periodicRate, -scheduledPayments));

  const schedule: LoanScheduleEntry[] = [];
  let balance = principal;
  let period = 0;
  while (balance > 0 && period < scheduledPayments) {
    period += 1;
    const interestPaid = balance * periodicRate;
    const available = balance + interestPaid;
    const regularPayment = Math.min(periodicPayment, available);
    if (balance > 0 && regularPayment <= 0) break;
    const extraPaid = Math.min(extraPayment, Math.max(0, available - regularPayment));
    let payment = regularPayment + extraPaid;
    let principalPaid = payment - interestPaid;
    let nextBalance = Math.max(0, available - payment);
    if (nextBalance < 0.005) {
      const residual = nextBalance;
      if (residual > 0) {
        payment += residual;
        principalPaid += residual;
      }
      nextBalance = 0;
    }
    schedule.push({
      period,
      payment,
      principalPaid,
      interestPaid,
      extraPaid,
      balance: nextBalance,
    });
    balance = nextBalance;
  }

  const totalInterest = schedule.reduce((sum, entry) => sum + entry.interestPaid, 0);
  const totalPaid = schedule.reduce((sum, entry) => sum + entry.payment, 0);
  const actualPayments = schedule.length;

  return {
    ok: true,
    periodicPayment,
    periodicRate,
    periodsPerYear,
    scheduledPayments,
    actualPayments,
    payoffMonths: (actualPayments * 12) / periodsPerYear,
    totalInterest,
    totalPaid,
    schedule,
    yearly: groupLoanScheduleByYear(schedule, periodsPerYear),
  };
}

export function loanScheduleToCsv(schedule: LoanScheduleEntry[]): string {
  const header = 'Payment,Payment amount,Principal,Interest,Extra,Balance';
  const rows = schedule.map((entry) =>
    [
      entry.period,
      entry.payment.toFixed(2),
      entry.principalPaid.toFixed(2),
      entry.interestPaid.toFixed(2),
      entry.extraPaid.toFixed(2),
      entry.balance.toFixed(2),
    ].join(','),
  );
  return [header, ...rows].join('\n');
}

/* -------------------------------------------------------------------------- */
/* Compound interest                                                          */
/* -------------------------------------------------------------------------- */

export type CompoundInput = {
  principal: number;
  monthlyContribution: number;
  annualRatePercent: number;
  years: number;
  frequency: CompoundFrequency;
};

export type CompoundResult =
  | {
      ok: true;
      futureValue: number;
      totalContributions: number;
      interestEarned: number;
      months: number;
      years: number;
    }
  | { ok: false; error: string };

export function calculateCompoundInterest(input: CompoundInput): CompoundResult {
  const { principal, monthlyContribution, annualRatePercent, years, frequency } = input;

  if (!Number.isFinite(principal) || principal < 0) {
    return { ok: false, error: 'Enter an initial amount of zero or more.' };
  }
  if (!Number.isFinite(monthlyContribution) || monthlyContribution < 0) {
    return { ok: false, error: 'Enter a monthly contribution of zero or more.' };
  }
  if (principal === 0 && monthlyContribution === 0) {
    return { ok: false, error: 'Enter an initial amount or a monthly contribution greater than zero.' };
  }
  if (!Number.isFinite(annualRatePercent) || annualRatePercent < 0) {
    return { ok: false, error: 'Enter an annual interest rate of zero or more.' };
  }
  if (annualRatePercent > MAX_ANNUAL_RATE_PERCENT) {
    return {
      ok: false,
      error: `Enter an annual interest rate of ${MAX_ANNUAL_RATE_PERCENT}% or less.`,
    };
  }
  if (!Number.isFinite(years) || years <= 0) {
    return { ok: false, error: 'Enter a number of years greater than zero.' };
  }
  const months = Math.round(years * 12);
  if (!Number.isFinite(months) || months < 1) {
    return { ok: false, error: 'The term must be at least one month.' };
  }
  if (months > MAX_COMPOUND_YEARS * 12) {
    return { ok: false, error: `The term must be ${MAX_COMPOUND_YEARS} years or less.` };
  }
  if (frequency !== 'monthly' && frequency !== 'annual') {
    return { ok: false, error: 'Choose a compounding frequency.' };
  }

  const totalContributions = principal + monthlyContribution * months;
  const rate = annualRatePercent / 100;
  let futureValue: number;

  if (rate === 0) {
    futureValue = totalContributions;
  } else {
    const periodsPerYear = frequency === 'monthly' ? 12 : 1;
    const growth = (elapsedYears: number) =>
      Math.pow(1 + rate / periodsPerYear, periodsPerYear * elapsedYears);
    const actualYears = months / 12;
    futureValue = principal * growth(actualYears);
    for (let month = 1; month <= months; month += 1) {
      const elapsedYears = (months - month) / 12;
      futureValue += monthlyContribution * growth(elapsedYears);
    }
  }

  return {
    ok: true,
    futureValue,
    totalContributions,
    interestEarned: futureValue - totalContributions,
    months,
    years: months / 12,
  };
}
