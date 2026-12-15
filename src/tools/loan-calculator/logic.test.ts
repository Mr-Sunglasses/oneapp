import { describe, expect, it } from 'vitest';
import {
  calculateCompoundInterest,
  calculateLoan,
  formatAmount,
  formatTerm,
  groupLoanScheduleByYear,
  loanScheduleToCsv,
  parseAmountInput,
  type LoanResult,
} from './logic';

function expectLoanOk(result: LoanResult) {
  if (!result.ok) throw new Error(result.error);
  return result;
}

describe('number and amount formatting', () => {
  it('parses plain, decimal comma and grouped amounts', () => {
    expect(parseAmountInput('300000')).toBe(300000);
    expect(parseAmountInput(' 300,000 ')).toBe(300000);
    expect(parseAmountInput('1,234.56')).toBe(1234.56);
    expect(parseAmountInput('12,5')).toBe(12.5);
    expect(parseAmountInput('-500')).toBe(-500);
    expect(parseAmountInput('')).toBeNaN();
    expect(parseAmountInput('abc')).toBeNaN();
  });

  it('formats amounts with two decimals and no currency symbol', () => {
    expect(formatAmount(1798.651575)).toBe('1,798.65');
    expect(formatAmount(0)).toBe('0.00');
    expect(formatAmount(-0.001)).toBe('0.00');
    expect(formatAmount(1234.5)).toBe('1,234.50');
    expect(formatAmount(Number.NaN)).toBe('—');
  });

  it('formats terms in years and months', () => {
    expect(formatTerm(0)).toBe('0 mo');
    expect(formatTerm(8)).toBe('8 mo');
    expect(formatTerm(12)).toBe('1 yr');
    expect(formatTerm(18)).toBe('1 yr 6 mo');
    expect(formatTerm(279)).toBe('23 yr 3 mo');
    expect(formatTerm(360)).toBe('30 yr');
    expect(formatTerm(Number.NaN)).toBe('—');
  });
});

describe('loan amortization', () => {
  it('matches the standard payment for 300,000 at 6% over 30 years', () => {
    const result = expectLoanOk(
      calculateLoan({
        principal: 300000,
        annualRatePercent: 6,
        termValue: 30,
        termUnit: 'years',
        frequency: 'monthly',
      }),
    );
    expect(result.periodicPayment).toBeCloseTo(1798.6516, 3);
    expect(formatAmount(result.periodicPayment)).toBe('1,798.65');
    expect(result.scheduledPayments).toBe(360);
    expect(result.actualPayments).toBe(360);
    expect(result.totalInterest).toBeCloseTo(347514.567, 1);
    expect(formatAmount(result.totalInterest)).toBe('347,514.57');
    expect(formatAmount(result.totalPaid)).toBe('647,514.57');
    expect(result.schedule).toHaveLength(360);
    expect(result.schedule[0]).toMatchObject({ period: 1 });
    expect(result.schedule[0]?.interestPaid).toBeCloseTo(1500, 6);
    expect(result.schedule[359]?.balance).toBe(0);
    expect(result.schedule.reduce((sum, entry) => sum + entry.principalPaid, 0)).toBeCloseTo(300000, 4);
    expect(result.schedule.reduce((sum, entry) => sum + entry.interestPaid, 0)).toBeCloseTo(result.totalInterest, 6);
    expect(result.schedule.reduce((sum, entry) => sum + entry.payment, 0)).toBeCloseTo(result.totalPaid, 6);

    expect(result.yearly).toHaveLength(30);
    expect(result.yearly[0]?.year).toBe(1);
    expect(result.yearly.reduce((sum, year) => sum + year.principalPaid, 0)).toBeCloseTo(300000, 4);
    expect(result.yearly.reduce((sum, year) => sum + year.interestPaid, 0)).toBeCloseTo(result.totalInterest, 6);
    expect(result.yearly[29]?.endingBalance).toBe(0);
  });

  it('handles a 0% interest loan', () => {
    const result = expectLoanOk(
      calculateLoan({
        principal: 12000,
        annualRatePercent: 0,
        termValue: 12,
        termUnit: 'months',
        frequency: 'monthly',
      }),
    );
    expect(result.periodicPayment).toBe(1000);
    expect(result.totalInterest).toBe(0);
    expect(result.totalPaid).toBe(12000);
    expect(result.schedule).toHaveLength(12);
    expect(result.schedule.every((entry) => entry.interestPaid === 0 && entry.principalPaid === 1000)).toBe(true);
    expect(result.schedule[11]?.balance).toBe(0);
  });

  it('shortens the loan with an extra monthly payment', () => {
    const base = expectLoanOk(
      calculateLoan({
        principal: 300000,
        annualRatePercent: 6,
        termValue: 30,
        termUnit: 'years',
        frequency: 'monthly',
      }),
    );
    const extra = expectLoanOk(
      calculateLoan({
        principal: 300000,
        annualRatePercent: 6,
        termValue: 30,
        termUnit: 'years',
        frequency: 'monthly',
        extraPayment: 200,
      }),
    );
    expect(extra.periodicPayment).toBeCloseTo(base.periodicPayment, 6);
    expect(extra.actualPayments).toBe(279);
    expect(extra.scheduledPayments).toBe(360);
    expect(extra.actualPayments).toBeLessThan(base.actualPayments);
    expect(extra.totalInterest).toBeCloseTo(256341.133, 1);
    expect(extra.totalInterest).toBeLessThan(base.totalInterest);
    expect(extra.payoffMonths).toBe(279);
    expect(extra.schedule[extra.schedule.length - 1]?.balance).toBe(0);
    expect(extra.schedule.reduce((sum, entry) => sum + entry.principalPaid, 0)).toBeCloseTo(300000, 4);

    const zeroRateExtra = expectLoanOk(
      calculateLoan({
        principal: 1200,
        annualRatePercent: 0,
        termValue: 12,
        termUnit: 'months',
        frequency: 'monthly',
        extraPayment: 50,
      }),
    );
    expect(zeroRateExtra.actualPayments).toBe(8);
    expect(zeroRateExtra.totalInterest).toBe(0);
    expect(zeroRateExtra.totalPaid).toBe(1200);
    expect(zeroRateExtra.schedule).toHaveLength(8);
  });

  it('supports months terms and biweekly payments', () => {
    const monthly = expectLoanOk(
      calculateLoan({
        principal: 10000,
        annualRatePercent: 12,
        termValue: 12,
        termUnit: 'months',
        frequency: 'monthly',
      }),
    );
    expect(monthly.periodicPayment).toBeCloseTo(888.4879, 3);
    expect(monthly.scheduledPayments).toBe(12);
    expect(monthly.schedule[0]?.interestPaid).toBeCloseTo(100, 6);

    const oneMonth = expectLoanOk(
      calculateLoan({
        principal: 1000,
        annualRatePercent: 12,
        termValue: 1,
        termUnit: 'months',
        frequency: 'monthly',
      }),
    );
    expect(oneMonth.scheduledPayments).toBe(1);
    expect(oneMonth.periodicPayment).toBeCloseTo(1010, 6);
    expect(oneMonth.totalInterest).toBeCloseTo(10, 6);

    const biweekly = expectLoanOk(
      calculateLoan({
        principal: 300000,
        annualRatePercent: 6,
        termValue: 30,
        termUnit: 'years',
        frequency: 'biweekly',
      }),
    );
    expect(biweekly.periodsPerYear).toBe(26);
    expect(biweekly.scheduledPayments).toBe(780);
    expect(biweekly.periodicPayment).toBeCloseTo(829.0322, 3);
    expect(biweekly.payoffMonths).toBeCloseTo(360, 6);
    expect(biweekly.totalInterest).toBeCloseTo(346645.14, 1);
  });

  it('handles a zero principal without producing payments', () => {
    const result = expectLoanOk(
      calculateLoan({
        principal: 0,
        annualRatePercent: 6,
        termValue: 5,
        termUnit: 'years',
        frequency: 'monthly',
      }),
    );
    expect(result.periodicPayment).toBe(0);
    expect(result.actualPayments).toBe(0);
    expect(result.totalPaid).toBe(0);
    expect(result.totalInterest).toBe(0);
    expect(result.schedule).toEqual([]);
    expect(result.yearly).toEqual([]);
  });

  it('rejects invalid loan inputs', () => {
    const base = {
      principal: 10000,
      annualRatePercent: 5,
      termValue: 5,
      termUnit: 'years' as const,
      frequency: 'monthly' as const,
    };
    expect(calculateLoan({ ...base, principal: -1 }).ok).toBe(false);
    expect(calculateLoan({ ...base, principal: Number.NaN }).ok).toBe(false);
    expect(calculateLoan({ ...base, annualRatePercent: -0.1 }).ok).toBe(false);
    expect(calculateLoan({ ...base, annualRatePercent: 101 }).ok).toBe(false);
    expect(calculateLoan({ ...base, termValue: 0 }).ok).toBe(false);
    expect(calculateLoan({ ...base, termValue: 51, termUnit: 'years' }).ok).toBe(false);
    expect(calculateLoan({ ...base, termValue: 601, termUnit: 'months' }).ok).toBe(false);
    expect(calculateLoan({ ...base, extraPayment: -5 }).ok).toBe(false);
  });

  it('exports a full CSV schedule and groups by year', () => {
    const result = expectLoanOk(
      calculateLoan({
        principal: 1200,
        annualRatePercent: 0,
        termValue: 2,
        termUnit: 'years',
        frequency: 'monthly',
      }),
    );
    const csv = loanScheduleToCsv(result.schedule);
    const lines = csv.split('\n');
    expect(lines).toHaveLength(25);
    expect(lines[0]).toBe('Payment,Payment amount,Principal,Interest,Extra,Balance');
    expect(lines[1]).toBe('1,50.00,50.00,0.00,0.00,1150.00');
    expect(lines[24]).toBe('24,50.00,50.00,0.00,0.00,0.00');

    const grouped = groupLoanScheduleByYear(result.schedule, 12);
    expect(grouped).toHaveLength(2);
    expect(grouped[0]).toMatchObject({ year: 1, endingBalance: 600 });
    expect(grouped[1]).toMatchObject({ year: 2, endingBalance: 0 });
  });
});

describe('compound interest', () => {
  it('matches known monthly and annual compounding values', () => {
    const monthly = calculateCompoundInterest({
      principal: 1000,
      monthlyContribution: 0,
      annualRatePercent: 5,
      years: 10,
      frequency: 'monthly',
    });
    expect(monthly.ok).toBe(true);
    if (!monthly.ok) return;
    expect(monthly.futureValue).toBeCloseTo(1647.0095, 3);
    expect(monthly.totalContributions).toBe(1000);
    expect(monthly.interestEarned).toBeCloseTo(647.0095, 3);
    expect(monthly.months).toBe(120);

    const annual = calculateCompoundInterest({
      principal: 1000,
      monthlyContribution: 0,
      annualRatePercent: 5,
      years: 10,
      frequency: 'annual',
    });
    expect(annual.ok).toBe(true);
    if (!annual.ok) return;
    expect(annual.futureValue).toBeCloseTo(1628.8946, 3);
    expect(annual.totalContributions).toBe(1000);
  });

  it('includes monthly contributions added at the end of each month', () => {
    const result = calculateCompoundInterest({
      principal: 0,
      monthlyContribution: 200,
      annualRatePercent: 6,
      years: 10,
      frequency: 'monthly',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.futureValue).toBeCloseTo(32775.8694, 3);
    expect(result.totalContributions).toBe(24000);
    expect(result.interestEarned).toBeCloseTo(8775.8694, 3);

    const withInitial = calculateCompoundInterest({
      principal: 10000,
      monthlyContribution: 200,
      annualRatePercent: 6,
      years: 10,
      frequency: 'monthly',
    });
    expect(withInitial.ok).toBe(true);
    if (!withInitial.ok) return;
    expect(withInitial.futureValue).toBeCloseTo(50969.8367, 3);
    expect(withInitial.totalContributions).toBe(34000);
    expect(withInitial.interestEarned).toBeCloseTo(16969.8367, 3);
  });

  it('handles a 0% rate and fractional years', () => {
    const zeroRate = calculateCompoundInterest({
      principal: 1000,
      monthlyContribution: 100,
      annualRatePercent: 0,
      years: 2,
      frequency: 'monthly',
    });
    expect(zeroRate.ok).toBe(true);
    if (!zeroRate.ok) return;
    expect(zeroRate.futureValue).toBe(3400);
    expect(zeroRate.totalContributions).toBe(3400);
    expect(zeroRate.interestEarned).toBe(0);

    const fractional = calculateCompoundInterest({
      principal: 500,
      monthlyContribution: 50,
      annualRatePercent: 4,
      years: 1.5,
      frequency: 'monthly',
    });
    expect(fractional.ok).toBe(true);
    if (!fractional.ok) return;
    expect(fractional.months).toBe(18);
    expect(fractional.totalContributions).toBe(1400);
    expect(fractional.years).toBe(1.5);
    expect(fractional.futureValue).toBeGreaterThan(1400);
  });

  it('rejects invalid compound inputs', () => {
    const base = {
      principal: 1000,
      monthlyContribution: 100,
      annualRatePercent: 5,
      years: 10,
      frequency: 'monthly' as const,
    };
    expect(calculateCompoundInterest({ ...base, principal: -1 }).ok).toBe(false);
    expect(calculateCompoundInterest({ ...base, monthlyContribution: -1 }).ok).toBe(false);
    expect(calculateCompoundInterest({ ...base, principal: 0, monthlyContribution: 0 }).ok).toBe(false);
    expect(calculateCompoundInterest({ ...base, annualRatePercent: -1 }).ok).toBe(false);
    expect(calculateCompoundInterest({ ...base, annualRatePercent: 101 }).ok).toBe(false);
    expect(calculateCompoundInterest({ ...base, years: 0 }).ok).toBe(false);
    expect(calculateCompoundInterest({ ...base, years: 101 }).ok).toBe(false);
    expect(calculateCompoundInterest({ ...base, years: 0.01 }).ok).toBe(false);
  });
});
