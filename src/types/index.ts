export enum UserRole {
  Admin = 'admin',
  Staff = 'staff',
  Member = 'member',
}

export enum StaffStatus {
  Active = 'Active',
  Inactive = 'Inactive',
}

export enum MembershipType {
  Individual = 'Individual',
  Joint = 'Joint',
}

export enum MemberCategory {
  General = 'General',
  SeniorCitizen = 'Senior Citizen',
}

export enum MemberStatus {
  Active = 'Active',
  Inactive = 'Inactive',
}

export enum KycStatus {
  Verified = 'Verified',
  Pending = 'Pending',
  Rejected = 'Rejected',
}

export enum AccountStatus {
  Active = 'Active',
  Frozen = 'Frozen',
  ClosureRequested = 'Closure Requested',
  Closed = 'Closed',
}

export enum DepositFrequency {
  Daily = 'Daily',
  Weekly = 'Weekly',
  Monthly = 'Monthly',
}

export enum InterestPayoutType {
  Cumulative = 'Cumulative (At Maturity)',
  Quarterly = 'Quarterly Payout',
  Monthly = 'Monthly Payout',
}

export enum TransactionType {
  SavingsDeposit = 'Savings Deposit',
  SavingsWithdrawal = 'Savings Withdrawal',
  MDCollection = 'MD Collection',
  FDOpening = 'FD Opening',
  FDClosure = 'FD Closure',
  RDOpening = 'RD Opening',
  RDCollection = 'RD Collection',
  InterestCredit = 'Interest Credit',
  LienCollection = 'Lien Repayment',
  LoanDisbursal = 'Personal Loan Disbursal',
  LoanEMICollection = 'Loan EMI Collection',
  LoanPenalty = 'Loan Penalty',
  Reversal = 'Reversal',
}

export enum TransactionStatus {
  Completed = 'Completed',
  Reversed = 'Reversed',
}

export interface AuthSession {
  role: UserRole;
  userId: string; // 'ADMIN', Staff ID (e.g., RP-STF-101), or Member ID (e.g., RP-MEM-1001)
  name: string;
  email?: string;
  loggedInAt: string;
  impersonatedByAdmin?: boolean;
}

export interface StaffMember {
  id: string; // RP-STF-101
  fullName: string;
  mobile: string;
  email: string;
  authUid?: string;
  staffRole?: 'Staff' | 'Agent' | 'Bank Staff';
  staffRoles?: ('Staff' | 'Agent' | 'Bank Staff')[];
  allowCollection?: boolean;
  monthlySalary?: number;
  shiftStartTime?: string; // HH:mm per-staff check-in time
  shiftEndTime?: string; // HH:mm per-staff check-out time
  lateDeductionPerDay?: number; // Flat INR deduction per late day
  lateDeductionPerHour?: number; // INR deduction per late hour
  commissionRate: number; // % commission on collections
  accountOpeningBonus: number; // Flat INR bonus per account opened
  assignedArea?: string;
  joiningDate: string;
  status: StaffStatus;
  avatarColor: string;
  createdAt: string;
}

export interface StaffAttendanceRecord {
  id: string;
  staffId: string;
  staffName: string;
  date: string; // YYYY-MM-DD
  checkInTime?: string; // ISO timestamp
  checkOutTime?: string; // ISO timestamp
  isLate: boolean;
  lateMinutes: number;
  isEarlyCheckout?: boolean;
  earlyCheckoutMinutes?: number;
  lateDeduction: number;
  status: 'Present' | 'Late' | 'Early Checkout' | 'Half Day' | 'Absent';
  markedBy: 'QR Scanner' | 'Manual';
  remarks?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface MemberCredentials {
  memberId: string;
  email: string;
  authUid?: string;
  password?: string;
  firstLoginCompleted: boolean;
  createdAt: string;
}

export interface KycDocumentsMeta {
  aadhaarFileName?: string;
  panFileName?: string;
  addressProofFileName?: string;
  photoFileName?: string;
  signatureFileName?: string;
}

export interface NomineeInfo {
  fullName: string;
  relationship: string;
  dob: string;
  gender: 'Male' | 'Female' | 'Other';
  mobile: string;
  address: string;
}

export interface Member {
  id: string; // Unique Member ID e.g. RP-MEM-1001
  fullName: string;
  fatherOrSpouseName: string;
  dob: string;
  gender: 'Male' | 'Female' | 'Other';
  maritalStatus: 'Single' | 'Married' | 'Widowed' | 'Divorced';
  occupation: string;
  annualIncome: number;

  // Contact Details
  mobile: string;
  altMobile?: string;
  email?: string;
  houseNo: string;
  street: string;
  area: string;
  city: string;
  state: string;
  pinCode: string;

  // KYC Details (SYNTHETIC ONLY)
  aadhaarNumber: string; // Synthetic 12-digit
  panNumber: string; // Synthetic 10-char PAN
  kycStatus: KycStatus;
  kycDocs: KycDocumentsMeta;
  avatarColor: string;

  // Nominee Details
  nominee: NomineeInfo;

  // Membership Details
  membershipType: MembershipType;
  memberCategory?: MemberCategory;
  joiningDate: string;
  status: MemberStatus;
  assignedStaffId?: string;
  assignedStaffName?: string;
  registeredById?: string;
  registeredByName?: string;
  createdAt: string;
}

export interface SavingsInterestCreditRecord {
  id: string;
  periodKey: string; // e.g. 'FY-2026-27' or 'CY-2026'
  periodLabel: string; // e.g. 'FY 2026–27 (Apr 2026 – Mar 2027)'
  totalMonthlyClosingBalances: number;
  annualInterestRate: number;
  interestAmount: number;
  approvedAt: string;
  approvedBy: string;
  transactionRef: string;
}

export type LienTenureUnit = 'Days' | 'Weeks' | 'Months' | 'Years';

export interface LienPaymentRecord {
  id: string;
  dateTime: string;
  principalPaid: number;
  interestPaid: number;
  totalReceived: number;
  remainingAfter: number;
  transactionRef: string;
  remarks?: string;
}

export interface SavingsAccount {
  id: string;
  accountNumber: string; // RP-SB-100001
  memberId: string;
  openingDate: string;
  balance: number;
  status: AccountStatus;
  remarks?: string;
  interestRate: number; // Illustrative demo rate
  lienAmount?: number;
  lienRemaining?: number;
  lienPaidAmount?: number;
  lienInterestPaid?: number;
  lienInterestRate?: number; // % per month
  lienTenureValue?: number;
  lienTenureUnit?: LienTenureUnit;
  lienEndDate?: string;
  lienDate?: string;
  lienRemarks?: string;
  lienPayments?: LienPaymentRecord[];
  monthlyClosingBalances?: Record<string, number>; // Keyed by 'YYYY-MM'
  interestCredits?: SavingsInterestCreditRecord[];
  closedDate?: string;
  closureAmount?: number;
  closureRemarks?: string;
  openedById?: string;
  openedByName?: string;
  createdAt: string;
}

export interface MDAccount {
  id: string;
  accountNumber: string; // RP-MD-200001
  memberId: string;
  depositAmount: number;
  frequency: DepositFrequency;
  openingDate: string;
  tenureMonths: number;
  maturityDate: string;
  interestRate: number; // Illustrative demo rate
  totalCollected: number;
  installmentsPaid: number;
  status: AccountStatus;
  lastCollectionDate?: string;
  remarks?: string;
  lienAmount?: number;
  lienRemaining?: number;
  lienPaidAmount?: number;
  lienInterestPaid?: number;
  lienInterestRate?: number; // % per month
  lienTenureValue?: number;
  lienTenureUnit?: LienTenureUnit;
  lienEndDate?: string;
  lienDate?: string;
  lienRemarks?: string;
  lienPayments?: LienPaymentRecord[];
  closedDate?: string;
  closureAmount?: number;
  closureRemarks?: string;
  openedById?: string;
  openedByName?: string;
  createdAt: string;
}

export interface FDAccount {
  id: string;
  accountNumber: string; // RP-FD-300001
  memberId: string;
  schemeName: string;
  principalAmount: number;
  interestRate: number; // Illustrative demo rate
  tenureMonths: number;
  openingDate: string;
  maturityDate: string;
  maturityAmount: number;
  payoutType: InterestPayoutType;
  autoRenew: boolean;
  status: AccountStatus;
  closedDate?: string;
  closureAmount?: number;
  closureRemarks?: string;
  openedById?: string;
  openedByName?: string;
  createdAt: string;
}

export interface RDInstallment {
  number: number;
  dueDate: string;
  amount: number;
  penalty: number;
  paidDate?: string;
  status: 'Paid' | 'Pending' | 'Missed';
  transactionId?: string;
}

export interface RDAccount {
  id: string;
  accountNumber: string; // RP-RD-400001
  memberId: string;
  monthlyAmount: number;
  interestRate: number; // Illustrative demo rate
  tenureMonths: number;
  startDate: string;
  maturityDate: string;
  maturityAmount: number;
  totalDeposited: number;
  penaltyPaid: number;
  installments: RDInstallment[];
  status: AccountStatus;
  lienAmount?: number;
  lienRemaining?: number;
  lienPaidAmount?: number;
  lienInterestPaid?: number;
  lienInterestRate?: number; // % per month
  lienTenureValue?: number;
  lienTenureUnit?: LienTenureUnit;
  lienEndDate?: string;
  lienDate?: string;
  lienRemarks?: string;
  lienPayments?: LienPaymentRecord[];
  closedDate?: string;
  closureAmount?: number;
  closureRemarks?: string;
  openedById?: string;
  openedByName?: string;
  createdAt: string;
}

export type PaymentMode = 'Cash' | 'GPay / UPI';

export interface LoanEMIPayment {
  id: string;
  referenceNo: string;
  dateTime: string;
  amount: number;
  balanceAfter: number;
  entryType?: 'emi' | 'penalty';
  paymentMode?: PaymentMode;
  processedBy: string;
  remarks?: string;
}

export type LoanFrequency = 'Daily' | 'Weekly' | 'Monthly';
export type LoanTenureUnit = 'Days' | 'Weeks' | 'Months' | 'Years';

export interface PersonalLoan {
  id: string;
  loanNumber: string; // RP-LN-500001
  memberId: string;
  principalAmount: number;
  interestRate: number; // % p.a.
  tenureMonths: number;
  tenureValue?: number;
  tenureUnit?: LoanTenureUnit;
  repaymentFrequency?: LoanFrequency;
  issuedDate: string; // YYYY-MM-DD
  emiAmount: number;
  totalInterest: number;
  totalPayable: number;
  totalPaid: number;
  penaltyAmount?: number;
  remainingBalance: number;
  status: 'Active' | 'Closed';
  payments: LoanEMIPayment[];
  remarks?: string;
  issuedById?: string;
  issuedByName?: string;
  createdAt: string;
}

export interface TransactionRecord {
  id: string;
  referenceNo: string; // TXN-2026-00001
  memberId: string;
  memberName: string;
  accountNumber: string;
  accountType: 'SB' | 'MD' | 'FD' | 'RD' | 'LN';
  type: TransactionType;
  direction: 'credit' | 'debit';
  amount: number;
  paymentMode?: PaymentMode;
  balanceAfter?: number;
  dateTime: string;
  status: TransactionStatus;
  processedBy: string;
  processedById?: string;
  commissionEarned?: number;
  lienPrincipalPaid?: number;
  lienInterestPaid?: number;
  lienRemainingAfter?: number;
  remarks?: string;
  reversedTransactionId?: string;
}

export interface FDScheme {
  id: string;
  name: string;
  tenureMonths: number;
  rate: number; // Illustrative demo rate
  seniorRate?: number; // Senior citizen rate (% p.a.)
}

export interface MemberFormRequiredConfig {
  fatherOrSpouseName: boolean;
  mobile: boolean;
  address: boolean;
  pinCode: boolean;
  aadhaarNumber: boolean;
  panNumber: boolean;
  nomineeName: boolean;
  nomineeMobile: boolean;
}

export interface AppSettings {
  societyName: string;
  societyShortName: string;
  registrationNo: string;
  branchAddress: string;
  contactPhone: string;
  contactEmail: string;
  savingsInterestRate: number;
  seniorCitizenSavingsInterestRate?: number;
  savingsLienInterestRate?: number; // % per month
  fdSeniorCitizenBonus?: number; // Extra % p.a. for Senior Citizen FDs
  mdInterestRate: number;
  rdInterestRate: number;
  rdPenaltyPerMissedMonth: number;
  loanPenaltyAmount?: number;
  staffShiftStartTime?: string; // HH:mm (24h) e.g. '10:00'
  staffShiftEndTime?: string; // HH:mm (24h) e.g. '18:00'
  staffLateGraceMinutes?: number; // Grace minutes before late
  staffLateDeductionAmount?: number; // Deduction per late check-in (INR)
  fdSchemes: FDScheme[];
  memberFormRequiredFields?: MemberFormRequiredConfig;
  ratesDisclaimer: string;
}

export interface AdminAccount {
  email: string;
  password: string;
  name: string;
}

export type AccountingGroup = 'Asset' | 'Liability' | 'Income' | 'Expense' | 'Equity';

export interface AccountingLedger {
  id: string;
  name: string;
  group: AccountingGroup;
  openingBalance: number;
  openingType: 'Dr' | 'Cr';
  isSystem?: boolean;
  createdAt: string;
}

export type VoucherType = 'Receipt' | 'Payment' | 'Contra' | 'Journal';

export interface AccountingVoucher {
  id: string;
  voucherNo: string; // RCP-0001, PMT-0001, CNT-0001, JRN-0001
  voucherType: VoucherType;
  date: string; // YYYY-MM-DD
  debitLedgerId: string;
  creditLedgerId: string;
  amount: number;
  paymentMode?: PaymentMode;
  narration: string;
  createdBy: string;
  createdAt: string;
}

export interface AppDatabase {
  version: number;
  admin: AdminAccount;
  staff: StaffMember[];
  members: Member[];
  credentials: MemberCredentials[];
  savingsAccounts: SavingsAccount[];
  mdAccounts: MDAccount[];
  fdAccounts: FDAccount[];
  rdAccounts: RDAccount[];
  loans?: PersonalLoan[];
  attendance?: StaffAttendanceRecord[];
  transactions: TransactionRecord[];
  accountingLedgers?: AccountingLedger[];
  accountingVouchers?: AccountingVoucher[];
  settings: AppSettings;
  counters: {
    staff: number;
    member: number;
    savings: number;
    md: number;
    fd: number;
    rd: number;
    loan?: number;
    txn: number;
    voucher?: number;
  };
}
