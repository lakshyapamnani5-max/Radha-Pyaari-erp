import {
  AccountStatus,
  AppDatabase,
  AppSettings,
  AuthSession,
  DepositFrequency,
  FDAccount,
  InterestPayoutType,
  KycStatus,
  MDAccount,
  Member,
  MemberStatus,
  MembershipType,
  RDAccount,
  RDInstallment,
  SavingsAccount,
  TransactionRecord,
  TransactionStatus,
  TransactionType,
} from '../types';
import { addMonthsISO, todayISO } from './format';

const DB_KEY = 'radha_pyaari_erp_db_v1';
const SESSION_KEY = 'radha_pyaari_session_v1';

// Financial calculators (illustrative co-operative credit society formulas)
export function calculateFDMaturity(
  principal: number,
  annualRate: number,
  tenureMonths: number,
  payoutType: InterestPayoutType
): number {
  const years = tenureMonths / 12;
  if (payoutType === InterestPayoutType.Cumulative) {
    // Quarterly compounding
    const r = annualRate / 100;
    return Math.round(principal * Math.pow(1 + r / 4, 4 * years));
  }
  // For monthly/quarterly payout, principal is returned at maturity (interest paid periodically)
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
    return calculateFDMaturity(principal, annualRate, tenureMonths, payoutType) - Math.round(principal);
  }
  return Math.round(principal * (annualRate / 100) * years);
}

export function calculateRDMaturity(
  monthlyAmount: number,
  annualRate: number,
  tenureMonths: number
): number {
  // Standard Indian bank quarterly compounding RD approximation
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
  // Simple average interest approximation on progressive deposits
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

export function createDefaultSettings(): AppSettings {
  return {
    societyName: 'Radha Pyaari Urban Co-operative Credit Society',
    societyShortName: 'Radha Pyaari',
    registrationNo: 'UCCS/DEMO/2024/0198',
    branchAddress: '14, Heritage Chowk, Station Road, Jaipur, Rajasthan 302001',
    contactPhone: '+91 141 255 0198',
    contactEmail: 'support@radhapyaari.com',
    savingsInterestRate: 4.5,
    mdInterestRate: 6.25,
    rdInterestRate: 7.25,
    rdPenaltyPerMissedMonth: 50,
    fdSchemes: [
      { id: 'fd-6m', name: 'Short-Term Classic (6 Months)', tenureMonths: 6, rate: 6.0 },
      { id: 'fd-12m', name: 'Annual Regular (12 Months)', tenureMonths: 12, rate: 7.25 },
      { id: 'fd-24m', name: 'Heritage Double-Year (24 Months)', tenureMonths: 24, rate: 7.75 },
      { id: 'fd-36m', name: 'Senior Care Plus (36 Months)', tenureMonths: 36, rate: 8.25 },
      { id: 'fd-60m', name: 'Long-Term Prosperity (60 Months)', tenureMonths: 60, rate: 8.5 },
    ],
    ratesDisclaimer:
      'Illustrative demo interest rates shown for prototype evaluation only — not actual society rates.',
  };
}

function daysAgoISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString();
}

function daysFromNowDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

function monthsAgoDate(months: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() - months);
  return d.toISOString().split('T')[0];
}

export function createSeedDatabase(): AppDatabase {
  const today = todayISO();
  const settings = createDefaultSettings();

  const members: Member[] = [
    {
      id: 'RP-MEM-1001',
      fullName: 'Rameshwar Prasad Sharma',
      fatherOrSpouseName: 'Girdhar Gopal Sharma',
      dob: '1978-04-12',
      gender: 'Male',
      maritalStatus: 'Married',
      occupation: 'Wholesale Textile Merchant',
      annualIncome: 850000,
      mobile: '9829011201',
      altMobile: '9829011202',
      email: 'rameshwar.demo@example.com',
      houseNo: 'B-42',
      street: 'Johari Bazaar Lane',
      area: 'Pink City',
      city: 'Jaipur',
      state: 'Rajasthan',
      pinCode: '302003',
      aadhaarNumber: '900010002341',
      panNumber: 'DEMOP1234K',
      kycStatus: KycStatus.Verified,
      kycDocs: {
        aadhaarFileName: 'synthetic_aadhaar_1001.pdf',
        panFileName: 'synthetic_pan_1001.pdf',
        addressProofFileName: 'synthetic_bill_1001.pdf',
        photoFileName: 'synthetic_photo_1001.jpg',
        signatureFileName: 'synthetic_sign_1001.png',
      },
      avatarColor: AVATAR_COLORS[0],
      nominee: {
        fullName: 'Sunita Sharma',
        relationship: 'Spouse',
        dob: '1982-08-19',
        gender: 'Female',
        mobile: '9829011203',
        address: 'B-42, Johari Bazaar Lane, Jaipur, Rajasthan 302003',
      },
      membershipType: MembershipType.Individual,
      joiningDate: monthsAgoDate(18),
      status: MemberStatus.Active,
      createdAt: daysAgoISO(540),
    },
    {
      id: 'RP-MEM-1002',
      fullName: 'Meenakshi Devi Agarwal',
      fatherOrSpouseName: 'Suresh Chand Agarwal',
      dob: '1985-11-05',
      gender: 'Female',
      maritalStatus: 'Married',
      occupation: 'Boutique Owner',
      annualIncome: 620000,
      mobile: '9829022301',
      email: 'meenakshi.demo@example.com',
      houseNo: '18',
      street: 'Tilak Marg',
      area: 'C-Scheme',
      city: 'Jaipur',
      state: 'Rajasthan',
      pinCode: '302001',
      aadhaarNumber: '900010004812',
      panNumber: 'DEMOA4812M',
      kycStatus: KycStatus.Verified,
      kycDocs: {
        aadhaarFileName: 'synthetic_aadhaar_1002.pdf',
        panFileName: 'synthetic_pan_1002.pdf',
        addressProofFileName: 'synthetic_addr_1002.pdf',
        photoFileName: 'synthetic_photo_1002.jpg',
      },
      avatarColor: AVATAR_COLORS[2],
      nominee: {
        fullName: 'Suresh Chand Agarwal',
        relationship: 'Spouse',
        dob: '1981-02-14',
        gender: 'Male',
        mobile: '9829022302',
        address: '18, Tilak Marg, C-Scheme, Jaipur',
      },
      membershipType: MembershipType.Joint,
      joiningDate: monthsAgoDate(14),
      status: MemberStatus.Active,
      createdAt: daysAgoISO(420),
    },
    {
      id: 'RP-MEM-1003',
      fullName: 'Harish Kumar Verma',
      fatherOrSpouseName: 'Mahendra Singh Verma',
      dob: '1990-07-23',
      gender: 'Male',
      maritalStatus: 'Married',
      occupation: 'Electrical Contractor',
      annualIncome: 540000,
      mobile: '9829033401',
      email: 'harish.demo@example.com',
      houseNo: '7-A',
      street: 'Shastri Nagar Main Rd',
      area: 'Shastri Nagar',
      city: 'Jaipur',
      state: 'Rajasthan',
      pinCode: '302016',
      aadhaarNumber: '900010006729',
      panNumber: 'DEMOV6729R',
      kycStatus: KycStatus.Verified,
      kycDocs: {
        aadhaarFileName: 'synthetic_aadhaar_1003.pdf',
        panFileName: 'synthetic_pan_1003.pdf',
      },
      avatarColor: AVATAR_COLORS[1],
      nominee: {
        fullName: 'Kavita Verma',
        relationship: 'Spouse',
        dob: '1993-01-30',
        gender: 'Female',
        mobile: '9829033402',
        address: '7-A, Shastri Nagar, Jaipur',
      },
      membershipType: MembershipType.Individual,
      joiningDate: monthsAgoDate(9),
      status: MemberStatus.Active,
      createdAt: daysAgoISO(270),
    },
    {
      id: 'RP-MEM-1004',
      fullName: 'Anjali Gupta',
      fatherOrSpouseName: 'Rajesh Gupta',
      dob: '1994-03-17',
      gender: 'Female',
      maritalStatus: 'Single',
      occupation: 'School Educator',
      annualIncome: 480000,
      mobile: '9829044501',
      email: 'anjali.demo@example.com',
      houseNo: '112',
      street: 'Sector 4',
      area: 'Malviya Nagar',
      city: 'Jaipur',
      state: 'Rajasthan',
      pinCode: '302017',
      aadhaarNumber: '900010009015',
      panNumber: 'DEMOG9015P',
      kycStatus: KycStatus.Pending,
      kycDocs: {
        aadhaarFileName: 'synthetic_aadhaar_1004.pdf',
      },
      avatarColor: AVATAR_COLORS[3],
      nominee: {
        fullName: 'Rajesh Gupta',
        relationship: 'Father',
        dob: '1965-09-10',
        gender: 'Male',
        mobile: '9829044502',
        address: '112, Sector 4, Malviya Nagar, Jaipur',
      },
      membershipType: MembershipType.Individual,
      joiningDate: monthsAgoDate(2),
      status: MemberStatus.Active,
      createdAt: daysAgoISO(60),
    },
    {
      id: 'RP-MEM-1005',
      fullName: 'Devendra Singh Rathore',
      fatherOrSpouseName: 'Bhawani Singh Rathore',
      dob: '1972-12-02',
      gender: 'Male',
      maritalStatus: 'Married',
      occupation: 'Hardware Store Owner',
      annualIncome: 1120000,
      mobile: '9829055601',
      email: 'devendra.demo@example.com',
      houseNo: '29',
      street: 'Vaishali Circle',
      area: 'Vaishali Nagar',
      city: 'Jaipur',
      state: 'Rajasthan',
      pinCode: '302021',
      aadhaarNumber: '900010005532',
      panNumber: 'DEMOR5532T',
      kycStatus: KycStatus.Verified,
      kycDocs: {
        aadhaarFileName: 'synthetic_aadhaar_1005.pdf',
        panFileName: 'synthetic_pan_1005.pdf',
        addressProofFileName: 'synthetic_bill_1005.pdf',
      },
      avatarColor: AVATAR_COLORS[4],
      nominee: {
        fullName: 'Padmini Rathore',
        relationship: 'Spouse',
        dob: '1976-06-21',
        gender: 'Female',
        mobile: '9829055602',
        address: '29, Vaishali Circle, Jaipur',
      },
      membershipType: MembershipType.Joint,
      joiningDate: today,
      status: MemberStatus.Active,
      createdAt: daysAgoISO(12),
    },
    {
      id: 'RP-MEM-1006',
      fullName: 'Seema Joshi',
      fatherOrSpouseName: 'Prakash Joshi',
      dob: '1988-09-14',
      gender: 'Female',
      maritalStatus: 'Married',
      occupation: 'Ayurvedic Practitioner',
      annualIncome: 710000,
      mobile: '9829066701',
      email: 'seema.demo@example.com',
      houseNo: '54',
      street: 'Bani Park Avenue',
      area: 'Bani Park',
      city: 'Jaipur',
      state: 'Rajasthan',
      pinCode: '302016',
      aadhaarNumber: '900010008124',
      panNumber: 'DEMOJ8124S',
      kycStatus: KycStatus.Verified,
      kycDocs: {
        aadhaarFileName: 'synthetic_aadhaar_1006.pdf',
        panFileName: 'synthetic_pan_1006.pdf',
      },
      avatarColor: AVATAR_COLORS[5],
      nominee: {
        fullName: 'Prakash Joshi',
        relationship: 'Spouse',
        dob: '1984-05-03',
        gender: 'Male',
        mobile: '9829066702',
        address: '54, Bani Park Avenue, Jaipur',
      },
      membershipType: MembershipType.Individual,
      joiningDate: monthsAgoDate(20),
      status: MemberStatus.Inactive,
      createdAt: daysAgoISO(600),
    },
  ];

  const credentials = members.map((m) => ({
    memberId: m.id,
    password: m.id === 'RP-MEM-1001' ? 'member123' : 'rp1234',
    firstLoginCompleted: m.id === 'RP-MEM-1001',
    createdAt: m.createdAt,
  }));

  const savingsAccounts: SavingsAccount[] = [
    {
      id: 'sb-1',
      accountNumber: 'RP-SB-100001',
      memberId: 'RP-MEM-1001',
      openingDate: monthsAgoDate(18),
      balance: 148500,
      status: AccountStatus.Active,
      remarks: 'Primary household savings account',
      interestRate: settings.savingsInterestRate,
      createdAt: daysAgoISO(540),
    },
    {
      id: 'sb-2',
      accountNumber: 'RP-SB-100002',
      memberId: 'RP-MEM-1002',
      openingDate: monthsAgoDate(14),
      balance: 92400,
      status: AccountStatus.Active,
      remarks: 'Joint boutique operating savings',
      interestRate: settings.savingsInterestRate,
      createdAt: daysAgoISO(420),
    },
    {
      id: 'sb-3',
      accountNumber: 'RP-SB-100003',
      memberId: 'RP-MEM-1003',
      openingDate: monthsAgoDate(9),
      balance: 46200,
      status: AccountStatus.Active,
      interestRate: settings.savingsInterestRate,
      createdAt: daysAgoISO(270),
    },
    {
      id: 'sb-4',
      accountNumber: 'RP-SB-100004',
      memberId: 'RP-MEM-1004',
      openingDate: monthsAgoDate(2),
      balance: 28500,
      status: AccountStatus.Active,
      interestRate: settings.savingsInterestRate,
      createdAt: daysAgoISO(60),
    },
    {
      id: 'sb-5',
      accountNumber: 'RP-SB-100005',
      memberId: 'RP-MEM-1005',
      openingDate: monthsAgoDate(1),
      balance: 215000,
      status: AccountStatus.Active,
      remarks: 'High balance regular savings',
      interestRate: settings.savingsInterestRate,
      createdAt: daysAgoISO(30),
    },
  ];

  const mdAccounts: MDAccount[] = [
    {
      id: 'md-1',
      accountNumber: 'RP-MD-200001',
      memberId: 'RP-MEM-1001',
      depositAmount: 500,
      frequency: DepositFrequency.Daily,
      openingDate: monthsAgoDate(6),
      tenureMonths: 12,
      maturityDate: addMonthsISO(monthsAgoDate(6), 12),
      interestRate: settings.mdInterestRate,
      totalCollected: 42500,
      installmentsPaid: 85,
      status: AccountStatus.Active,
      lastCollectionDate: today,
      remarks: 'Daily shop counter collection',
      createdAt: daysAgoISO(180),
    },
    {
      id: 'md-2',
      accountNumber: 'RP-MD-200002',
      memberId: 'RP-MEM-1002',
      depositAmount: 1000,
      frequency: DepositFrequency.Weekly,
      openingDate: monthsAgoDate(8),
      tenureMonths: 12,
      maturityDate: addMonthsISO(monthsAgoDate(8), 12),
      interestRate: settings.mdInterestRate,
      totalCollected: 31000,
      installmentsPaid: 31,
      status: AccountStatus.Active,
      lastCollectionDate: daysAgoISO(5).split('T')[0],
      createdAt: daysAgoISO(240),
    },
    {
      id: 'md-3',
      accountNumber: 'RP-MD-200003',
      memberId: 'RP-MEM-1003',
      depositAmount: 300,
      frequency: DepositFrequency.Daily,
      openingDate: monthsAgoDate(3),
      tenureMonths: 12,
      maturityDate: addMonthsISO(monthsAgoDate(3), 12),
      interestRate: settings.mdInterestRate,
      totalCollected: 19200,
      installmentsPaid: 64,
      status: AccountStatus.Active,
      lastCollectionDate: daysAgoISO(1).split('T')[0],
      createdAt: daysAgoISO(90),
    },
  ];

  const fdAccounts: FDAccount[] = [
    {
      id: 'fd-1',
      accountNumber: 'RP-FD-300001',
      memberId: 'RP-MEM-1001',
      schemeName: 'Annual Regular (12 Months)',
      principalAmount: 200000,
      interestRate: 7.25,
      tenureMonths: 12,
      openingDate: monthsAgoDate(11),
      maturityDate: daysFromNowDate(18),
      maturityAmount: calculateFDMaturity(200000, 7.25, 12, InterestPayoutType.Cumulative),
      payoutType: InterestPayoutType.Cumulative,
      autoRenew: true,
      status: AccountStatus.Active,
      createdAt: daysAgoISO(347),
    },
    {
      id: 'fd-2',
      accountNumber: 'RP-FD-300002',
      memberId: 'RP-MEM-1002',
      schemeName: 'Heritage Double-Year (24 Months)',
      principalAmount: 150000,
      interestRate: 7.75,
      tenureMonths: 24,
      openingDate: monthsAgoDate(10),
      maturityDate: addMonthsISO(monthsAgoDate(10), 24),
      maturityAmount: calculateFDMaturity(150000, 7.75, 24, InterestPayoutType.Cumulative),
      payoutType: InterestPayoutType.Cumulative,
      autoRenew: false,
      status: AccountStatus.Active,
      createdAt: daysAgoISO(300),
    },
    {
      id: 'fd-3',
      accountNumber: 'RP-FD-300003',
      memberId: 'RP-MEM-1005',
      schemeName: 'Senior Care Plus (36 Months)',
      principalAmount: 350000,
      interestRate: 8.25,
      tenureMonths: 36,
      openingDate: monthsAgoDate(12),
      maturityDate: addMonthsISO(monthsAgoDate(12), 36),
      maturityAmount: calculateFDMaturity(350000, 8.25, 36, InterestPayoutType.Quarterly),
      payoutType: InterestPayoutType.Quarterly,
      autoRenew: false,
      status: AccountStatus.Active,
      createdAt: daysAgoISO(365),
    },
    {
      id: 'fd-4',
      accountNumber: 'RP-FD-300004',
      memberId: 'RP-MEM-1003',
      schemeName: 'Short-Term Classic (6 Months)',
      principalAmount: 75000,
      interestRate: 6.0,
      tenureMonths: 6,
      openingDate: monthsAgoDate(5),
      maturityDate: daysFromNowDate(29),
      maturityAmount: calculateFDMaturity(75000, 6.0, 6, InterestPayoutType.Cumulative),
      payoutType: InterestPayoutType.Cumulative,
      autoRenew: true,
      status: AccountStatus.Active,
      createdAt: daysAgoISO(151),
    },
  ];

  const rd1Start = monthsAgoDate(5);
  const rd2Start = monthsAgoDate(4);
  const rd3Start = monthsAgoDate(2);

  const rdAccounts: RDAccount[] = [
    {
      id: 'rd-1',
      accountNumber: 'RP-RD-400001',
      memberId: 'RP-MEM-1001',
      monthlyAmount: 5000,
      interestRate: 7.25,
      tenureMonths: 12,
      startDate: rd1Start,
      maturityDate: addMonthsISO(rd1Start, 12),
      maturityAmount: calculateRDMaturity(5000, 7.25, 12),
      totalDeposited: 25000,
      penaltyPaid: 0,
      installments: generateRDSchedule(rd1Start, 5000, 12, 5, [], settings.rdPenaltyPerMissedMonth),
      status: AccountStatus.Active,
      createdAt: daysAgoISO(150),
    },
    {
      id: 'rd-2',
      accountNumber: 'RP-RD-400002',
      memberId: 'RP-MEM-1002',
      monthlyAmount: 3000,
      interestRate: 7.25,
      tenureMonths: 24,
      startDate: rd2Start,
      maturityDate: addMonthsISO(rd2Start, 24),
      maturityAmount: calculateRDMaturity(3000, 7.25, 24),
      totalDeposited: 9000,
      penaltyPaid: 0,
      installments: generateRDSchedule(rd2Start, 3000, 24, 3, [4], settings.rdPenaltyPerMissedMonth),
      status: AccountStatus.Active,
      createdAt: daysAgoISO(120),
    },
    {
      id: 'rd-3',
      accountNumber: 'RP-RD-400003',
      memberId: 'RP-MEM-1004',
      monthlyAmount: 2000,
      interestRate: 7.25,
      tenureMonths: 12,
      startDate: rd3Start,
      maturityDate: addMonthsISO(rd3Start, 12),
      maturityAmount: calculateRDMaturity(2000, 7.25, 12),
      totalDeposited: 4000,
      penaltyPaid: 0,
      installments: generateRDSchedule(rd3Start, 2000, 12, 2, [], settings.rdPenaltyPerMissedMonth),
      status: AccountStatus.Active,
      createdAt: daysAgoISO(60),
    },
  ];

  const transactions: TransactionRecord[] = [
    {
      id: 'txn-10',
      referenceNo: 'TXN-2026-00010',
      memberId: 'RP-MEM-1001',
      memberName: 'Rameshwar Prasad Sharma',
      accountNumber: 'RP-SB-100001',
      accountType: 'SB',
      type: TransactionType.SavingsDeposit,
      direction: 'credit',
      amount: 15000,
      balanceAfter: 148500,
      dateTime: new Date().toISOString(),
      status: TransactionStatus.Completed,
      processedBy: 'Admin',
      remarks: 'Cash counter deposit',
    },
    {
      id: 'txn-9',
      referenceNo: 'TXN-2026-00009',
      memberId: 'RP-MEM-1001',
      memberName: 'Rameshwar Prasad Sharma',
      accountNumber: 'RP-MD-200001',
      accountType: 'MD',
      type: TransactionType.MDCollection,
      direction: 'credit',
      amount: 500,
      balanceAfter: 42500,
      dateTime: new Date().toISOString(),
      status: TransactionStatus.Completed,
      processedBy: 'Admin',
      remarks: 'Daily mini deposit collection',
    },
    {
      id: 'txn-8',
      referenceNo: 'TXN-2026-00008',
      memberId: 'RP-MEM-1003',
      memberName: 'Harish Kumar Verma',
      accountNumber: 'RP-SB-100003',
      accountType: 'SB',
      type: TransactionType.SavingsWithdrawal,
      direction: 'debit',
      amount: 4500,
      balanceAfter: 46200,
      dateTime: new Date().toISOString(),
      status: TransactionStatus.Completed,
      processedBy: 'Admin',
      remarks: 'Branch withdrawal slip #412',
    },
    {
      id: 'txn-7',
      referenceNo: 'TXN-2026-00007',
      memberId: 'RP-MEM-1005',
      memberName: 'Devendra Singh Rathore',
      accountNumber: 'RP-SB-100005',
      accountType: 'SB',
      type: TransactionType.SavingsDeposit,
      direction: 'credit',
      amount: 50000,
      balanceAfter: 215000,
      dateTime: daysAgoISO(1),
      status: TransactionStatus.Completed,
      processedBy: 'Admin',
      remarks: 'NEFT credit verified at branch',
    },
    {
      id: 'txn-6',
      referenceNo: 'TXN-2026-00006',
      memberId: 'RP-MEM-1002',
      memberName: 'Meenakshi Devi Agarwal',
      accountNumber: 'RP-SB-100002',
      accountType: 'SB',
      type: TransactionType.SavingsDeposit,
      direction: 'credit',
      amount: 18400,
      balanceAfter: 92400,
      dateTime: daysAgoISO(2),
      status: TransactionStatus.Completed,
      processedBy: 'Admin',
      remarks: 'Cash deposit',
    },
    {
      id: 'txn-5',
      referenceNo: 'TXN-2026-00005',
      memberId: 'RP-MEM-1001',
      memberName: 'Rameshwar Prasad Sharma',
      accountNumber: 'RP-RD-400001',
      accountType: 'RD',
      type: TransactionType.RDCollection,
      direction: 'credit',
      amount: 5000,
      balanceAfter: 25000,
      dateTime: daysAgoISO(4),
      status: TransactionStatus.Completed,
      processedBy: 'Admin',
      remarks: 'Instalment #5 received',
    },
    {
      id: 'txn-4',
      referenceNo: 'TXN-2026-00004',
      memberId: 'RP-MEM-1002',
      memberName: 'Meenakshi Devi Agarwal',
      accountNumber: 'RP-MD-200002',
      accountType: 'MD',
      type: TransactionType.MDCollection,
      direction: 'credit',
      amount: 1000,
      balanceAfter: 31000,
      dateTime: daysAgoISO(5),
      status: TransactionStatus.Completed,
      processedBy: 'Admin',
      remarks: 'Weekly collection #31',
    },
    {
      id: 'txn-3',
      referenceNo: 'TXN-2026-00003',
      memberId: 'RP-MEM-1001',
      memberName: 'Rameshwar Prasad Sharma',
      accountNumber: 'RP-SB-100001',
      accountType: 'SB',
      type: TransactionType.InterestCredit,
      direction: 'credit',
      amount: 1620,
      balanceAfter: 133500,
      dateTime: daysAgoISO(12),
      status: TransactionStatus.Completed,
      processedBy: 'System',
      remarks: 'Quarterly illustrative interest credit',
    },
    {
      id: 'txn-2',
      referenceNo: 'TXN-2026-00002',
      memberId: 'RP-MEM-1004',
      memberName: 'Anjali Gupta',
      accountNumber: 'RP-RD-400003',
      accountType: 'RD',
      type: TransactionType.RDCollection,
      direction: 'credit',
      amount: 2000,
      balanceAfter: 4000,
      dateTime: daysAgoISO(15),
      status: TransactionStatus.Completed,
      processedBy: 'Admin',
      remarks: 'Instalment #2 received',
    },
    {
      id: 'txn-1',
      referenceNo: 'TXN-2026-00001',
      memberId: 'RP-MEM-1003',
      memberName: 'Harish Kumar Verma',
      accountNumber: 'RP-FD-300004',
      accountType: 'FD',
      type: TransactionType.FDOpening,
      direction: 'credit',
      amount: 75000,
      balanceAfter: 75000,
      dateTime: daysAgoISO(151),
      status: TransactionStatus.Completed,
      processedBy: 'Admin',
      remarks: 'Short-Term Classic FD opened',
    },
  ];

  return {
    version: 1,
    admin: {
      email: 'admin@radhapyaari.com',
      password: 'admin123',
      name: 'Society Administrator',
    },
    members,
    credentials,
    savingsAccounts,
    mdAccounts,
    fdAccounts,
    rdAccounts,
    transactions,
    settings,
    counters: {
      member: 1006,
      savings: 100005,
      md: 200003,
      fd: 300004,
      rd: 400003,
      txn: 10,
    },
  };
}

export function loadDatabase(): AppDatabase {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (!raw) {
      const seed = createSeedDatabase();
      saveDatabase(seed);
      return seed;
    }
    const parsed = JSON.parse(raw) as AppDatabase;
    if (!parsed || !Array.isArray(parsed.members) || !parsed.settings) {
      const seed = createSeedDatabase();
      saveDatabase(seed);
      return seed;
    }
    return parsed;
  } catch {
    const seed = createSeedDatabase();
    saveDatabase(seed);
    return seed;
  }
}

export function saveDatabase(db: AppDatabase): void {
  localStorage.setItem(DB_KEY, JSON.stringify(db));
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
  if (!session) {
    localStorage.removeItem(SESSION_KEY);
  } else {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  }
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
