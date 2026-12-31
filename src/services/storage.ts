import { AccountingLedger, AppDatabase, AppSettings, AuthSession, DepositFrequency, InterestPayoutType, MemberFormRequiredConfig, RDInstallment } from '../types';
import { addMonthsISO } from './format';

const DB_KEY = 'radha_pyaari_erp_db_v2';
const SESSION_KEY = 'radha_pyaari_session_v2';

// Financial calculators
export function calculateFDMaturity(
  principal: number,
  annualRate: number,
  tenureMonths: number,
  payoutType: InterestPayoutType
): number {
  const years = tenureMonths / 12;
  if (payoutType === InterestPayoutType.Cumulative) {
    const r = annualRate / 100;
    return Math.round(principal * Math.pow(1 + r / 4, 4 * years));
  }
  return Math.round(principal);
}

export function calculateFDInterestEarned(
  principal: number,
  annualRate: number,
  tenureMonths: number,
  payoutType: InterestPayoutType
): number {
  const years = tenureMonths / 12;
  if (payoutType === InterestPayoutType.Cumulative) {
    return (
      calculateFDMaturity(principal, annualRate, tenureMonths, payoutType) -
      Math.round(principal)
    );
  }
  return Math.round(principal * (annualRate / 100) * years);
}

export function calculateRDMaturity(
  monthlyAmount: number,
  annualRate: number,
  tenureMonths: number
): number {
  const r = annualRate / 100;
  let total = 0;
  for (let i = 1; i <= tenureMonths; i++) {
    const remainingMonths = tenureMonths - i + 1;
    total += monthlyAmount * Math.pow(1 + r / 4, (4 * remainingMonths) / 12);
  }
  return Math.round(total);
}

export function calculateMDMaturityEstimate(
  depositAmount: number,
  frequency: DepositFrequency,
  annualRate: number,
  tenureMonths: number
): { installments: number; totalPrincipal: number; estimatedMaturity: number } {
  const perMonth =
    frequency === DepositFrequency.Daily
      ? 30
      : frequency === DepositFrequency.Weekly
      ? 4
      : 1;
  const installments = perMonth * tenureMonths;
  const totalPrincipal = depositAmount * installments;
  const interest = Math.round(totalPrincipal * (annualRate / 100) * (tenureMonths / 24));
  return {
    installments,
    totalPrincipal,
    estimatedMaturity: totalPrincipal + interest,
  };
}

export function generateRDSchedule(
  startDate: string,
  monthlyAmount: number,
  tenureMonths: number,
  paidCount = 0,
  missedIndices: number[] = [],
  penaltyPerMissed = 50
): RDInstallment[] {
  const list: RDInstallment[] = [];
  for (let i = 1; i <= tenureMonths; i++) {
    const dueDate = addMonthsISO(startDate, i - 1);
    const isPaid = i <= paidCount;
    const isMissed = !isPaid && missedIndices.includes(i);
    list.push({
      number: i,
      dueDate,
      amount: monthlyAmount,
      penalty: isMissed ? penaltyPerMissed : 0,
      paidDate: isPaid ? dueDate : undefined,
      status: isPaid ? 'Paid' : isMissed ? 'Missed' : 'Pending',
    });
  }
  return list;
}

const AVATAR_COLORS = ['#172E47', '#2B4C6F', '#8C6D2E', '#4F3E5E', '#2D594A', '#6E3B3B'];

export const DEFAULT_MEMBER_FORM_REQUIRED_FIELDS: MemberFormRequiredConfig = {
  fatherOrSpouseName: true,
  mobile: true,
  address: true,
  pinCode: true,
  aadhaarNumber: true,
  panNumber: true,
  nomineeName: true,
  nomineeMobile: true,
};

export function createDefaultSettings(): AppSettings {
  return {
    societyName: 'Radha Pyaari Urban Co-operative Credit Society',
    societyShortName: 'Radha Pyaari',
    registrationNo: '',
    branchAddress: '',
    contactPhone: '',
    contactEmail: 'admin@radhapyaari.com',
    savingsInterestRate: 4.5,
    seniorCitizenSavingsInterestRate: 5.0,
    savingsLienInterestRate: 18,
    fdSeniorCitizenBonus: 0.5,
    mdInterestRate: 6.25,
    rdInterestRate: 7.25,
    rdPenaltyPerMissedMonth: 50,
    loanPenaltyAmount: 100,
    staffShiftStartTime: '10:00',
    staffShiftEndTime: '18:00',
    staffLateGraceMinutes: 15,
    staffLateDeductionAmount: 100,
    fdSchemes: [
      { id: 'fd-6m', name: 'Short-Term (6 Months)', tenureMonths: 6, rate: 6.0 },
      { id: 'fd-12m', name: 'Annual Regular (12 Months)', tenureMonths: 12, rate: 7.25 },
      { id: 'fd-24m', name: 'Double-Year (24 Months)', tenureMonths: 24, rate: 7.75 },
      { id: 'fd-36m', name: 'Three-Year (36 Months)', tenureMonths: 36, rate: 8.25 },
      { id: 'fd-60m', name: 'Long-Term (60 Months)', tenureMonths: 60, rate: 8.5 },
    ],
    memberFormRequiredFields: { ...DEFAULT_MEMBER_FORM_REQUIRED_FIELDS },
    ratesDisclaimer: 'Configure actual society interest rates in Settings.',
  };
}

export function createDefaultLedgers(): AccountingLedger[] {
  const now = new Date().toISOString();
  return [
    { id: 'ldg-cash', name: 'Cash in Hand', group: 'Asset', openingBalance: 0, openingType: 'Dr', isSystem: true, createdAt: now },
    { id: 'ldg-bank', name: 'Bank / GPay Account', group: 'Asset', openingBalance: 0, openingType: 'Dr', isSystem: true, createdAt: now },
    { id: 'ldg-capital', name: 'Society Capital & Reserves', group: 'Equity', openingBalance: 0, openingType: 'Cr', isSystem: true, createdAt: now },
    { id: 'ldg-deposits', name: 'Member Deposits Liability', group: 'Liability', openingBalance: 0, openingType: 'Cr', isSystem: true, createdAt: now },
    { id: 'ldg-interest-inc', name: 'Interest & Fee Income', group: 'Income', openingBalance: 0, openingType: 'Cr', isSystem: true, createdAt: now },
    { id: 'ldg-interest-exp', name: 'Interest Paid Expense', group: 'Expense', openingBalance: 0, openingType: 'Dr', isSystem: true, createdAt: now },
    { id: 'ldg-office-exp', name: 'Office & Admin Expenses', group: 'Expense', openingBalance: 0, openingType: 'Dr', createdAt: now },
    { id: 'ldg-salary-exp', name: 'Staff Salary & Commission', group: 'Expense', openingBalance: 0, openingType: 'Dr', createdAt: now },
  ];
}

export function createEmptyDatabase(): AppDatabase {
  return {
    version: 2,
    admin: {
      email: 'admin@radhapyaari.com',
      password: 'admin123',
      name: 'Society Administrator',
    },
    staff: [],
    members: [],
    credentials: [],
    savingsAccounts: [],
    mdAccounts: [],
    fdAccounts: [],
    rdAccounts: [],
    loans: [],
    attendance: [],
    transactions: [],
    accountingLedgers: createDefaultLedgers(),
    accountingVouchers: [],
    settings: createDefaultSettings(),
    counters: {
      staff: 100,
      member: 1000,
      savings: 100000,
      md: 200000,
      fd: 300000,
      rd: 400000,
      loan: 500000,
      txn: 0,
      voucher: 0,
    },
  };
}

export function loadDatabase(): AppDatabase {
  try {
    // Clear legacy v1 dummy dataset if present
    localStorage.removeItem('radha_pyaari_erp_db_v1');
    localStorage.removeItem('radha_pyaari_session_v1');

    const raw = localStorage.getItem(DB_KEY);
    if (!raw) {
      const empty = createEmptyDatabase();
      saveDatabase(empty);
      return empty;
    }
    const parsed = JSON.parse(raw) as AppDatabase;
    if (!parsed || !Array.isArray(parsed.members) || !parsed.settings) {
      const empty = createEmptyDatabase();
      saveDatabase(empty);
      return empty;
    }
    return {
      ...parsed,
      staff: Array.isArray(parsed.staff) ? parsed.staff : [],
      loans: Array.isArray(parsed.loans) ? parsed.loans : [],
      attendance: Array.isArray(parsed.attendance) ? parsed.attendance : [],
      accountingLedgers:
        Array.isArray(parsed.accountingLedgers) && parsed.accountingLedgers.length > 0
          ? parsed.accountingLedgers
          : createDefaultLedgers(),
      accountingVouchers: Array.isArray(parsed.accountingVouchers)
        ? parsed.accountingVouchers
        : [],
      settings: {
        ...createDefaultSettings(),
        ...parsed.settings,
        memberFormRequiredFields: {
          ...DEFAULT_MEMBER_FORM_REQUIRED_FIELDS,
          ...(parsed.settings.memberFormRequiredFields ?? {}),
        },
      },
      counters: {
        ...createEmptyDatabase().counters,
        ...(parsed.counters ?? {}),
      },
    };
  } catch {
    const empty = createEmptyDatabase();
    saveDatabase(empty);
    return empty;
  }
}

export function saveDatabase(db: AppDatabase): void {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch {
    // Ignore storage quota or sandboxed iframe access errors
  }
}

export function loadSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as AuthSession) : null;
  } catch {
    return null;
  }
}

export function saveSession(session: AuthSession | null): void {
  try {
    if (!session) {
      localStorage.removeItem(SESSION_KEY);
    } else {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage access errors
  }
}

export function nextStaffId(db: AppDatabase): { id: string; nextCounter: number } {
  const next = (db.counters.staff ?? 100) + 1;
  return { id: `RP-STF-${next}`, nextCounter: next };
}

export function nextMemberId(db: AppDatabase): { id: string; nextCounter: number } {
  const next = db.counters.member + 1;
  return { id: `RP-MEM-${next}`, nextCounter: next };
}

export function nextAccountNumber(
  db: AppDatabase,
  type: 'savings' | 'md' | 'fd' | 'rd'
): { accountNumber: string; nextCounter: number } {
  const next = db.counters[type] + 1;
  const prefix =
    type === 'savings' ? 'RP-SB' : type === 'md' ? 'RP-MD' : type === 'fd' ? 'RP-FD' : 'RP-RD';
  return { accountNumber: `${prefix}-${next}`, nextCounter: next };
}

export function nextTxnRef(db: AppDatabase): { ref: string; nextCounter: number } {
  const next = db.counters.txn + 1;
  const year = new Date().getFullYear();
  return { ref: `TXN-${year}-${String(next).padStart(5, '0')}`, nextCounter: next };
}

export function pickAvatarColor(index: number): string {
  return AVATAR_COLORS[index % AVATAR_COLORS.length];
}
