import { SavingsAccount, TransactionRecord, TransactionStatus } from '../types';

export type RegisterPeriodType = 'FY' | 'CY';

export interface MonthlyRegisterRow {
  monthKey: string; // 'YYYY-MM'
  monthLabel: string; // e.g. 'Apr 2026'
  openingBalance: number;
  deposits: number;
  withdrawals: number;
  closingBalance: number;
  isSaved: boolean;
  isFuture: boolean;
}

export interface SavingsInterestSummary {
  periodKey: string;
  periodLabel: string;
  rows: MonthlyRegisterRow[];
  totalMonthlyClosingBalances: number;
  annualInterestRate: number;
  calculatedInterest: number;
  alreadyCredited?: NonNullable<SavingsAccount['interestCredits']>[number];
}

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/**
 * Returns the 12 'YYYY-MM' keys for either a Financial Year (Apr–Mar, e.g. startYear=2026 -> Apr 2026..Mar 2027)
 * or a Calendar Year (Jan–Dec, e.g. startYear=2026 -> Jan 2026..Dec 2026).
 */
export function get12MonthKeys(startYear: number, periodType: RegisterPeriodType): string[] {
  const keys: string[] = [];
  if (periodType === 'FY') {
    for (let m = 4; m <= 12; m++) keys.push(`${startYear}-${pad2(m)}`);
    for (let m = 1; m <= 3; m++) keys.push(`${startYear + 1}-${pad2(m)}`);
  } else {
    for (let m = 1; m <= 12; m++) keys.push(`${startYear}-${pad2(m)}`);
  }
  return keys;
}

export function formatMonthKeyLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-');
  const idx = Number(m) - 1;
  return `${MONTH_NAMES[idx] ?? m} ${y}`;
}

export function getPeriodMeta(startYear: number, periodType: RegisterPeriodType): {
  periodKey: string;
  periodLabel: string;
} {
  if (periodType === 'FY') {
    const shortNext = String((startYear + 1) % 100).padStart(2, '0');
    return {
      periodKey: `FY-${startYear}-${shortNext}`,
      periodLabel: `FY ${startYear}–${shortNext} (Apr ${startYear} – Mar ${startYear + 1})`,
    };
  }
  return {
    periodKey: `CY-${startYear}`,
    periodLabel: `Calendar Year ${startYear} (Jan ${startYear} – Dec ${startYear})`,
  };
}

/**
 * Default financial year start year for a given date (Apr–Dec => same year, Jan–Mar => previous year).
 */
export function getDefaultFYStartYear(isoDate = new Date().toISOString().slice(0, 10)): number {
  const [y, m] = isoDate.split('-').map(Number);
  if (!y || !m) return new Date().getFullYear();
  return m >= 4 ? y : y - 1;
}

/**
 * Exact Savings Interest Formula:
 * Interest = (Total of 12 Monthly Closing Balances × Annual Interest Rate ÷ 100 ÷ 365) × 12
 */
export function calculateSavingsRegisterInterest(
  totalMonthlyClosingBalances: number,
  annualInterestRate: number
): number {
  if (totalMonthlyClosingBalances <= 0 || annualInterestRate <= 0) return 0;
  const raw = ((totalMonthlyClosingBalances * annualInterestRate) / 100 / 365) * 12;
  return Math.round(raw * 100) / 100;
}

/**
 * Computes the closing balance at the end of every month from account opening through today
 * (and all transaction months) based on completed transactions on the savings account.
 */
export function computeMonthlyClosingMap(
  account: SavingsAccount,
  allTransactions: TransactionRecord[]
): Record<string, number> {
  const txns = allTransactions
    .filter(
      (t) =>
        t.accountNumber === account.accountNumber &&
        t.status === TransactionStatus.Completed
    )
    .slice()
    .sort((a, b) => a.dateTime.localeCompare(b.dateTime));

  const txnsByMonth = new Map<string, { deposits: number; withdrawals: number }>();
  for (const t of txns) {
    const mk = t.dateTime.slice(0, 7);
    const cur = txnsByMonth.get(mk) ?? { deposits: 0, withdrawals: 0 };
    if (t.direction === 'credit') cur.deposits += t.amount;
    else cur.withdrawals += t.amount;
    txnsByMonth.set(mk, cur);
  }

  const openingMonth = (account.openingDate || account.createdAt).slice(0, 7);
  const currentMonth = new Date().toISOString().slice(0, 7);

  let minMonth = openingMonth;
  let maxMonth = currentMonth;
  for (const mk of txnsByMonth.keys()) {
    if (mk < minMonth) minMonth = mk;
    if (mk > maxMonth) maxMonth = mk;
  }

  const result: Record<string, number> = {};
  let [y, m] = minMonth.split('-').map(Number);
  const [endY, endM] = maxMonth.split('-').map(Number);

  // If account had an initial balance without a matching opening transaction, seed it
  const totalLedgerNet = txns.reduce(
    (sum, t) => sum + (t.direction === 'credit' ? t.amount : -t.amount),
    0
  );
  let running = Math.max(0, Math.round((account.balance - totalLedgerNet) * 100) / 100);

  while (y < endY || (y === endY && m <= endM)) {
    const mk = `${y}-${pad2(m)}`;
    const activity = txnsByMonth.get(mk);
    if (activity) {
      running = Math.round((running + activity.deposits - activity.withdrawals) * 100) / 100;
    }
    result[mk] = Math.max(0, running);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }

  return result;
}

/**
 * Builds the 12-month savings register and interest calculation summary for an account.
 */
export function buildSavingsRegisterSummary(
  account: SavingsAccount,
  allTransactions: TransactionRecord[],
  annualInterestRate: number,
  startYear: number,
  periodType: RegisterPeriodType = 'FY'
): SavingsInterestSummary {
  const { periodKey, periodLabel } = getPeriodMeta(startYear, periodType);
  const monthKeys = get12MonthKeys(startYear, periodType);
  const currentMonthKey = new Date().toISOString().slice(0, 7);
  const openingMonthKey = (account.openingDate || account.createdAt).slice(0, 7);

  const txns = allTransactions.filter(
    (t) =>
      t.accountNumber === account.accountNumber &&
      t.status === TransactionStatus.Completed
  );

  // Aggregate deposits & withdrawals per month
  const byMonth = new Map<string, { deposits: number; withdrawals: number }>();
  for (const t of txns) {
    const mk = t.dateTime.slice(0, 7);
    const entry = byMonth.get(mk) ?? { deposits: 0, withdrawals: 0 };
    if (t.direction === 'credit') entry.deposits += t.amount;
    else entry.withdrawals += t.amount;
    byMonth.set(mk, entry);
  }

  const firstMonthKey = monthKeys[0];
  const totalLedgerNet = txns.reduce(
    (sum, t) => sum + (t.direction === 'credit' ? t.amount : -t.amount),
    0
  );
  const unrecordedSeed = Math.max(
    0,
    Math.round((account.balance - totalLedgerNet) * 100) / 100
  );

  // Balance prior to the 12-month window
  let runningBalance = openingMonthKey < firstMonthKey ? unrecordedSeed : 0;
  for (const t of txns) {
    const mk = t.dateTime.slice(0, 7);
    if (mk < firstMonthKey) {
      runningBalance += t.direction === 'credit' ? t.amount : -t.amount;
    }
  }
  runningBalance = Math.max(0, Math.round(runningBalance * 100) / 100);

  const savedMap = account.monthlyClosingBalances ?? {};
  const rows: MonthlyRegisterRow[] = [];

  for (const mk of monthKeys) {
    const isFuture = mk > currentMonthKey;
    const activity = byMonth.get(mk) ?? { deposits: 0, withdrawals: 0 };
    const isBeforeOpening = mk < openingMonthKey && activity.deposits === 0 && activity.withdrawals === 0;

    if (mk === openingMonthKey && unrecordedSeed > 0 && runningBalance === 0) {
      runningBalance = unrecordedSeed;
    }

    const openingBalance = isBeforeOpening ? 0 : runningBalance;
    let closingBalance = 0;

    if (isFuture) {
      closingBalance = 0;
    } else if (isBeforeOpening) {
      closingBalance = 0;
    } else {
      closingBalance =
        Math.round((openingBalance + activity.deposits - activity.withdrawals) * 100) / 100;
      closingBalance = Math.max(0, closingBalance);
      runningBalance = closingBalance;
    }

    // Prefer saved closing balance if present for past/current months with no un-synced delta
    const hasSaved = savedMap[mk] !== undefined;
    if (!isFuture && hasSaved && activity.deposits === 0 && activity.withdrawals === 0 && savedMap[mk] !== closingBalance && openingMonthKey <= mk) {
      // Keep ledger-computed running balance authoritative, and mark saved status accurately
    }

    rows.push({
      monthKey: mk,
      monthLabel: formatMonthKeyLabel(mk),
      openingBalance,
      deposits: Math.round(activity.deposits * 100) / 100,
      withdrawals: Math.round(activity.withdrawals * 100) / 100,
      closingBalance,
      isSaved: hasSaved || !isFuture,
      isFuture,
    });
  }

  const totalMonthlyClosingBalances =
    Math.round(rows.reduce((sum, r) => sum + r.closingBalance, 0) * 100) / 100;
  const calculatedInterest = calculateSavingsRegisterInterest(
    totalMonthlyClosingBalances,
    annualInterestRate
  );
  const alreadyCredited = (account.interestCredits ?? []).find(
    (c) => c.periodKey === periodKey
  );

  return {
    periodKey,
    periodLabel,
    rows,
    totalMonthlyClosingBalances,
    annualInterestRate,
    calculatedInterest,
    alreadyCredited,
  };
}
