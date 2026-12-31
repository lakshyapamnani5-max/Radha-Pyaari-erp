import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  AccountStatus,
  AccountingGroup,
  AccountingLedger,
  AccountingVoucher,
  AppDatabase,
  AppSettings,
  AuthSession,
  DepositFrequency,
  FDAccount,
  InterestPayoutType,
  LienPaymentRecord,
  LienTenureUnit,
  LoanFrequency,
  LoanTenureUnit,
  MDAccount,
  Member,
  MemberCategory,
  MemberStatus,
  PaymentMode,
  PersonalLoan,
  RDAccount,
  SavingsAccount,
  SavingsInterestCreditRecord,
  StaffAttendanceRecord,
  StaffMember,
  StaffStatus,
  TransactionRecord,
  TransactionStatus,
  TransactionType,
  UserRole,
  VoucherType,
} from '../types';
import {
  calculateFDMaturity,
  calculateRDMaturity,
  createDefaultLedgers,
  createEmptyDatabase,
  generateRDSchedule,
  loadDatabase,
  loadSession,
  nextAccountNumber,
  nextMemberId,
  nextStaffId,
  nextTxnRef,
  pickAvatarColor,
  saveDatabase,
  saveSession,
} from '../services/storage';
import { addMonthsISO, calculateLienEndDate, formatLienTenure, localDateISO, todayISO } from '../services/format';
import { computeMonthlyClosingMap } from '../services/savingsInterest';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as firebaseSignOut,
  updatePassword,
  EmailAuthProvider,
  reauthenticateWithCredential,
  User,
} from 'firebase/auth';
import {
  auth,
  changeMemberAuthPassword,
  createMemberAuthUser,
  formatFirebaseAuthError,
  initAnalytics,
} from '../firebase';
import {
  buildStaffAuthIndex,
  ensureRTDBOnline,
  fetchDatabaseFromRTDB,
  pushDatabaseToRTDB,
  subscribeAttendanceFromRTDB,
  subscribeDatabaseFromRTDB,
  syncStaffAuthIndexToRTDB,
  updateDatabaseInRTDB,
} from '../services/firebaseSync';

export interface ToastItem {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

interface RegisterMemberResult {
  ok: boolean;
  member?: Member;
  error?: string;
}

interface RegisterStaffResult {
  ok: boolean;
  staff?: StaffMember;
  error?: string;
}

interface AppContextValue {
  db: AppDatabase;
  session: AuthSession | null;
  toasts: ToastItem[];
  notify: (message: string, type?: ToastItem['type']) => void;
  dismissToast: (id: string) => void;

  // Auth
  loginAdmin: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  loginStaff: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  loginAsStaff: (staffId: string) => { ok: boolean; error?: string };
  loginAsMember: (memberId: string) => { ok: boolean; error?: string };
  returnToAdmin: () => void;
  loginMember: (
    email: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string; firstTime?: boolean }>;
  completeMemberPasswordChange: (
    memberId: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;

  // Staff
  registerStaff: (
    data: Omit<StaffMember, 'id' | 'createdAt' | 'avatarColor'>,
    initialPassword: string
  ) => Promise<RegisterStaffResult>;
  updateStaff: (staffId: string, updates: Partial<StaffMember>) => void;
  toggleStaffStatus: (staffId: string) => void;
  deleteStaff: (staffId: string, adminPassword: string) => Promise<{ ok: boolean; error?: string }>;
  assignMembersToStaff: (staffId: string, memberIds: string[]) => void;
  getStaffById: (id: string) => StaffMember | undefined;

  // Attendance & Salary
  scanStaffAttendanceQR: (input: {
    qrText: string;
    mode?: 'auto' | 'checkin' | 'checkout';
  }) => {
    ok: boolean;
    action?: 'checkin' | 'checkout';
    record?: StaffAttendanceRecord;
    staff?: StaffMember;
    error?: string;
  };
  upsertManualAttendance: (input: {
    staffId: string;
    date: string;
    checkInHHMM?: string;
    checkOutHHMM?: string;
    isLate?: boolean;
    lateMinutes?: number;
    lateDeduction?: number;
    status?: StaffAttendanceRecord['status'];
    remarks?: string;
  }) => { ok: boolean; record?: StaffAttendanceRecord; error?: string };
  updateAttendanceRecord: (
    recordId: string,
    updates: Partial<StaffAttendanceRecord>
  ) => void;
  deleteAttendanceRecord: (recordId: string) => void;
  updateStaffSalary: (staffId: string, monthlySalary: number) => void;

  // Members
  registerMember: (
    data: Omit<Member, 'id' | 'createdAt' | 'avatarColor'>,
    initialPassword: string
  ) => Promise<RegisterMemberResult>;
  updateMember: (memberId: string, updates: Partial<Member>) => void;
  updateMemberPassword: (
    memberId: string,
    newPassword: string,
    currentPasswordOverride?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  resetAllMemberPasswords: (
    prefix?: string,
    startNumber?: number
  ) => Promise<{
    ok: boolean;
    updated: number;
    skipped: number;
    failed: { memberId: string; name: string; reason: string }[];
    error?: string;
  }>;
  toggleMemberStatus: (memberId: string) => void;
  deleteMember: (memberId: string, adminPassword: string) => Promise<{ ok: boolean; error?: string }>;

  // Savings
  openSavingsAccount: (input: {
    memberId: string;
    openingDate: string;
    initialDeposit: number;
    status: AccountStatus;
    remarks?: string;
    paymentMode?: PaymentMode;
  }) => { account: SavingsAccount; transaction?: TransactionRecord };
  savingsDeposit: (
    accountId: string,
    amount: number,
    remarks?: string,
    paymentMode?: PaymentMode,
    date?: string
  ) => TransactionRecord | null;
  savingsWithdraw: (
    accountId: string,
    amount: number,
    remarks?: string,
    date?: string
  ) => { ok: boolean; error?: string; txn?: TransactionRecord };
  updateSavingsStatus: (accountId: string, status: AccountStatus, remarks?: string) => void;
  updateSavingsLien: (accountId: string, lienAmount: number, remarks?: string, tenureValue?: number, tenureUnit?: LienTenureUnit, interestRate?: number) => { ok: boolean; error?: string };
  recordSavingsLienPayment: (input: {
    accountId: string;
    principalPaid: number;
    interestPaid: number;
    remarks?: string;
    paymentMode?: PaymentMode;
    date?: string;
  }) => { ok: boolean; error?: string; txn?: TransactionRecord };
  saveSavingsMonthlyClosings: (accountId: string) => void;
  approveSavingsInterestCredit: (input: {
    accountId: string;
    periodKey: string;
    periodLabel: string;
    totalMonthlyClosingBalances: number;
    annualInterestRate: number;
    interestAmount: number;
  }) => { ok: boolean; error?: string; txn?: TransactionRecord };

  // MD
  openMDAccount: (input: {
    memberId: string;
    depositAmount: number;
    frequency: DepositFrequency;
    openingDate: string;
    tenureMonths: number;
    remarks?: string;
  }) => MDAccount;
  recordMDCollection: (
    mdId: string,
    amount: number,
    remarks?: string,
    paymentMode?: PaymentMode,
    date?: string
  ) => TransactionRecord | null;
  updateMDStatus: (mdId: string, status: AccountStatus) => void;
  updateMDLien: (mdId: string, lienAmount: number, remarks?: string, tenureValue?: number, tenureUnit?: LienTenureUnit, interestRate?: number) => { ok: boolean; error?: string };
  recordMDLienPayment: (input: {
    mdId: string;
    principalPaid: number;
    interestPaid: number;
    remarks?: string;
    paymentMode?: PaymentMode;
    date?: string;
  }) => { ok: boolean; error?: string; txn?: TransactionRecord };
  deleteMDAccount: (mdId: string, adminPassword: string) => Promise<{ ok: boolean; error?: string }>;

  // FD
  openFDAccount: (input: {
    memberId: string;
    schemeName: string;
    principalAmount: number;
    interestRate: number;
    tenureMonths: number;
    openingDate: string;
    payoutType: InterestPayoutType;
    autoRenew: boolean;
    paymentMode?: PaymentMode;
  }) => { fd: FDAccount; txn: TransactionRecord };
  renewFD: (fdId: string) => FDAccount | null;
  closeFDPremature: (fdId: string, closureAmount: number, remarks?: string) => TransactionRecord | null;
  deleteFDAccount: (fdId: string, adminPassword: string) => Promise<{ ok: boolean; error?: string }>;

  // RD
  openRDAccount: (input: {
    memberId: string;
    monthlyAmount: number;
    interestRate: number;
    tenureMonths: number;
    startDate: string;
    paymentMode?: PaymentMode;
  }) => { rd: RDAccount; txn: TransactionRecord };
  collectRDInstallment: (
    rdId: string,
    installmentNumber: number,
    applyPenalty: boolean,
    paymentMode?: PaymentMode,
    customAmount?: number,
    date?: string
  ) => TransactionRecord | null;
  markRDInstallmentMissed: (rdId: string, installmentNumber: number) => void;
  deleteRDInstallment: (rdId: string, installmentNumber: number) => void;
  updateRDLien: (rdId: string, lienAmount: number, remarks?: string, tenureValue?: number, tenureUnit?: LienTenureUnit, interestRate?: number) => { ok: boolean; error?: string };
  recordRDLienPayment: (input: {
    rdId: string;
    principalPaid: number;
    interestPaid: number;
    remarks?: string;
    paymentMode?: PaymentMode;
    date?: string;
  }) => { ok: boolean; error?: string; txn?: TransactionRecord };

  // Account Closing & Restore
  closeAccount: (input: {
    kind: 'SB' | 'MD' | 'FD' | 'RD';
    accountId: string;
    closureAmount: number;
    remarks?: string;
  }) => { ok: boolean; error?: string; txn?: TransactionRecord };
  restoreAccount: (kind: 'SB' | 'MD' | 'FD' | 'RD', accountId: string) => void;

  // Accounting (Cashbook, Journal, Receipt, Payment, Contra, Daybook, Trial Balance, Balance Sheet)
  addAccountingLedger: (input: {
    name: string;
    group: AccountingGroup;
    openingBalance: number;
    openingType: 'Dr' | 'Cr';
  }) => { ok: boolean; error?: string; ledger?: AccountingLedger };
  updateLedgerOpeningBalance: (
    ledgerId: string,
    openingBalance: number,
    openingType: 'Dr' | 'Cr'
  ) => void;
  addAccountingVoucher: (input: {
    voucherType: VoucherType;
    date: string;
    debitLedgerId: string;
    creditLedgerId: string;
    amount: number;
    paymentMode?: PaymentMode;
    narration: string;
  }) => { ok: boolean; error?: string; voucher?: AccountingVoucher };
  deleteAccountingVoucher: (voucherId: string) => void;

  // Personal Loans
  issuePersonalLoan: (input: {
    memberId: string;
    principalAmount: number;
    interestRate: number;
    tenureMonths: number;
    tenureValue?: number;
    tenureUnit?: LoanTenureUnit;
    repaymentFrequency?: LoanFrequency;
    issuedDate: string;
    paymentMode?: PaymentMode;
    remarks?: string;
  }) => { ok: boolean; error?: string; loan?: PersonalLoan; txn?: TransactionRecord };
  collectLoanEMI: (input: {
    loanId: string;
    amount: number;
    paymentMode?: PaymentMode;
    date?: string;
    remarks?: string;
  }) => { ok: boolean; error?: string; txn?: TransactionRecord };
  addLoanPenalty: (input: {
    loanId: string;
    amount: number;
    date?: string;
    remarks?: string;
  }) => { ok: boolean; error?: string };
  deletePersonalLoan: (loanId: string, adminPassword: string) => Promise<{ ok: boolean; error?: string }>;

  // Transactions
  reverseTransaction: (transactionId: string, reason: string) => { ok: boolean; error?: string; reversal?: TransactionRecord };

  // Settings & Data Management
  updateSettings: (updates: Partial<AppSettings>) => void;
  clearAllTransactions: (adminPassword: string) => Promise<{ ok: boolean; error?: string }>;
  exportBackupJSON: () => string;
  restoreBackupJSON: (raw: string) => { ok: boolean; error?: string };
  resetDemoData: () => void;

  // Helpers
  getMemberById: (id: string) => Member | undefined;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [db, setDb] = useState<AppDatabase>(() => loadDatabase());
  const [session, setSession] = useState<AuthSession | null>(() => loadSession());
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const rtdbSeedAttemptedRef = useRef(false);
  const lastSyncedStaffAuthRef = useRef<string | null>(null);
  const dbRef = useRef(db);
  dbRef.current = db;

  useEffect(() => {
    saveDatabase(db);
  }, [db]);

  // Track Firebase Auth state & initialize Analytics
  useEffect(() => {
    void initAnalytics();
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
    });
    return () => unsubAuth();
  }, []);

  // Prevent showing stale localStorage data on another PC if Firebase Auth isn't signed in
  useEffect(() => {
    if (authReady && !firebaseUser && session) {
      setSession(null);
      saveSession(null);
    }
  }, [authReady, firebaseUser, session]);

  // Sync changes across browser tabs if Admin ERP and Mobile Banking are opened side-by-side
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'radha_pyaari_erp_db_v2' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue) as AppDatabase;
          dbRef.current = parsed;
          setDb(parsed);
        } catch {
          // ignore corrupt external update
        }
      }
      if (e.key === 'radha_pyaari_session_v2') {
        setSession(e.newValue ? JSON.parse(e.newValue) : null);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const notify = useCallback((message: string, type: ToastItem['type'] = 'success') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Load once from Firebase RTDB every time the app opens and cache to localStorage; updates happen on actions only
  useEffect(() => {
    if (!firebaseUser || rtdbSeedAttemptedRef.current) return;
    rtdbSeedAttemptedRef.current = true;

    const isAdminUser =
      (firebaseUser.email ?? '').toLowerCase() === dbRef.current.admin.email.toLowerCase();

    fetchDatabaseFromRTDB()
      .then((remoteDb) => {
        if (remoteDb) {
          dbRef.current = remoteDb;
          setDb(remoteDb);
          saveDatabase(remoteDb);
          if (isAdminUser) {
            const indexKey = JSON.stringify(buildStaffAuthIndex(remoteDb.staff));
            if (indexKey !== lastSyncedStaffAuthRef.current) {
              lastSyncedStaffAuthRef.current = indexKey;
              syncStaffAuthIndexToRTDB(remoteDb.staff).catch(() => {});
            }
          }
        } else if (isAdminUser) {
          pushDatabaseToRTDB(dbRef.current).catch((err) => {
            notify(
              `Firebase Realtime DB write failed: ${
                err instanceof Error ? err.message : 'check database rules'
              }`,
              'error'
            );
          });
          syncStaffAuthIndexToRTDB(dbRef.current.staff).catch(() => {});
        }
      })
      .catch(() => {
        // Local cache remains active
      });
  }, [firebaseUser, notify]);

  // Realtime sync ONLY for staff attendance so QR scans show live on staff & admin screens
  useEffect(() => {
    if (!firebaseUser) return;
    let isFirstSnapshot = true;
    const unsubscribe = subscribeAttendanceFromRTDB((remoteAttendance) => {
      const prevAttendance = dbRef.current.attendance ?? [];
      if (!isFirstSnapshot && session?.role === UserRole.Staff) {
        const today = localDateISO();
        const prevMine = prevAttendance.find(
          (a) => a.staffId === session.userId && a.date === today
        );
        const nextMine = remoteAttendance.find(
          (a) => a.staffId === session.userId && a.date === today
        );
        if (nextMine && (!prevMine?.checkInTime && nextMine.checkInTime)) {
          notify(
            nextMine.isLate
              ? `Check-In marked LATE (${nextMine.lateMinutes}m · Deduction ₹${nextMine.lateDeduction}).`
              : 'Check-In marked On Time!',
            nextMine.isLate ? 'info' : 'success'
          );
        } else if (nextMine && (!prevMine?.checkOutTime && nextMine.checkOutTime)) {
          notify('Check-Out marked!', 'success');
        }
      }
      isFirstSnapshot = false;
      const nextDb: AppDatabase = { ...dbRef.current, attendance: remoteAttendance };
      dbRef.current = nextDb;
      setDb(nextDb);
      saveDatabase(nextDb);
    });
    return () => {
      unsubscribe();
    };
  }, [firebaseUser, session?.role, session?.userId, notify]);

  const commitDbAsync = useCallback(
    async (updater: (prev: AppDatabase) => AppDatabase): Promise<AppDatabase> => {
      const committed = await updateDatabaseInRTDB(updater, dbRef.current);
      dbRef.current = committed;
      setDb(committed);
      saveDatabase(committed);
      return committed;
    },
    []
  );

  const commitDb = useCallback(
    (updater: (prev: AppDatabase) => AppDatabase) => {
      commitDbAsync(updater).catch((err) => {
        notify(
          `Could not save to Firebase Realtime DB: ${
            err instanceof Error ? err.message : 'check database rules'
          }`,
          'error'
        );
      });
    },
    [commitDbAsync, notify]
  );

  const getMemberById = useCallback(
    (id: string) => db.members.find((m) => m.id === id),
    [db.members]
  );

  const getStaffById = useCallback(
    (id: string) => db.staff.find((s) => s.id === id),
    [db.staff]
  );

  const computeStaffCommission = useCallback(
    (amount: number): number => {
      if (session?.role !== UserRole.Staff || amount <= 0) return 0;
      const staffRec = dbRef.current.staff.find((s) => s.id === session.userId);
      if (!staffRec || !staffRec.commissionRate) return 0;
      return Math.round(((amount * staffRec.commissionRate) / 100) * 100) / 100;
    },
    [session]
  );

  // AUTH
  const loginAdmin = useCallback(async (email: string, password: string) => {
    const normalized = email.trim().toLowerCase();
    const expectedAdminEmail = dbRef.current.admin.email.toLowerCase();

    if (normalized !== expectedAdminEmail) {
      return { ok: false, error: 'This email is not registered as an administrator.' };
    }

    try {
      await signInWithEmailAndPassword(auth, normalized, password);
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      // Auto-create the default admin account in Firebase Auth if it doesn't exist yet
      if (
        (code === 'auth/user-not-found' || code === 'auth/invalid-credential') &&
        password === dbRef.current.admin.password
      ) {
        try {
          await createUserWithEmailAndPassword(auth, normalized, password);
        } catch (createErr) {
          return { ok: false, error: formatFirebaseAuthError(createErr) };
        }
      } else {
        return { ok: false, error: formatFirebaseAuthError(err) };
      }
    }

    try {
      const remoteDb = await fetchDatabaseFromRTDB();
      if (remoteDb) {
        dbRef.current = remoteDb;
        setDb(remoteDb);
        saveDatabase(remoteDb);
      } else {
        await pushDatabaseToRTDB(dbRef.current);
      }
      const indexKey = JSON.stringify(buildStaffAuthIndex(dbRef.current.staff));
      lastSyncedStaffAuthRef.current = indexKey;
      syncStaffAuthIndexToRTDB(dbRef.current.staff).catch(() => {
        // Non-fatal if RTDB rules have not been updated for staffAuth yet
      });
    } catch (err) {
      notify(
        `Signed in, but Realtime DB sync failed: ${
          err instanceof Error ? err.message : 'check RTDB rules'
        }`,
        'error'
      );
    }

    const nextSession: AuthSession = {
      role: UserRole.Admin,
      userId: 'ADMIN',
      name: dbRef.current.admin.name,
      email: dbRef.current.admin.email,
      loggedInAt: new Date().toISOString(),
    };
    setSession(nextSession);
    saveSession(nextSession);
    return { ok: true };
  }, [notify]);

  const loginStaff = useCallback(
    async (email: string, password: string) => {
      const normalized = email.trim().toLowerCase();
      if (!normalized || !password) {
        return { ok: false, error: 'Enter both your staff email address and password.' };
      }

      try {
        await signInWithEmailAndPassword(auth, normalized, password);
      } catch (err) {
        return { ok: false, error: formatFirebaseAuthError(err) };
      }

      let currentDb = dbRef.current;
      let rtdbReadError: string | null = null;
      try {
        const remoteDb = await fetchDatabaseFromRTDB();
        if (remoteDb) {
          currentDb = remoteDb;
          dbRef.current = remoteDb;
          setDb(remoteDb);
          saveDatabase(remoteDb);
        }
      } catch (err) {
        rtdbReadError = err instanceof Error ? err.message : 'Permission denied';
        notify(
          `Signed in, but could not load records from Realtime DB: ${rtdbReadError}`,
          'error'
        );
      }

      const staffMember = currentDb.staff.find(
        (s) => (s.email ?? '').trim().toLowerCase() === normalized
      );
      if (!staffMember) {
        await firebaseSignOut(auth);
        return {
          ok: false,
          error: rtdbReadError
            ? `No Firebase Realtime DB access (${rtdbReadError}). Update your Realtime Database rules to allow staff accounts.`
            : 'No staff profile found for this email. Ask the administrator to provision your staff account.',
        };
      }
      if (staffMember.status === StaffStatus.Inactive) {
        await firebaseSignOut(auth);
        return {
          ok: false,
          error: 'This staff account is currently inactive. Contact the administrator.',
        };
      }

      const nextSession: AuthSession = {
        role: UserRole.Staff,
        userId: staffMember.id,
        name: staffMember.fullName,
        email: staffMember.email,
        loggedInAt: new Date().toISOString(),
      };
      setSession(nextSession);
      saveSession(nextSession);
      return { ok: true };
    },
    [notify]
  );

  const loginAsStaff = useCallback(
    (staffId: string) => {
      if (session?.role !== UserRole.Admin) {
        return { ok: false, error: 'Only Admin can switch to a staff account.' };
      }
      const staffMember = dbRef.current.staff.find((s) => s.id === staffId);
      if (!staffMember) {
        return { ok: false, error: 'Staff account not found.' };
      }
      const nextSession: AuthSession = {
        role: UserRole.Staff,
        userId: staffMember.id,
        name: staffMember.fullName,
        email: staffMember.email,
        loggedInAt: new Date().toISOString(),
        impersonatedByAdmin: true,
      };
      setSession(nextSession);
      saveSession(nextSession);
      notify(`Logged in as ${staffMember.fullName} (${staffMember.id}).`);
      return { ok: true };
    },
    [session, notify]
  );

  const loginAsMember = useCallback(
    (memberId: string) => {
      if (session?.role !== UserRole.Admin) {
        return { ok: false, error: 'Only Admin can switch to a customer account.' };
      }
      const member = dbRef.current.members.find((m) => m.id === memberId);
      if (!member) {
        return { ok: false, error: 'Customer account not found.' };
      }
      const nextSession: AuthSession = {
        role: UserRole.Member,
        userId: member.id,
        name: member.fullName,
        email: member.email,
        loggedInAt: new Date().toISOString(),
        impersonatedByAdmin: true,
      };
      setSession(nextSession);
      saveSession(nextSession);
      notify(`Logged in as ${member.fullName} (${member.id}).`);
      return { ok: true };
    },
    [session, notify]
  );

  const returnToAdmin = useCallback(() => {
    const nextSession: AuthSession = {
      role: UserRole.Admin,
      userId: 'ADMIN',
      name: dbRef.current.admin.name,
      email: dbRef.current.admin.email,
      loggedInAt: new Date().toISOString(),
    };
    setSession(nextSession);
    saveSession(nextSession);
    notify('Returned to Admin ERP.', 'info');
  }, [notify]);

  const loginMember = useCallback(async (email: string, password: string) => {
    const normalized = email.trim().toLowerCase();
    if (!normalized || !password) {
      return { ok: false, error: 'Enter both your email address and password.' };
    }

    try {
      await signInWithEmailAndPassword(auth, normalized, password);
    } catch (err) {
      return { ok: false, error: formatFirebaseAuthError(err) };
    }

    let currentDb = dbRef.current;
    let rtdbReadError: string | null = null;
    try {
      const remoteDb = await fetchDatabaseFromRTDB();
      if (remoteDb) {
        currentDb = remoteDb;
        dbRef.current = remoteDb;
        setDb(remoteDb);
        saveDatabase(remoteDb);
      }
    } catch (err) {
      rtdbReadError = err instanceof Error ? err.message : 'Permission denied';
      notify(
        `Signed in, but could not load account data from Realtime DB: ${rtdbReadError}`,
        'error'
      );
    }

    const member = currentDb.members.find(
      (m) => (m.email ?? '').trim().toLowerCase() === normalized
    );
    if (!member) {
      await firebaseSignOut(auth);
      return {
        ok: false,
        error: rtdbReadError
          ? `No Firebase Realtime DB access (${rtdbReadError}). Update your Realtime Database rules.`
          : 'No member profile found for this email in the database. Ask the administrator to complete your registration.',
      };
    }
    if (member.status === MemberStatus.Inactive) {
      await firebaseSignOut(auth);
      return { ok: false, error: 'This membership is currently inactive. Contact the branch.' };
    }

    const cred = currentDb.credentials.find(
      (c) =>
        (c.email ?? '').trim().toLowerCase() === normalized || c.memberId === member.id
    );

    const nextSession: AuthSession = {
      role: UserRole.Member,
      userId: member.id,
      name: member.fullName,
      email: member.email,
      loggedInAt: new Date().toISOString(),
    };
    setSession(nextSession);
    saveSession(nextSession);
    return { ok: true, firstTime: cred ? !cred.firstLoginCompleted : false };
  }, [notify]);

  const completeMemberPasswordChange = useCallback(
    async (memberId: string, newPassword: string) => {
      if (!auth.currentUser) {
        return { ok: false, error: 'Please sign in again before changing your password.' };
      }
      try {
        await updatePassword(auth.currentUser, newPassword);
      } catch (err) {
        const msg = formatFirebaseAuthError(err);
        notify(msg, 'error');
        return { ok: false, error: msg };
      }

      const next: AppDatabase = {
        ...dbRef.current,
        credentials: dbRef.current.credentials.map((c) =>
          c.memberId === memberId
            ? { ...c, password: newPassword, firstLoginCompleted: true }
            : c
        ),
      };
      dbRef.current = next;
      setDb(next);
      saveDatabase(next);
      pushDatabaseToRTDB(next).catch(() => {
        // Members may not have write access under locked admin-only RTDB rules
      });
      notify('Your password has been updated.');
      return { ok: true };
    },
    [notify]
  );

  const logout = useCallback(async () => {
    setSession(null);
    saveSession(null);
    try {
      await firebaseSignOut(auth);
    } catch {
      // ignore sign-out error
    }
  }, []);

  // STAFF
  const registerStaff = useCallback(
    async (
      data: Omit<StaffMember, 'id' | 'createdAt' | 'avatarColor'>,
      initialPassword: string
    ): Promise<RegisterStaffResult> => {
      const normalizedEmail = (data.email ?? '').trim().toLowerCase();
      if (!normalizedEmail) {
        return { ok: false, error: 'Email address is required for staff login.' };
      }
      if (normalizedEmail === dbRef.current.admin.email.toLowerCase()) {
        return { ok: false, error: 'This email is already used by the administrator account.' };
      }
      if (
        dbRef.current.staff.some(
          (s) => (s.email ?? '').trim().toLowerCase() === normalizedEmail
        )
      ) {
        return { ok: false, error: 'A staff account with this email already exists.' };
      }
      if (initialPassword.length < 6) {
        return { ok: false, error: 'Password must be at least 6 characters long.' };
      }

      const currentUser = auth.currentUser;
      const expectedAdminEmail = dbRef.current.admin.email.toLowerCase();
      if (!currentUser) {
        return {
          ok: false,
          error: 'Your Firebase Admin session expired. Please log out and sign back into Admin.',
        };
      }
      if ((currentUser.email ?? '').toLowerCase() !== expectedAdminEmail) {
        return {
          ok: false,
          error: `Signed into Firebase as ${currentUser.email ?? 'unknown'}, not Admin (${expectedAdminEmail}). Please log out and sign in as Admin.`,
        };
      }

      let authUid: string;
      try {
        authUid = await createMemberAuthUser(normalizedEmail, initialPassword, true);
      } catch (err) {
        return { ok: false, error: formatFirebaseAuthError(err) };
      }

      const { id, nextCounter } = nextStaffId(dbRef.current);
      const staffMember: StaffMember = {
        ...data,
        email: normalizedEmail,
        authUid,
        id,
        avatarColor: pickAvatarColor(dbRef.current.staff.length + 2),
        createdAt: new Date().toISOString(),
      };

      try {
        const nextDb = await commitDbAsync((prev) => {
          const emailExists = prev.staff.some(
            (s) => (s.email ?? '').trim().toLowerCase() === normalizedEmail
          );
          if (emailExists) return prev;
          const seq = nextStaffId(prev);
          const mergedStaff: StaffMember = {
            ...staffMember,
            id: prev.staff.some((s) => s.id === staffMember.id) ? seq.id : staffMember.id,
          };
          return {
            ...prev,
            staff: [mergedStaff, ...prev.staff],
            counters: {
              ...prev.counters,
              staff: Math.max(prev.counters.staff ?? 100, seq.nextCounter, nextCounter),
            },
          };
        });
        const indexKey = JSON.stringify(buildStaffAuthIndex(nextDb.staff));
        lastSyncedStaffAuthRef.current = indexKey;
        syncStaffAuthIndexToRTDB(nextDb.staff).catch(() => {
          // Non-fatal if RTDB rules have not been updated for staffAuth yet
        });
        const savedStaff =
          nextDb.staff.find((s) => (s.email ?? '').trim().toLowerCase() === normalizedEmail) ??
          staffMember;
        return { ok: true, staff: savedStaff };
      } catch (err) {
        const signedInAs = auth.currentUser?.email ?? 'none';
        return {
          ok: false,
          error: `Firebase Auth user is ready, but saving staff record to Realtime DB failed (signed in as ${signedInAs}): ${
            err instanceof Error ? err.message : 'check RTDB rules'
          }. Check that your Realtime Database rules are published in Firebase Console.`,
        };
      }
    },
    [commitDbAsync]
  );

  const updateStaff = useCallback(
    (staffId: string, updates: Partial<StaffMember>) => {
      commitDbAsync((prev) => ({
        ...prev,
        staff: prev.staff.map((s) => (s.id === staffId ? { ...s, ...updates } : s)),
      }))
        .then((nextDb) => {
          const indexKey = JSON.stringify(buildStaffAuthIndex(nextDb.staff));
          lastSyncedStaffAuthRef.current = indexKey;
          syncStaffAuthIndexToRTDB(nextDb.staff).catch(() => {});
          notify('Staff account updated.');
        })
        .catch((err) => {
          notify(
            `Could not update staff in Firebase Realtime DB: ${
              err instanceof Error ? err.message : 'check database rules'
            }`,
            'error'
          );
        });
    },
    [commitDbAsync, notify]
  );

  const toggleStaffStatus = useCallback(
    (staffId: string) => {
      commitDbAsync((prev) => ({
        ...prev,
        staff: prev.staff.map((s) =>
          s.id === staffId
            ? {
                ...s,
                status: s.status === StaffStatus.Active ? StaffStatus.Inactive : StaffStatus.Active,
              }
            : s
        ),
      }))
        .then((nextDb) => {
          const indexKey = JSON.stringify(buildStaffAuthIndex(nextDb.staff));
          lastSyncedStaffAuthRef.current = indexKey;
          syncStaffAuthIndexToRTDB(nextDb.staff).catch(() => {});
        })
        .catch((err) => {
          notify(
            `Could not update staff status in Firebase Realtime DB: ${
              err instanceof Error ? err.message : 'check database rules'
            }`,
            'error'
          );
        });
    },
    [commitDbAsync, notify]
  );

  const verifyAdminPassword = useCallback(
    async (password: string): Promise<{ ok: boolean; error?: string }> => {
      if (session?.role !== UserRole.Admin) {
        return { ok: false, error: 'Only Admin can perform this action.' };
      }
      if (!password) {
        return { ok: false, error: 'Enter Admin password.' };
      }
      const currentUser = auth.currentUser;
      const adminEmail = dbRef.current.admin.email;
      if (
        currentUser &&
        (currentUser.email ?? '').toLowerCase() === adminEmail.toLowerCase()
      ) {
        try {
          const cred = EmailAuthProvider.credential(adminEmail, password);
          await reauthenticateWithCredential(currentUser, cred);
          return { ok: true };
        } catch (err) {
          const code =
            err && typeof err === 'object' && 'code' in err
              ? String((err as { code: unknown }).code)
              : '';
          if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
            return { ok: false, error: 'Incorrect Admin password.' };
          }
          return { ok: false, error: formatFirebaseAuthError(err) };
        }
      }
      if (password === dbRef.current.admin.password) {
        return { ok: true };
      }
      return { ok: false, error: 'Incorrect Admin password.' };
    },
    [session]
  );

  const deleteStaff = useCallback(
    async (staffId: string, adminPassword: string) => {
      const check = await verifyAdminPassword(adminPassword);
      if (!check.ok) return check;
      try {
        const nextDb = await commitDbAsync((prev) => ({
          ...prev,
          staff: prev.staff.filter((s) => s.id !== staffId),
          members: prev.members.map((m) =>
            m.assignedStaffId === staffId
              ? { ...m, assignedStaffId: undefined, assignedStaffName: undefined }
              : m
          ),
        }));
        const indexKey = JSON.stringify(buildStaffAuthIndex(nextDb.staff));
        lastSyncedStaffAuthRef.current = indexKey;
        syncStaffAuthIndexToRTDB(nextDb.staff).catch(() => {});
        notify('Staff account deleted.', 'info');
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : 'Could not delete staff from Firebase Realtime DB.',
        };
      }
    },
    [verifyAdminPassword, commitDbAsync, notify]
  );

  // MEMBERS
  const registerMember = useCallback(
    async (
      data: Omit<Member, 'id' | 'createdAt' | 'avatarColor'>,
      initialPassword: string
    ): Promise<RegisterMemberResult> => {
      const normalizedEmail = (data.email ?? '').trim().toLowerCase();
      if (!normalizedEmail) {
        return { ok: false, error: 'Email address is required for member login.' };
      }
      if (
        dbRef.current.members.some(
          (m) => (m.email ?? '').trim().toLowerCase() === normalizedEmail
        )
      ) {
        return { ok: false, error: 'A member with this email is already registered.' };
      }

      if (!auth.currentUser) {
        return {
          ok: false,
          error: 'Your Firebase session expired. Please log out and sign back in.',
        };
      }

      // 1. Create the user in Firebase Authentication (secondary app keeps Admin/Staff signed in)
      let authUid: string;
      try {
        authUid = await createMemberAuthUser(normalizedEmail, initialPassword, true);
      } catch (err) {
        return { ok: false, error: formatFirebaseAuthError(err) };
      }

      // 2. Save member record & credentials metadata to Realtime Database
      const { id, nextCounter } = nextMemberId(dbRef.current);
      const staffMember =
        data.assignedStaffId
          ? dbRef.current.staff.find((s) => s.id === data.assignedStaffId)
          : session?.role === UserRole.Staff
          ? dbRef.current.staff.find((s) => s.id === session.userId)
          : undefined;

      const member: Member = {
        ...data,
        email: normalizedEmail,
        id,
        avatarColor: pickAvatarColor(dbRef.current.members.length),
        assignedStaffId:
          data.assignedStaffId || (session?.role === UserRole.Staff ? session.userId : undefined),
        assignedStaffName:
          staffMember?.fullName ||
          data.assignedStaffName ||
          (session?.role === UserRole.Staff ? session.name : undefined),
        registeredById: session?.userId ?? 'ADMIN',
        registeredByName: session?.name ?? 'Admin',
        createdAt: new Date().toISOString(),
      };

      try {
        const nextDb = await commitDbAsync((prev) => {
          const emailExists = prev.members.some(
            (m) => (m.email ?? '').trim().toLowerCase() === normalizedEmail
          );
          if (emailExists) return prev;
          const seq = nextMemberId(prev);
          const mergedId = prev.members.some((m) => m.id === member.id) ? seq.id : member.id;
          const mergedMember: Member = { ...member, id: mergedId };
          return {
            ...prev,
            members: [mergedMember, ...prev.members],
            credentials: [
              ...prev.credentials,
              {
                memberId: mergedId,
                email: normalizedEmail,
                authUid,
                password: initialPassword,
                firstLoginCompleted: false,
                createdAt: new Date().toISOString(),
              },
            ],
            counters: {
              ...prev.counters,
              member: Math.max(prev.counters.member ?? 100, seq.nextCounter, nextCounter),
            },
          };
        });
        const savedMember =
          nextDb.members.find((m) => (m.email ?? '').trim().toLowerCase() === normalizedEmail) ??
          member;
        return { ok: true, member: savedMember };
      } catch (err) {
        const signedInAs = auth.currentUser?.email ?? 'none';
        return {
          ok: false,
          error: `Firebase Auth user is ready, but saving to Realtime Database failed (signed in as ${signedInAs}): ${
            err instanceof Error ? err.message : 'check RTDB rules'
          }. Check that your Realtime Database rules are published in Firebase Console.`,
        };
      }
    },
    [commitDbAsync, session]
  );

  const updateMember = useCallback(
    (memberId: string, updates: Partial<Member>) => {
      commitDb((prev) => ({
        ...prev,
        members: prev.members.map((m) => (m.id === memberId ? { ...m, ...updates } : m)),
        credentials:
          updates.email !== undefined
            ? prev.credentials.map((c) =>
                c.memberId === memberId
                  ? { ...c, email: updates.email!.trim().toLowerCase() }
                  : c
              )
            : prev.credentials,
      }));
      notify('Member record updated.');
    },
    [commitDb, notify]
  );

  const updateMemberPassword = useCallback(
    async (
      memberId: string,
      newPassword: string,
      currentPasswordOverride?: string
    ): Promise<{ ok: boolean; error?: string }> => {
      if (session?.role !== UserRole.Admin) {
        return { ok: false, error: 'Only Admin can change member passwords.' };
      }
      if (!newPassword || newPassword.length < 6) {
        return { ok: false, error: 'New password must be at least 6 characters.' };
      }
      const member = dbRef.current.members.find((m) => m.id === memberId);
      if (!member) {
        return { ok: false, error: 'Member not found.' };
      }
      const cred = dbRef.current.credentials.find((c) => c.memberId === memberId);
      const email = (member.email || cred?.email || '').trim().toLowerCase();
      if (!email) {
        return { ok: false, error: 'Member has no login email configured.' };
      }
      const currentPassword = (currentPasswordOverride ?? '').trim() || cred?.password || '';
      if (!currentPassword) {
        return {
          ok: false,
          error:
            'Current password is not stored for this member. Enter their current password to update it directly.',
        };
      }

      try {
        await changeMemberAuthPassword(email, currentPassword, newPassword);
      } catch (err) {
        return { ok: false, error: formatFirebaseAuthError(err) };
      }

      try {
        await commitDbAsync((prev) => {
          const exists = prev.credentials.some((c) => c.memberId === memberId);
          return {
            ...prev,
            credentials: exists
              ? prev.credentials.map((c) =>
                  c.memberId === memberId
                    ? { ...c, email, password: newPassword, firstLoginCompleted: true }
                    : c
                )
              : [
                  ...prev.credentials,
                  {
                    memberId,
                    email,
                    password: newPassword,
                    firstLoginCompleted: true,
                    createdAt: new Date().toISOString(),
                  },
                ],
          };
        });
      } catch (err) {
        return {
          ok: false,
          error: `Firebase Auth password changed, but saving to Realtime DB failed: ${
            err instanceof Error ? err.message : 'check RTDB rules'
          }`,
        };
      }

      notify(`Password updated for ${member.fullName}.`);
      return { ok: true };
    },
    [session, commitDbAsync, notify]
  );

  const resetAllMemberPasswords = useCallback(
    async (prefix = 'RP-MEM-', startNumber = 1) => {
      if (session?.role !== UserRole.Admin) {
        return {
          ok: false,
          updated: 0,
          skipped: 0,
          failed: [],
          error: 'Only Admin can reset all member passwords.',
        };
      }

      const sortedMembers = [...dbRef.current.members].sort((a, b) =>
        a.id.localeCompare(b.id)
      );
      const credByMember = new Map(
        dbRef.current.credentials.map((c) => [c.memberId, c])
      );

      let updated = 0;
      let skipped = 0;
      const failed: { memberId: string; name: string; reason: string }[] = [];
      const updatedPasswords: Record<string, { email: string; password: string }> = {};

      for (let i = 0; i < sortedMembers.length; i += 1) {
        const m = sortedMembers[i];
        const cred = credByMember.get(m.id);
        const email = (m.email || cred?.email || '').trim().toLowerCase();
        const targetPassword = `${prefix}${String(startNumber + i).padStart(3, '0')}`;

        if (!email || !cred?.password) {
          skipped += 1;
          continue;
        }
        if (cred.password === targetPassword) {
          updatedPasswords[m.id] = { email, password: targetPassword };
          updated += 1;
          continue;
        }
        try {
          await changeMemberAuthPassword(email, cred.password, targetPassword);
          updatedPasswords[m.id] = { email, password: targetPassword };
          updated += 1;
        } catch (err) {
          failed.push({
            memberId: m.id,
            name: m.fullName,
            reason: formatFirebaseAuthError(err),
          });
        }
      }

      if (Object.keys(updatedPasswords).length > 0) {
        try {
          await commitDbAsync((prev) => ({
            ...prev,
            credentials: prev.credentials.map((c) => {
              const nextEntry = updatedPasswords[c.memberId];
              return nextEntry
                ? {
                    ...c,
                    email: nextEntry.email,
                    password: nextEntry.password,
                    firstLoginCompleted: true,
                  }
                : c;
            }),
          }));
        } catch (err) {
          return {
            ok: false,
            updated,
            skipped,
            failed,
            error: `Updated Firebase Auth for ${updated} member(s), but saving to Realtime DB failed: ${
              err instanceof Error ? err.message : 'check RTDB rules'
            }`,
          };
        }
      }

      return { ok: true, updated, skipped, failed };
    },
    [session, commitDbAsync]
  );

  const toggleMemberStatus = useCallback(
    (memberId: string) => {
      commitDb((prev) => ({
        ...prev,
        members: prev.members.map((m) =>
          m.id === memberId
            ? {
                ...m,
                status:
                  m.status === MemberStatus.Active ? MemberStatus.Inactive : MemberStatus.Active,
              }
            : m
        ),
      }));
    },
    [commitDb]
  );

  const deleteMember = useCallback(
    async (memberId: string, adminPassword: string) => {
      const check = await verifyAdminPassword(adminPassword);
      if (!check.ok) return check;
      try {
        await commitDbAsync((prev) => ({
          ...prev,
          members: prev.members.filter((m) => m.id !== memberId),
          credentials: prev.credentials.filter((c) => c.memberId !== memberId),
          savingsAccounts: prev.savingsAccounts.filter((a) => a.memberId !== memberId),
          mdAccounts: prev.mdAccounts.filter((a) => a.memberId !== memberId),
          fdAccounts: prev.fdAccounts.filter((a) => a.memberId !== memberId),
          rdAccounts: prev.rdAccounts.filter((a) => a.memberId !== memberId),
        }));
        notify('Member and linked deposit accounts deleted.', 'info');
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : 'Could not delete member from Firebase Realtime DB.',
        };
      }
    },
    [verifyAdminPassword, commitDbAsync, notify]
  );

  // SAVINGS
  const openSavingsAccount = useCallback(
    (input: {
      memberId: string;
      openingDate: string;
      initialDeposit: number;
      status: AccountStatus;
      remarks?: string;
      paymentMode?: PaymentMode;
    }) => {
      const member = db.members.find((m) => m.id === input.memberId);
      const { accountNumber, nextCounter } = nextAccountNumber(db, 'savings');
      const account: SavingsAccount = {
        id: `sb-${Date.now()}`,
        accountNumber,
        memberId: input.memberId,
        openingDate: input.openingDate,
        balance: Math.max(0, input.initialDeposit),
        status: input.status,
        remarks: input.remarks,
        interestRate:
          member?.memberCategory === MemberCategory.SeniorCitizen
            ? db.settings.seniorCitizenSavingsInterestRate ?? db.settings.savingsInterestRate
            : db.settings.savingsInterestRate,
        openedById: session?.userId ?? 'ADMIN',
        openedByName: session?.name ?? 'Admin',
        createdAt: new Date().toISOString(),
      };
      let transaction: TransactionRecord | undefined;
      let txnCounter = db.counters.txn;
      if (input.initialDeposit > 0) {
        const res = nextTxnRef(db);
        txnCounter = res.nextCounter;
        transaction = {
          id: `txn-${Date.now()}`,
          referenceNo: res.ref,
          memberId: input.memberId,
          memberName: member?.fullName ?? input.memberId,
          accountNumber,
          accountType: 'SB',
          type: TransactionType.SavingsDeposit,
          direction: 'credit',
          amount: input.initialDeposit,
          paymentMode: input.paymentMode ?? 'Cash',
          balanceAfter: input.initialDeposit,
          dateTime: new Date().toISOString(),
          status: TransactionStatus.Completed,
          processedBy: session?.name ?? 'Admin',
          processedById: session?.userId ?? 'ADMIN',
          commissionEarned: computeStaffCommission(input.initialDeposit),
          remarks: 'Initial account opening deposit',
        };
      }
      commitDb((prev) => {
        const sbSeq = prev.savingsAccounts.some((a) => a.accountNumber === account.accountNumber)
          ? nextAccountNumber(prev, 'savings')
          : { accountNumber: account.accountNumber, nextCounter };
        const mergedAccount =
          sbSeq.accountNumber === account.accountNumber
            ? account
            : { ...account, accountNumber: sbSeq.accountNumber };
        const mergedTxn = transaction
          ? prev.transactions.some((t) => t.referenceNo === transaction!.referenceNo)
            ? (() => {
                const tSeq = nextTxnRef(prev);
                txnCounter = Math.max(txnCounter, tSeq.nextCounter);
                return {
                  ...transaction!,
                  referenceNo: tSeq.ref,
                  accountNumber: mergedAccount.accountNumber,
                };
              })()
            : { ...transaction!, accountNumber: mergedAccount.accountNumber }
          : undefined;
        const nextTxns = mergedTxn ? [mergedTxn, ...prev.transactions] : prev.transactions;
        const closingMap = computeMonthlyClosingMap(mergedAccount, nextTxns);
        const accountWithClosings: SavingsAccount = {
          ...mergedAccount,
          monthlyClosingBalances: closingMap,
        };
        return {
          ...prev,
          savingsAccounts: [accountWithClosings, ...prev.savingsAccounts],
          transactions: nextTxns,
          counters: {
            ...prev.counters,
            savings: Math.max(prev.counters.savings ?? 100, sbSeq.nextCounter, nextCounter),
            txn: Math.max(prev.counters.txn ?? 1000, txnCounter),
          },
        };
      });
      return { account, transaction };
    },
    [db, commitDb, session, computeStaffCommission]
  );

  const savingsDeposit = useCallback(
    (
      accountId: string,
      amount: number,
      remarks?: string,
      paymentMode: PaymentMode = 'Cash',
      date?: string
    ): TransactionRecord | null => {
      const acc = db.savingsAccounts.find((a) => a.id === accountId);
      if (!acc || amount <= 0) return null;
      const member = db.members.find((m) => m.id === acc.memberId);
      const newBalance = acc.balance + amount;
      const { ref, nextCounter } = nextTxnRef(db);
      const dateTime =
        date && date !== todayISO() ? `${date}T12:00:00.000Z` : new Date().toISOString();
      const txn: TransactionRecord = {
        id: `txn-${Date.now()}`,
        referenceNo: ref,
        memberId: acc.memberId,
        memberName: member?.fullName ?? acc.memberId,
        accountNumber: acc.accountNumber,
        accountType: 'SB',
        type: TransactionType.SavingsDeposit,
        direction: 'credit',
        amount,
        paymentMode,
        balanceAfter: newBalance,
        dateTime,
        status: TransactionStatus.Completed,
        processedBy: session?.name ?? 'Admin',
        processedById: session?.userId ?? 'ADMIN',
        commissionEarned: computeStaffCommission(amount),
        remarks: remarks || 'Cash deposit',
      };
      commitDb((prev) => {
        const target = prev.savingsAccounts.find((a) => a.id === accountId);
        const latestBalance = (target?.balance ?? acc.balance) + amount;
        const tSeq = prev.transactions.some((t) => t.referenceNo === txn.referenceNo)
          ? nextTxnRef(prev)
          : { ref: txn.referenceNo, nextCounter };
        const mergedTxn = { ...txn, referenceNo: tSeq.ref, balanceAfter: latestBalance };
        const nextTxns = [mergedTxn, ...prev.transactions];
        return {
          ...prev,
          savingsAccounts: prev.savingsAccounts.map((a) => {
            if (a.id !== accountId) return a;
            const updatedAcc = { ...a, balance: latestBalance };
            return {
              ...updatedAcc,
              monthlyClosingBalances: computeMonthlyClosingMap(updatedAcc, nextTxns),
            };
          }),
          transactions: nextTxns,
          counters: {
            ...prev.counters,
            txn: Math.max(prev.counters.txn ?? 1000, tSeq.nextCounter, nextCounter),
          },
        };
      });
      return txn;
    },
    [db, commitDb, session, computeStaffCommission]
  );

  const savingsWithdraw = useCallback(
    (accountId: string, amount: number, remarks?: string, date?: string) => {
      const acc = db.savingsAccounts.find((a) => a.id === accountId);
      if (!acc) return { ok: false, error: 'Account not found.' };
      if (acc.status !== AccountStatus.Active) {
        return { ok: false, error: `Cannot withdraw while account is ${acc.status}.` };
      }
      if (amount <= 0) return { ok: false, error: 'Enter a valid withdrawal amount.' };
      const lienHeld = acc.lienRemaining ?? acc.lienAmount ?? 0;
      const availableBalance = Math.max(0, acc.balance - lienHeld);
      if (amount > availableBalance) {
        return {
          ok: false,
          error:
            lienHeld > 0
              ? `Insufficient available balance. ₹${lienHeld.toLocaleString('en-IN')} is held under lien (Available: ₹${availableBalance.toLocaleString('en-IN')}).`
              : 'Insufficient balance in this savings account.',
        };
      }
      const member = db.members.find((m) => m.id === acc.memberId);
      const newBalance = acc.balance - amount;
      const { ref, nextCounter } = nextTxnRef(db);
      const dateTime =
        date && date !== todayISO() ? `${date}T12:00:00.000Z` : new Date().toISOString();
      const txn: TransactionRecord = {
        id: `txn-${Date.now()}`,
        referenceNo: ref,
        memberId: acc.memberId,
        memberName: member?.fullName ?? acc.memberId,
        accountNumber: acc.accountNumber,
        accountType: 'SB',
        type: TransactionType.SavingsWithdrawal,
        direction: 'debit',
        amount,
        balanceAfter: newBalance,
        dateTime,
        status: TransactionStatus.Completed,
        processedBy: session?.name ?? 'Admin',
        processedById: session?.userId ?? 'ADMIN',
        remarks: remarks || 'Branch withdrawal',
      };
      commitDb((prev) => {
        const target = prev.savingsAccounts.find((a) => a.id === accountId);
        const latestBalance = Math.max(0, (target?.balance ?? acc.balance) - amount);
        const tSeq = prev.transactions.some((t) => t.referenceNo === txn.referenceNo)
          ? nextTxnRef(prev)
          : { ref: txn.referenceNo, nextCounter };
        const mergedTxn = { ...txn, referenceNo: tSeq.ref, balanceAfter: latestBalance };
        const nextTxns = [mergedTxn, ...prev.transactions];
        return {
          ...prev,
          savingsAccounts: prev.savingsAccounts.map((a) => {
            if (a.id !== accountId) return a;
            const updatedAcc = { ...a, balance: latestBalance };
            return {
              ...updatedAcc,
              monthlyClosingBalances: computeMonthlyClosingMap(updatedAcc, nextTxns),
            };
          }),
          transactions: nextTxns,
          counters: {
            ...prev.counters,
            txn: Math.max(prev.counters.txn ?? 1000, tSeq.nextCounter, nextCounter),
          },
        };
      });
      return { ok: true, txn };
    },
    [db, commitDb, session]
  );

  const updateSavingsStatus = useCallback(
    (accountId: string, status: AccountStatus, remarks?: string) => {
      commitDb((prev) => ({
        ...prev,
        savingsAccounts: prev.savingsAccounts.map((a) =>
          a.id === accountId ? { ...a, status, remarks: remarks ?? a.remarks } : a
        ),
      }));
      notify(`Savings account status updated to ${status}.`);
    },
    [commitDb, notify]
  );

  const updateSavingsLien = useCallback(
    (
      accountId: string,
      lienAmount: number,
      remarks?: string,
      tenureValue?: number,
      tenureUnit?: LienTenureUnit,
      interestRate?: number
    ) => {
      const acc = dbRef.current.savingsAccounts.find((a) => a.id === accountId);
      if (!acc) return { ok: false, error: 'Savings account not found.' };
      const cleanAmount = Math.round((Number(lienAmount) || 0) * 100) / 100;
      if (cleanAmount < 0) {
        return { ok: false, error: 'Lien amount cannot be negative.' };
      }
      if (cleanAmount > acc.balance) {
        return {
          ok: false,
          error: `Lien amount cannot exceed account balance (₹${acc.balance.toLocaleString('en-IN')}).`,
        };
      }
      const lienRate =
        interestRate !== undefined && Number.isFinite(Number(interestRate)) && Number(interestRate) >= 0
          ? Number(interestRate)
          : dbRef.current.settings.savingsLienInterestRate ?? 18;
      const cleanTenureVal = Math.max(1, Math.round(Number(tenureValue) || 1));
      const cleanTenureUnit: LienTenureUnit = tenureUnit || 'Months';
      const startISO = todayISO();
      const endISO = calculateLienEndDate(startISO, cleanTenureVal, cleanTenureUnit);
      commitDb((prev) => ({
        ...prev,
        savingsAccounts: prev.savingsAccounts.map((a) =>
          a.id === accountId
            ? {
                ...a,
                lienAmount: cleanAmount,
                lienRemaining: cleanAmount,
                lienPaidAmount: 0,
                lienInterestPaid: 0,
                lienInterestRate: cleanAmount > 0 ? lienRate : undefined,
                lienTenureValue: cleanAmount > 0 ? cleanTenureVal : undefined,
                lienTenureUnit: cleanAmount > 0 ? cleanTenureUnit : undefined,
                lienDate: cleanAmount > 0 ? startISO : undefined,
                lienEndDate: cleanAmount > 0 ? endISO : undefined,
                lienRemarks: cleanAmount > 0 ? remarks?.trim() || undefined : undefined,
                lienPayments: cleanAmount > 0 ? [] : a.lienPayments,
              }
            : a
        ),
      }));
      notify(
        cleanAmount > 0
          ? `Lien of ₹${cleanAmount.toLocaleString('en-IN')} placed at ${lienRate}%/mo for ${formatLienTenure(cleanTenureVal, cleanTenureUnit)}.`
          : 'Savings lien released.'
      );
      return { ok: true };
    },
    [commitDb, notify]
  );

  const recordSavingsLienPayment = useCallback(
    (input: {
      accountId: string;
      principalPaid: number;
      interestPaid: number;
      remarks?: string;
      paymentMode?: PaymentMode;
      date?: string;
    }) => {
      const acc = dbRef.current.savingsAccounts.find((a) => a.id === input.accountId);
      if (!acc) return { ok: false, error: 'Savings account not found.' };
      const currentRemaining = acc.lienRemaining ?? acc.lienAmount ?? 0;
      if (currentRemaining <= 0) {
        return { ok: false, error: 'No active lien remaining on this account.' };
      }

      const principal = Math.round((Number(input.principalPaid) || 0) * 100) / 100;
      const interest = Math.round((Number(input.interestPaid) || 0) * 100) / 100;
      if (principal < 0 || interest < 0) {
        return { ok: false, error: 'Amounts cannot be negative.' };
      }
      if (principal + interest <= 0) {
        return { ok: false, error: 'Enter a principal or interest amount greater than zero.' };
      }
      if (principal > currentRemaining) {
        return {
          ok: false,
          error: `Principal paid cannot exceed remaining lien (₹${currentRemaining.toLocaleString('en-IN')}).`,
        };
      }

      const totalReceived = Math.round((principal + interest) * 100) / 100;
      const newRemaining = Math.max(0, Math.round((currentRemaining - principal) * 100) / 100);
      const newPaid = Math.round(((acc.lienPaidAmount ?? 0) + principal) * 100) / 100;
      const newInterestPaid = Math.round(((acc.lienInterestPaid ?? 0) + interest) * 100) / 100;
      const member = dbRef.current.members.find((m) => m.id === acc.memberId);
      const { ref, nextCounter } = nextTxnRef(dbRef.current);
      const nowIso =
        input.date && input.date !== todayISO()
          ? `${input.date}T12:00:00.000Z`
          : new Date().toISOString();

      const remarksText =
        input.remarks?.trim() ||
        `Lien Repayment · Principal ₹${principal.toLocaleString('en-IN')} + Interest ₹${interest.toLocaleString('en-IN')} (Remaining Lien: ₹${newRemaining.toLocaleString('en-IN')})`;

      const txn: TransactionRecord = {
        id: `txn-${Date.now()}`,
        referenceNo: ref,
        memberId: acc.memberId,
        memberName: member?.fullName ?? acc.memberId,
        accountNumber: acc.accountNumber,
        accountType: 'SB',
        type: TransactionType.LienCollection,
        direction: 'credit',
        amount: totalReceived,
        paymentMode: input.paymentMode ?? 'Cash',
        balanceAfter: acc.balance,
        dateTime: nowIso,
        status: TransactionStatus.Completed,
        processedBy: session?.name ?? 'Admin',
        processedById: session?.userId ?? 'ADMIN',
        lienPrincipalPaid: principal,
        lienInterestPaid: interest,
        lienRemainingAfter: newRemaining,
        remarks: remarksText,
      };

      const paymentRec: LienPaymentRecord = {
        id: `lp-${Date.now()}`,
        dateTime: nowIso,
        principalPaid: principal,
        interestPaid: interest,
        totalReceived,
        remainingAfter: newRemaining,
        transactionRef: ref,
        remarks: input.remarks?.trim() || undefined,
      };

      commitDb((prev) => {
        const tSeq = prev.transactions.some((t) => t.referenceNo === txn.referenceNo)
          ? nextTxnRef(prev)
          : { ref: txn.referenceNo, nextCounter };
        const mergedTxn = { ...txn, referenceNo: tSeq.ref };
        const mergedPayment = { ...paymentRec, transactionRef: tSeq.ref };
        return {
          ...prev,
          savingsAccounts: prev.savingsAccounts.map((a) =>
            a.id === input.accountId
              ? {
                  ...a,
                  lienRemaining: newRemaining,
                  lienPaidAmount: newPaid,
                  lienInterestPaid: newInterestPaid,
                  lienPayments: [mergedPayment, ...(a.lienPayments ?? [])],
                }
              : a
          ),
          transactions: [mergedTxn, ...prev.transactions],
          counters: {
            ...prev.counters,
            txn: Math.max(prev.counters.txn ?? 1000, tSeq.nextCounter, nextCounter),
          },
        };
      });

      notify(
        `Received ₹${totalReceived.toLocaleString('en-IN')} towards lien (Remaining: ₹${newRemaining.toLocaleString('en-IN')}).`
      );
      return { ok: true, txn };
    },
    [commitDb, notify, session]
  );

  const assignMembersToStaff = useCallback(
    (staffId: string, memberIds: string[]) => {
      const staffRec = dbRef.current.staff.find((s) => s.id === staffId);
      if (!staffRec) return;
      const selectedSet = new Set(memberIds);
      commitDb((prev) => ({
        ...prev,
        members: prev.members.map((m) => {
          if (selectedSet.has(m.id)) {
            return {
              ...m,
              assignedStaffId: staffRec.id,
              assignedStaffName: staffRec.fullName,
            };
          }
          if (m.assignedStaffId === staffId) {
            return {
              ...m,
              assignedStaffId: undefined,
              assignedStaffName: undefined,
            };
          }
          return m;
        }),
      }));
      notify(`Updated assigned members for ${staffRec.fullName}.`);
    },
    [commitDb, notify]
  );

  const saveSavingsMonthlyClosings = useCallback(
    (accountId: string) => {
      commitDb((prev) => ({
        ...prev,
        savingsAccounts: prev.savingsAccounts.map((a) =>
          a.id === accountId
            ? { ...a, monthlyClosingBalances: computeMonthlyClosingMap(a, prev.transactions) }
            : a
        ),
      }));
      notify('Monthly closing balances saved.');
    },
    [commitDb, notify]
  );

  const approveSavingsInterestCredit = useCallback(
    (input: {
      accountId: string;
      periodKey: string;
      periodLabel: string;
      totalMonthlyClosingBalances: number;
      annualInterestRate: number;
      interestAmount: number;
    }) => {
      if (session?.role !== UserRole.Admin) {
        return { ok: false, error: 'Only Admin can approve and credit savings interest.' };
      }
      const acc = dbRef.current.savingsAccounts.find((a) => a.id === input.accountId);
      if (!acc) return { ok: false, error: 'Savings account not found.' };
      if (acc.status === AccountStatus.Closed) {
        return { ok: false, error: 'Cannot credit interest to a closed account.' };
      }
      if ((acc.interestCredits ?? []).some((c) => c.periodKey === input.periodKey)) {
        return { ok: false, error: `Interest for ${input.periodLabel} has already been credited.` };
      }
      const amt = Math.round(input.interestAmount * 100) / 100;
      if (!Number.isFinite(amt) || amt <= 0) {
        return { ok: false, error: 'Calculated interest must be greater than zero.' };
      }

      const member = dbRef.current.members.find((m) => m.id === acc.memberId);
      const { ref, nextCounter } = nextTxnRef(dbRef.current);
      const newBalance = Math.round((acc.balance + amt) * 100) / 100;
      const nowIso = new Date().toISOString();

      const txn: TransactionRecord = {
        id: `txn-${Date.now()}`,
        referenceNo: ref,
        memberId: acc.memberId,
        memberName: member?.fullName ?? acc.memberId,
        accountNumber: acc.accountNumber,
        accountType: 'SB',
        type: TransactionType.InterestCredit,
        direction: 'credit',
        amount: amt,
        balanceAfter: newBalance,
        dateTime: nowIso,
        status: TransactionStatus.Completed,
        processedBy: session?.name ?? 'Admin',
        processedById: session?.userId ?? 'ADMIN',
        remarks: `Savings Interest Credit · ${input.periodLabel} @ ${input.annualInterestRate}% p.a.`,
      };

      const creditRecord: SavingsInterestCreditRecord = {
        id: `int-${Date.now()}`,
        periodKey: input.periodKey,
        periodLabel: input.periodLabel,
        totalMonthlyClosingBalances: input.totalMonthlyClosingBalances,
        annualInterestRate: input.annualInterestRate,
        interestAmount: amt,
        approvedAt: nowIso,
        approvedBy: session?.name ?? 'Admin',
        transactionRef: ref,
      };

      commitDb((prev) => {
        const target = prev.savingsAccounts.find((a) => a.id === input.accountId);
        const latestBalance = Math.round(((target?.balance ?? acc.balance) + amt) * 100) / 100;
        const tSeq = prev.transactions.some((t) => t.referenceNo === txn.referenceNo)
          ? nextTxnRef(prev)
          : { ref: txn.referenceNo, nextCounter };
        const mergedTxn = { ...txn, referenceNo: tSeq.ref, balanceAfter: latestBalance };
        const nextTxns = [mergedTxn, ...prev.transactions];
        const mergedCredit = { ...creditRecord, transactionRef: tSeq.ref };
        return {
          ...prev,
          savingsAccounts: prev.savingsAccounts.map((a) => {
            if (a.id !== input.accountId) return a;
            const updatedAcc: SavingsAccount = {
              ...a,
              balance: latestBalance,
              interestCredits: [mergedCredit, ...(a.interestCredits ?? [])],
            };
            return {
              ...updatedAcc,
              monthlyClosingBalances: computeMonthlyClosingMap(updatedAcc, nextTxns),
            };
          }),
          transactions: nextTxns,
          counters: {
            ...prev.counters,
            txn: Math.max(prev.counters.txn ?? 1000, tSeq.nextCounter, nextCounter),
          },
        };
      });

      return { ok: true, txn };
    },
    [commitDb, session]
  );

  // MINI DEPOSITS (MD)
  const openMDAccount = useCallback(
    (input: {
      memberId: string;
      depositAmount: number;
      frequency: DepositFrequency;
      openingDate: string;
      tenureMonths: number;
      remarks?: string;
    }): MDAccount => {
      const { accountNumber, nextCounter } = nextAccountNumber(db, 'md');
      const md: MDAccount = {
        id: `md-${Date.now()}`,
        accountNumber,
        memberId: input.memberId,
        depositAmount: input.depositAmount,
        frequency: input.frequency,
        openingDate: input.openingDate,
        tenureMonths: input.tenureMonths,
        maturityDate: addMonthsISO(input.openingDate, input.tenureMonths),
        interestRate: db.settings.mdInterestRate,
        totalCollected: 0,
        installmentsPaid: 0,
        status: AccountStatus.Active,
        remarks: input.remarks,
        openedById: session?.userId ?? 'ADMIN',
        openedByName: session?.name ?? 'Admin',
        createdAt: new Date().toISOString(),
      };
      commitDb((prev) => {
        const mdSeq = prev.mdAccounts.some((a) => a.accountNumber === md.accountNumber)
          ? nextAccountNumber(prev, 'md')
          : { accountNumber: md.accountNumber, nextCounter };
        const mergedMd =
          mdSeq.accountNumber === md.accountNumber
            ? md
            : { ...md, accountNumber: mdSeq.accountNumber };
        return {
          ...prev,
          mdAccounts: [mergedMd, ...prev.mdAccounts],
          counters: {
            ...prev.counters,
            md: Math.max(prev.counters.md ?? 100, mdSeq.nextCounter, nextCounter),
          },
        };
      });
      return md;
    },
    [db, commitDb, session]
  );

  const recordMDCollection = useCallback(
    (
      mdId: string,
      amount: number,
      remarks?: string,
      paymentMode: PaymentMode = 'Cash',
      date?: string
    ): TransactionRecord | null => {
      const md = db.mdAccounts.find((a) => a.id === mdId);
      if (!md || amount <= 0) return null;
      const member = db.members.find((m) => m.id === md.memberId);
      const newTotal = md.totalCollected + amount;
      const { ref, nextCounter } = nextTxnRef(db);
      const dateTime =
        date && date !== todayISO() ? `${date}T12:00:00.000Z` : new Date().toISOString();
      const txn: TransactionRecord = {
        id: `txn-${Date.now()}`,
        referenceNo: ref,
        memberId: md.memberId,
        memberName: member?.fullName ?? md.memberId,
        accountNumber: md.accountNumber,
        accountType: 'MD',
        type: TransactionType.MDCollection,
        direction: 'credit',
        amount,
        paymentMode,
        balanceAfter: newTotal,
        dateTime,
        status: TransactionStatus.Completed,
        processedBy: session?.name ?? 'Admin',
        processedById: session?.userId ?? 'ADMIN',
        commissionEarned: computeStaffCommission(amount),
        remarks: remarks || `${md.frequency} MD collection`,
      };
      commitDb((prev) => {
        const target = prev.mdAccounts.find((a) => a.id === mdId);
        const latestTotal = (target?.totalCollected ?? md.totalCollected) + amount;
        const tSeq = prev.transactions.some((t) => t.referenceNo === txn.referenceNo)
          ? nextTxnRef(prev)
          : { ref: txn.referenceNo, nextCounter };
        return {
          ...prev,
          mdAccounts: prev.mdAccounts.map((a) =>
            a.id === mdId
              ? {
                  ...a,
                  totalCollected: latestTotal,
                  installmentsPaid: a.installmentsPaid + 1,
                  lastCollectionDate: todayISO(),
                }
              : a
          ),
          transactions: [
            { ...txn, referenceNo: tSeq.ref, balanceAfter: latestTotal },
            ...prev.transactions,
          ],
          counters: {
            ...prev.counters,
            txn: Math.max(prev.counters.txn ?? 1000, tSeq.nextCounter, nextCounter),
          },
        };
      });
      return txn;
    },
    [db, commitDb, session, computeStaffCommission]
  );

  const updateMDStatus = useCallback(
    (mdId: string, status: AccountStatus) => {
      commitDb((prev) => ({
        ...prev,
        mdAccounts: prev.mdAccounts.map((a) => (a.id === mdId ? { ...a, status } : a)),
      }));
      notify(`MD account marked ${status}.`);
    },
    [commitDb, notify]
  );

  const updateMDLien = useCallback(
    (
      mdId: string,
      lienAmount: number,
      remarks?: string,
      tenureValue?: number,
      tenureUnit?: LienTenureUnit,
      interestRate?: number
    ) => {
      const acc = dbRef.current.mdAccounts.find((a) => a.id === mdId);
      if (!acc) return { ok: false, error: 'MD account not found.' };
      const cleanAmount = Math.round((Number(lienAmount) || 0) * 100) / 100;
      if (cleanAmount < 0) return { ok: false, error: 'Lien amount cannot be negative.' };
      if (cleanAmount > acc.totalCollected) {
        return {
          ok: false,
          error: `Lien amount cannot exceed total collected (₹${acc.totalCollected.toLocaleString('en-IN')}).`,
        };
      }
      const lienRate =
        interestRate !== undefined && Number.isFinite(Number(interestRate)) && Number(interestRate) >= 0
          ? Number(interestRate)
          : dbRef.current.settings.savingsLienInterestRate ?? 18;
      const cleanTenureVal = Math.max(1, Math.round(Number(tenureValue) || 1));
      const cleanTenureUnit: LienTenureUnit = tenureUnit || 'Months';
      const startISO = todayISO();
      const endISO = calculateLienEndDate(startISO, cleanTenureVal, cleanTenureUnit);
      commitDb((prev) => ({
        ...prev,
        mdAccounts: prev.mdAccounts.map((a) =>
          a.id === mdId
            ? {
                ...a,
                lienAmount: cleanAmount,
                lienRemaining: cleanAmount,
                lienPaidAmount: 0,
                lienInterestPaid: 0,
                lienInterestRate: cleanAmount > 0 ? lienRate : undefined,
                lienTenureValue: cleanAmount > 0 ? cleanTenureVal : undefined,
                lienTenureUnit: cleanAmount > 0 ? cleanTenureUnit : undefined,
                lienDate: cleanAmount > 0 ? startISO : undefined,
                lienEndDate: cleanAmount > 0 ? endISO : undefined,
                lienRemarks: cleanAmount > 0 ? remarks?.trim() || undefined : undefined,
                lienPayments: cleanAmount > 0 ? [] : a.lienPayments,
              }
            : a
        ),
      }));
      notify(
        cleanAmount > 0
          ? `MD Lien of ₹${cleanAmount.toLocaleString('en-IN')} placed at ${lienRate}%/mo for ${formatLienTenure(cleanTenureVal, cleanTenureUnit)}.`
          : 'MD lien released.'
      );
      return { ok: true };
    },
    [commitDb, notify]
  );

  const recordMDLienPayment = useCallback(
    (input: {
      mdId: string;
      principalPaid: number;
      interestPaid: number;
      remarks?: string;
      paymentMode?: PaymentMode;
      date?: string;
    }) => {
      const acc = dbRef.current.mdAccounts.find((a) => a.id === input.mdId);
      if (!acc) return { ok: false, error: 'MD account not found.' };
      const currentRemaining = acc.lienRemaining ?? acc.lienAmount ?? 0;
      if (currentRemaining <= 0) return { ok: false, error: 'No active lien remaining on this MD account.' };

      const principal = Math.round((Number(input.principalPaid) || 0) * 100) / 100;
      const interest = Math.round((Number(input.interestPaid) || 0) * 100) / 100;
      if (principal < 0 || interest < 0) return { ok: false, error: 'Amounts cannot be negative.' };
      if (principal + interest <= 0) return { ok: false, error: 'Enter a principal or interest amount greater than zero.' };
      if (principal > currentRemaining) {
        return {
          ok: false,
          error: `Principal paid cannot exceed remaining lien (₹${currentRemaining.toLocaleString('en-IN')}).`,
        };
      }

      const totalReceived = Math.round((principal + interest) * 100) / 100;
      const newRemaining = Math.max(0, Math.round((currentRemaining - principal) * 100) / 100);
      const newPaid = Math.round(((acc.lienPaidAmount ?? 0) + principal) * 100) / 100;
      const newInterestPaid = Math.round(((acc.lienInterestPaid ?? 0) + interest) * 100) / 100;
      const member = dbRef.current.members.find((m) => m.id === acc.memberId);
      const { ref, nextCounter } = nextTxnRef(dbRef.current);
      const nowIso =
        input.date && input.date !== todayISO()
          ? `${input.date}T12:00:00.000Z`
          : new Date().toISOString();

      const txn: TransactionRecord = {
        id: `txn-${Date.now()}`,
        referenceNo: ref,
        memberId: acc.memberId,
        memberName: member?.fullName ?? acc.memberId,
        accountNumber: acc.accountNumber,
        accountType: 'MD',
        type: TransactionType.LienCollection,
        direction: 'credit',
        amount: totalReceived,
        paymentMode: input.paymentMode ?? 'Cash',
        balanceAfter: acc.totalCollected,
        dateTime: nowIso,
        status: TransactionStatus.Completed,
        processedBy: session?.name ?? 'Admin',
        processedById: session?.userId ?? 'ADMIN',
        lienPrincipalPaid: principal,
        lienInterestPaid: interest,
        lienRemainingAfter: newRemaining,
        remarks:
          input.remarks?.trim() ||
          `MD Lien Repayment · Principal ₹${principal.toLocaleString('en-IN')} + Interest ₹${interest.toLocaleString('en-IN')} (Remaining Lien: ₹${newRemaining.toLocaleString('en-IN')})`,
      };

      const paymentRec: LienPaymentRecord = {
        id: `lp-${Date.now()}`,
        dateTime: nowIso,
        principalPaid: principal,
        interestPaid: interest,
        totalReceived,
        remainingAfter: newRemaining,
        transactionRef: ref,
        remarks: input.remarks?.trim() || undefined,
      };

      commitDb((prev) => {
        const tSeq = prev.transactions.some((t) => t.referenceNo === txn.referenceNo)
          ? nextTxnRef(prev)
          : { ref: txn.referenceNo, nextCounter };
        const mergedTxn = { ...txn, referenceNo: tSeq.ref };
        const mergedPayment = { ...paymentRec, transactionRef: tSeq.ref };
        return {
          ...prev,
          mdAccounts: prev.mdAccounts.map((a) =>
            a.id === input.mdId
              ? {
                  ...a,
                  lienRemaining: newRemaining,
                  lienPaidAmount: newPaid,
                  lienInterestPaid: newInterestPaid,
                  lienPayments: [mergedPayment, ...(a.lienPayments ?? [])],
                }
              : a
          ),
          transactions: [mergedTxn, ...prev.transactions],
          counters: {
            ...prev.counters,
            txn: Math.max(prev.counters.txn ?? 1000, tSeq.nextCounter, nextCounter),
          },
        };
      });

      notify(
        `Received ₹${totalReceived.toLocaleString('en-IN')} towards MD lien (Remaining: ₹${newRemaining.toLocaleString('en-IN')}).`
      );
      return { ok: true, txn };
    },
    [commitDb, notify, session]
  );

  const deleteMDAccount = useCallback(
    async (mdId: string, adminPassword: string) => {
      const check = await verifyAdminPassword(adminPassword);
      if (!check.ok) return check;
      try {
        await commitDbAsync((prev) => ({
          ...prev,
          mdAccounts: prev.mdAccounts.filter((a) => a.id !== mdId),
        }));
        notify('MD account deleted.', 'info');
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : 'Could not delete MD account from Firebase Realtime DB.',
        };
      }
    },
    [verifyAdminPassword, commitDbAsync, notify]
  );

  // FIXED DEPOSITS (FD)
  const openFDAccount = useCallback(
    (input: {
      memberId: string;
      schemeName: string;
      principalAmount: number;
      interestRate: number;
      tenureMonths: number;
      openingDate: string;
      payoutType: InterestPayoutType;
      autoRenew: boolean;
      paymentMode?: PaymentMode;
    }) => {
      const member = db.members.find((m) => m.id === input.memberId);
      const { accountNumber, nextCounter } = nextAccountNumber(db, 'fd');
      const { ref, nextCounter: nextTxnCounter } = nextTxnRef(db);
      const maturityAmount = calculateFDMaturity(
        input.principalAmount,
        input.interestRate,
        input.tenureMonths,
        input.payoutType
      );
      const fd: FDAccount = {
        id: `fd-${Date.now()}`,
        accountNumber,
        memberId: input.memberId,
        schemeName: input.schemeName,
        principalAmount: input.principalAmount,
        interestRate: input.interestRate,
        tenureMonths: input.tenureMonths,
        openingDate: input.openingDate,
        maturityDate: addMonthsISO(input.openingDate, input.tenureMonths),
        maturityAmount,
        payoutType: input.payoutType,
        autoRenew: input.autoRenew,
        status: AccountStatus.Active,
        openedById: session?.userId ?? 'ADMIN',
        openedByName: session?.name ?? 'Admin',
        createdAt: new Date().toISOString(),
      };
      const txn: TransactionRecord = {
        id: `txn-${Date.now()}`,
        referenceNo: ref,
        memberId: input.memberId,
        memberName: member?.fullName ?? input.memberId,
        accountNumber,
        accountType: 'FD',
        type: TransactionType.FDOpening,
        direction: 'credit',
        amount: input.principalAmount,
        paymentMode: input.paymentMode ?? 'Cash',
        balanceAfter: input.principalAmount,
        dateTime: new Date().toISOString(),
        status: TransactionStatus.Completed,
        processedBy: session?.name ?? 'Admin',
        processedById: session?.userId ?? 'ADMIN',
        commissionEarned: computeStaffCommission(input.principalAmount),
        remarks: `${input.schemeName} · ${input.interestRate}% p.a. (illustrative)`,
      };
      commitDb((prev) => {
        const fdSeq = prev.fdAccounts.some((a) => a.accountNumber === fd.accountNumber)
          ? nextAccountNumber(prev, 'fd')
          : { accountNumber: fd.accountNumber, nextCounter };
        const tSeq = prev.transactions.some((t) => t.referenceNo === txn.referenceNo)
          ? nextTxnRef(prev)
          : { ref: txn.referenceNo, nextCounter: nextTxnCounter };
        const mergedFd = { ...fd, accountNumber: fdSeq.accountNumber };
        const mergedTxn = { ...txn, accountNumber: fdSeq.accountNumber, referenceNo: tSeq.ref };
        return {
          ...prev,
          fdAccounts: [mergedFd, ...prev.fdAccounts],
          transactions: [mergedTxn, ...prev.transactions],
          counters: {
            ...prev.counters,
            fd: Math.max(prev.counters.fd ?? 100, fdSeq.nextCounter, nextCounter),
            txn: Math.max(prev.counters.txn ?? 1000, tSeq.nextCounter, nextTxnCounter),
          },
        };
      });
      return { fd, txn };
    },
    [db, commitDb, session, computeStaffCommission]
  );

  const renewFD = useCallback(
    (fdId: string): FDAccount | null => {
      const oldFd = db.fdAccounts.find((f) => f.id === fdId);
      if (!oldFd) return null;
      const start = todayISO();
      const maturityDate = addMonthsISO(start, oldFd.tenureMonths);
      const newPrincipal = oldFd.maturityAmount;
      const newMaturity = calculateFDMaturity(
        newPrincipal,
        oldFd.interestRate,
        oldFd.tenureMonths,
        oldFd.payoutType
      );
      const updated: FDAccount = {
        ...oldFd,
        openingDate: start,
        maturityDate,
        principalAmount: newPrincipal,
        maturityAmount: newMaturity,
        status: AccountStatus.Active,
      };
      commitDb((prev) => ({
        ...prev,
        fdAccounts: prev.fdAccounts.map((f) => (f.id === fdId ? updated : f)),
      }));
      notify(`FD ${oldFd.accountNumber} renewed for ${oldFd.tenureMonths} months.`);
      return updated;
    },
    [db.fdAccounts, commitDb, notify]
  );

  const closeFDPremature = useCallback(
    (fdId: string, closureAmount: number, remarks?: string): TransactionRecord | null => {
      const fd = db.fdAccounts.find((f) => f.id === fdId);
      if (!fd) return null;
      const member = db.members.find((m) => m.id === fd.memberId);
      const { ref, nextCounter } = nextTxnRef(db);
      const txn: TransactionRecord = {
        id: `txn-${Date.now()}`,
        referenceNo: ref,
        memberId: fd.memberId,
        memberName: member?.fullName ?? fd.memberId,
        accountNumber: fd.accountNumber,
        accountType: 'FD',
        type: TransactionType.FDClosure,
        direction: 'debit',
        amount: closureAmount,
        balanceAfter: 0,
        dateTime: new Date().toISOString(),
        status: TransactionStatus.Completed,
        processedBy: session?.name ?? 'Admin',
        processedById: session?.userId ?? 'ADMIN',
        remarks: remarks || 'Premature FD closure settlement',
      };
      commitDb((prev) => ({
        ...prev,
        fdAccounts: prev.fdAccounts.map((f) =>
          f.id === fdId
            ? {
                ...f,
                status: AccountStatus.Closed,
                closedDate: todayISO(),
                closureAmount,
                closureRemarks: remarks,
              }
            : f
        ),
        transactions: [txn, ...prev.transactions],
        counters: { ...prev.counters, txn: nextCounter },
      }));
      return txn;
    },
    [db, commitDb, session]
  );

  const deleteFDAccount = useCallback(
    async (fdId: string, adminPassword: string) => {
      const check = await verifyAdminPassword(adminPassword);
      if (!check.ok) return check;
      try {
        await commitDbAsync((prev) => ({
          ...prev,
          fdAccounts: prev.fdAccounts.filter((f) => f.id !== fdId),
        }));
        notify('Fixed Deposit account deleted.', 'info');
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : 'Could not delete FD account from Firebase Realtime DB.',
        };
      }
    },
    [verifyAdminPassword, commitDbAsync, notify]
  );

  // RECURRING DEPOSITS (RD)
  const openRDAccount = useCallback(
    (input: {
      memberId: string;
      monthlyAmount: number;
      interestRate: number;
      tenureMonths: number;
      startDate: string;
      paymentMode?: PaymentMode;
    }) => {
      const member = db.members.find((m) => m.id === input.memberId);
      const { accountNumber, nextCounter } = nextAccountNumber(db, 'rd');
      const { ref, nextCounter: nextTxnCounter } = nextTxnRef(db);
      const maturityAmount = calculateRDMaturity(
        input.monthlyAmount,
        input.interestRate,
        input.tenureMonths
      );
      const installments = generateRDSchedule(
        input.startDate,
        input.monthlyAmount,
        input.tenureMonths,
        1,
        [],
        db.settings.rdPenaltyPerMissedMonth
      );
      const txn: TransactionRecord = {
        id: `txn-${Date.now()}`,
        referenceNo: ref,
        memberId: input.memberId,
        memberName: member?.fullName ?? input.memberId,
        accountNumber,
        accountType: 'RD',
        type: TransactionType.RDOpening,
        direction: 'credit',
        amount: input.monthlyAmount,
        paymentMode: input.paymentMode ?? 'Cash',
        balanceAfter: input.monthlyAmount,
        dateTime: new Date().toISOString(),
        status: TransactionStatus.Completed,
        processedBy: session?.name ?? 'Admin',
        processedById: session?.userId ?? 'ADMIN',
        commissionEarned: computeStaffCommission(input.monthlyAmount),
        remarks: `RD opened with 1st instalment (${input.tenureMonths} months)`,
      };
      installments[0].transactionId = txn.referenceNo;
      const rd: RDAccount = {
        id: `rd-${Date.now()}`,
        accountNumber,
        memberId: input.memberId,
        monthlyAmount: input.monthlyAmount,
        interestRate: input.interestRate,
        tenureMonths: input.tenureMonths,
        startDate: input.startDate,
        maturityDate: addMonthsISO(input.startDate, input.tenureMonths),
        maturityAmount,
        totalDeposited: input.monthlyAmount,
        penaltyPaid: 0,
        installments,
        status: AccountStatus.Active,
        openedById: session?.userId ?? 'ADMIN',
        openedByName: session?.name ?? 'Admin',
        createdAt: new Date().toISOString(),
      };
      commitDb((prev) => {
        const rdSeq = prev.rdAccounts.some((a) => a.accountNumber === rd.accountNumber)
          ? nextAccountNumber(prev, 'rd')
          : { accountNumber: rd.accountNumber, nextCounter };
        const tSeq = prev.transactions.some((t) => t.referenceNo === txn.referenceNo)
          ? nextTxnRef(prev)
          : { ref: txn.referenceNo, nextCounter: nextTxnCounter };
        const mergedRd = { ...rd, accountNumber: rdSeq.accountNumber };
        const mergedTxn = { ...txn, accountNumber: rdSeq.accountNumber, referenceNo: tSeq.ref };
        return {
          ...prev,
          rdAccounts: [mergedRd, ...prev.rdAccounts],
          transactions: [mergedTxn, ...prev.transactions],
          counters: {
            ...prev.counters,
            rd: Math.max(prev.counters.rd ?? 100, rdSeq.nextCounter, nextCounter),
            txn: Math.max(prev.counters.txn ?? 1000, tSeq.nextCounter, nextTxnCounter),
          },
        };
      });
      return { rd, txn };
    },
    [db, commitDb, session, computeStaffCommission]
  );

  const collectRDInstallment = useCallback(
    (
      rdId: string,
      installmentNumber: number,
      applyPenalty: boolean,
      paymentMode: PaymentMode = 'Cash',
      customAmount?: number,
      date?: string
    ): TransactionRecord | null => {
      const rd = db.rdAccounts.find((r) => r.id === rdId);
      if (!rd) return null;
      const inst = rd.installments.find((i) => i.number === installmentNumber);
      if (!inst || inst.status === 'Paid') return null;
      const member = db.members.find((m) => m.id === rd.memberId);
      const instAmt =
        customAmount !== undefined && Number.isFinite(customAmount) && customAmount > 0
          ? Math.round(customAmount * 100) / 100
          : inst.amount;
      const penalty = applyPenalty ? inst.penalty || db.settings.rdPenaltyPerMissedMonth : 0;
      const totalAmt = instAmt + penalty;
      const newDeposited = rd.totalDeposited + instAmt;
      const { ref, nextCounter } = nextTxnRef(db);
      const dateTime =
        date && date !== todayISO() ? `${date}T12:00:00.000Z` : new Date().toISOString();
      const paidDate = date || todayISO();
      const txn: TransactionRecord = {
        id: `txn-${Date.now()}`,
        referenceNo: ref,
        memberId: rd.memberId,
        memberName: member?.fullName ?? rd.memberId,
        accountNumber: rd.accountNumber,
        accountType: 'RD',
        type: TransactionType.RDCollection,
        direction: 'credit',
        amount: totalAmt,
        paymentMode,
        balanceAfter: newDeposited,
        dateTime,
        status: TransactionStatus.Completed,
        processedBy: session?.name ?? 'Admin',
        processedById: session?.userId ?? 'ADMIN',
        commissionEarned: computeStaffCommission(totalAmt),
        remarks:
          penalty > 0
            ? `Instalment #${installmentNumber} (incl. ₹${penalty} late penalty)`
            : `Instalment #${installmentNumber} received`,
      };
      commitDb((prev) => {
        const target = prev.rdAccounts.find((r) => r.id === rdId);
        const latestDeposited = (target?.totalDeposited ?? rd.totalDeposited) + instAmt;
        const tSeq = prev.transactions.some((t) => t.referenceNo === txn.referenceNo)
          ? nextTxnRef(prev)
          : { ref: txn.referenceNo, nextCounter };
        return {
          ...prev,
          rdAccounts: prev.rdAccounts.map((r) =>
            r.id === rdId
              ? {
                  ...r,
                  totalDeposited: latestDeposited,
                  penaltyPaid: r.penaltyPaid + penalty,
                  installments: r.installments.map((it) =>
                    it.number === installmentNumber
                      ? {
                          ...it,
                          amount: instAmt,
                          status: 'Paid',
                          paidDate,
                          penalty,
                          transactionId: tSeq.ref,
                        }
                      : it
                  ),
                }
              : r
          ),
          transactions: [
            { ...txn, referenceNo: tSeq.ref, balanceAfter: latestDeposited },
            ...prev.transactions,
          ],
          counters: {
            ...prev.counters,
            txn: Math.max(prev.counters.txn ?? 1000, tSeq.nextCounter, nextCounter),
          },
        };
      });
      return txn;
    },
    [db, commitDb, session, computeStaffCommission]
  );

  const markRDInstallmentMissed = useCallback(
    (rdId: string, installmentNumber: number) => {
      commitDb((prev) => ({
        ...prev,
        rdAccounts: prev.rdAccounts.map((r) =>
          r.id === rdId
            ? {
                ...r,
                installments: r.installments.map((it) =>
                  it.number === installmentNumber && it.status === 'Pending'
                    ? { ...it, status: 'Missed', penalty: prev.settings.rdPenaltyPerMissedMonth }
                    : it
                ),
              }
            : r
        ),
      }));
      notify(`Instalment #${installmentNumber} flagged as missed.`, 'info');
    },
    [commitDb, notify]
  );

  const deleteRDInstallment = useCallback(
    (rdId: string, installmentNumber: number) => {
      const rd = dbRef.current.rdAccounts.find((r) => r.id === rdId);
      if (!rd) return;
      const inst = rd.installments.find((i) => i.number === installmentNumber);
      if (!inst || inst.status !== 'Paid') return;

      commitDb((prev) => ({
        ...prev,
        rdAccounts: prev.rdAccounts.map((r) =>
          r.id === rdId
            ? {
                ...r,
                totalDeposited: Math.max(0, Math.round((r.totalDeposited - inst.amount) * 100) / 100),
                penaltyPaid: Math.max(0, Math.round((r.penaltyPaid - (inst.penalty || 0)) * 100) / 100),
                installments: r.installments.map((it) =>
                  it.number === installmentNumber
                    ? {
                        ...it,
                        amount: r.monthlyAmount,
                        penalty: 0,
                        paidDate: undefined,
                        transactionId: undefined,
                        status: 'Pending',
                      }
                    : it
                ),
              }
            : r
        ),
        transactions: inst.transactionId
          ? prev.transactions.map((t) =>
              t.referenceNo === inst.transactionId
                ? {
                    ...t,
                    status: TransactionStatus.Reversed,
                    remarks: `${t.remarks ?? ''} (Deleted RD instalment #${installmentNumber})`.trim(),
                  }
                : t
            )
          : prev.transactions,
      }));
      notify(`Instalment #${installmentNumber} deleted and reopened for collection.`, 'info');
    },
    [commitDb, notify]
  );

  const updateRDLien = useCallback(
    (
      rdId: string,
      lienAmount: number,
      remarks?: string,
      tenureValue?: number,
      tenureUnit?: LienTenureUnit,
      interestRate?: number
    ) => {
      const acc = dbRef.current.rdAccounts.find((r) => r.id === rdId);
      if (!acc) return { ok: false, error: 'RD account not found.' };
      const cleanAmount = Math.round((Number(lienAmount) || 0) * 100) / 100;
      if (cleanAmount < 0) return { ok: false, error: 'Lien amount cannot be negative.' };
      if (cleanAmount > acc.totalDeposited) {
        return {
          ok: false,
          error: `Lien amount cannot exceed total deposited (₹${acc.totalDeposited.toLocaleString('en-IN')}).`,
        };
      }
      const lienRate =
        interestRate !== undefined && Number.isFinite(Number(interestRate)) && Number(interestRate) >= 0
          ? Number(interestRate)
          : dbRef.current.settings.savingsLienInterestRate ?? 18;
      const cleanTenureVal = Math.max(1, Math.round(Number(tenureValue) || 1));
      const cleanTenureUnit: LienTenureUnit = tenureUnit || 'Months';
      const startISO = todayISO();
      const endISO = calculateLienEndDate(startISO, cleanTenureVal, cleanTenureUnit);
      commitDb((prev) => ({
        ...prev,
        rdAccounts: prev.rdAccounts.map((a) =>
          a.id === rdId
            ? {
                ...a,
                lienAmount: cleanAmount,
                lienRemaining: cleanAmount,
                lienPaidAmount: 0,
                lienInterestPaid: 0,
                lienInterestRate: cleanAmount > 0 ? lienRate : undefined,
                lienTenureValue: cleanAmount > 0 ? cleanTenureVal : undefined,
                lienTenureUnit: cleanAmount > 0 ? cleanTenureUnit : undefined,
                lienDate: cleanAmount > 0 ? startISO : undefined,
                lienEndDate: cleanAmount > 0 ? endISO : undefined,
                lienRemarks: cleanAmount > 0 ? remarks?.trim() || undefined : undefined,
                lienPayments: cleanAmount > 0 ? [] : a.lienPayments,
              }
            : a
        ),
      }));
      notify(
        cleanAmount > 0
          ? `RD Lien of ₹${cleanAmount.toLocaleString('en-IN')} placed at ${lienRate}%/mo for ${formatLienTenure(cleanTenureVal, cleanTenureUnit)}.`
          : 'RD lien released.'
      );
      return { ok: true };
    },
    [commitDb, notify]
  );

  const recordRDLienPayment = useCallback(
    (input: {
      rdId: string;
      principalPaid: number;
      interestPaid: number;
      remarks?: string;
      paymentMode?: PaymentMode;
      date?: string;
    }) => {
      const acc = dbRef.current.rdAccounts.find((r) => r.id === input.rdId);
      if (!acc) return { ok: false, error: 'RD account not found.' };
      const currentRemaining = acc.lienRemaining ?? acc.lienAmount ?? 0;
      if (currentRemaining <= 0) return { ok: false, error: 'No active lien remaining on this RD account.' };

      const principal = Math.round((Number(input.principalPaid) || 0) * 100) / 100;
      const interest = Math.round((Number(input.interestPaid) || 0) * 100) / 100;
      if (principal < 0 || interest < 0) return { ok: false, error: 'Amounts cannot be negative.' };
      if (principal + interest <= 0) return { ok: false, error: 'Enter a principal or interest amount greater than zero.' };
      if (principal > currentRemaining) {
        return {
          ok: false,
          error: `Principal paid cannot exceed remaining lien (₹${currentRemaining.toLocaleString('en-IN')}).`,
        };
      }

      const totalReceived = Math.round((principal + interest) * 100) / 100;
      const newRemaining = Math.max(0, Math.round((currentRemaining - principal) * 100) / 100);
      const newPaid = Math.round(((acc.lienPaidAmount ?? 0) + principal) * 100) / 100;
      const newInterestPaid = Math.round(((acc.lienInterestPaid ?? 0) + interest) * 100) / 100;
      const member = dbRef.current.members.find((m) => m.id === acc.memberId);
      const { ref, nextCounter } = nextTxnRef(dbRef.current);
      const nowIso =
        input.date && input.date !== todayISO()
          ? `${input.date}T12:00:00.000Z`
          : new Date().toISOString();

      const txn: TransactionRecord = {
        id: `txn-${Date.now()}`,
        referenceNo: ref,
        memberId: acc.memberId,
        memberName: member?.fullName ?? acc.memberId,
        accountNumber: acc.accountNumber,
        accountType: 'RD',
        type: TransactionType.LienCollection,
        direction: 'credit',
        amount: totalReceived,
        paymentMode: input.paymentMode ?? 'Cash',
        balanceAfter: acc.totalDeposited,
        dateTime: nowIso,
        status: TransactionStatus.Completed,
        processedBy: session?.name ?? 'Admin',
        processedById: session?.userId ?? 'ADMIN',
        lienPrincipalPaid: principal,
        lienInterestPaid: interest,
        lienRemainingAfter: newRemaining,
        remarks:
          input.remarks?.trim() ||
          `RD Lien Repayment · Principal ₹${principal.toLocaleString('en-IN')} + Interest ₹${interest.toLocaleString('en-IN')} (Remaining Lien: ₹${newRemaining.toLocaleString('en-IN')})`,
      };

      const paymentRec: LienPaymentRecord = {
        id: `lp-${Date.now()}`,
        dateTime: nowIso,
        principalPaid: principal,
        interestPaid: interest,
        totalReceived,
        remainingAfter: newRemaining,
        transactionRef: ref,
        remarks: input.remarks?.trim() || undefined,
      };

      commitDb((prev) => {
        const tSeq = prev.transactions.some((t) => t.referenceNo === txn.referenceNo)
          ? nextTxnRef(prev)
          : { ref: txn.referenceNo, nextCounter };
        const mergedTxn = { ...txn, referenceNo: tSeq.ref };
        const mergedPayment = { ...paymentRec, transactionRef: tSeq.ref };
        return {
          ...prev,
          rdAccounts: prev.rdAccounts.map((a) =>
            a.id === input.rdId
              ? {
                  ...a,
                  lienRemaining: newRemaining,
                  lienPaidAmount: newPaid,
                  lienInterestPaid: newInterestPaid,
                  lienPayments: [mergedPayment, ...(a.lienPayments ?? [])],
                }
              : a
          ),
          transactions: [mergedTxn, ...prev.transactions],
          counters: {
            ...prev.counters,
            txn: Math.max(prev.counters.txn ?? 1000, tSeq.nextCounter, nextCounter),
          },
        };
      });

      notify(
        `Received ₹${totalReceived.toLocaleString('en-IN')} towards RD lien (Remaining: ₹${newRemaining.toLocaleString('en-IN')}).`
      );
      return { ok: true, txn };
    },
    [commitDb, notify, session]
  );

  const closeAccount = useCallback(
    (input: {
      kind: 'SB' | 'MD' | 'FD' | 'RD';
      accountId: string;
      closureAmount: number;
      remarks?: string;
    }) => {
      const amt = Math.round((Number(input.closureAmount) || 0) * 100) / 100;
      if (amt < 0) return { ok: false, error: 'Closure amount cannot be negative.' };

      const nowDate = todayISO();
      let memberId = '';
      let accountNumber = '';

      if (input.kind === 'SB') {
        const acc = dbRef.current.savingsAccounts.find((a) => a.id === input.accountId);
        if (!acc) return { ok: false, error: 'Savings account not found.' };
        memberId = acc.memberId;
        accountNumber = acc.accountNumber;
      } else if (input.kind === 'MD') {
        const acc = dbRef.current.mdAccounts.find((a) => a.id === input.accountId);
        if (!acc) return { ok: false, error: 'MD account not found.' };
        memberId = acc.memberId;
        accountNumber = acc.accountNumber;
      } else if (input.kind === 'FD') {
        const acc = dbRef.current.fdAccounts.find((a) => a.id === input.accountId);
        if (!acc) return { ok: false, error: 'FD account not found.' };
        memberId = acc.memberId;
        accountNumber = acc.accountNumber;
      } else {
        const acc = dbRef.current.rdAccounts.find((a) => a.id === input.accountId);
        if (!acc) return { ok: false, error: 'RD account not found.' };
        memberId = acc.memberId;
        accountNumber = acc.accountNumber;
      }

      const member = dbRef.current.members.find((m) => m.id === memberId);
      let txn: TransactionRecord | undefined;
      if (amt > 0) {
        const { ref, nextCounter } = nextTxnRef(dbRef.current);
        txn = {
          id: `txn-${Date.now()}`,
          referenceNo: ref,
          memberId,
          memberName: member?.fullName ?? memberId,
          accountNumber,
          accountType: input.kind,
          type:
            input.kind === 'FD'
              ? TransactionType.FDClosure
              : TransactionType.SavingsWithdrawal,
          direction: 'debit',
          amount: amt,
          balanceAfter: 0,
          dateTime: new Date().toISOString(),
          status: TransactionStatus.Completed,
          processedBy: session?.name ?? 'Admin',
          processedById: session?.userId ?? 'ADMIN',
          remarks: input.remarks?.trim() || `${input.kind} Account Closed`,
        };

        commitDb((prev) => {
          const tSeq = prev.transactions.some((t) => t.referenceNo === txn!.referenceNo)
            ? nextTxnRef(prev)
            : { ref: txn!.referenceNo, nextCounter };
          const mergedTxn = { ...txn!, referenceNo: tSeq.ref };
          return {
            ...prev,
            savingsAccounts:
              input.kind === 'SB'
                ? prev.savingsAccounts.map((a) =>
                    a.id === input.accountId
                      ? {
                          ...a,
                          status: AccountStatus.Closed,
                          closedDate: nowDate,
                          closureAmount: amt,
                          closureRemarks: input.remarks?.trim() || undefined,
                        }
                      : a
                  )
                : prev.savingsAccounts,
            mdAccounts:
              input.kind === 'MD'
                ? prev.mdAccounts.map((a) =>
                    a.id === input.accountId
                      ? {
                          ...a,
                          status: AccountStatus.Closed,
                          closedDate: nowDate,
                          closureAmount: amt,
                          closureRemarks: input.remarks?.trim() || undefined,
                        }
                      : a
                  )
                : prev.mdAccounts,
            fdAccounts:
              input.kind === 'FD'
                ? prev.fdAccounts.map((a) =>
                    a.id === input.accountId
                      ? {
                          ...a,
                          status: AccountStatus.Closed,
                          closedDate: nowDate,
                          closureAmount: amt,
                          closureRemarks: input.remarks?.trim() || undefined,
                        }
                      : a
                  )
                : prev.fdAccounts,
            rdAccounts:
              input.kind === 'RD'
                ? prev.rdAccounts.map((a) =>
                    a.id === input.accountId
                      ? {
                          ...a,
                          status: AccountStatus.Closed,
                          closedDate: nowDate,
                          closureAmount: amt,
                          closureRemarks: input.remarks?.trim() || undefined,
                        }
                      : a
                  )
                : prev.rdAccounts,
            transactions: [mergedTxn, ...prev.transactions],
            counters: {
              ...prev.counters,
              txn: Math.max(prev.counters.txn ?? 1000, tSeq.nextCounter, nextCounter),
            },
          };
        });
      } else {
        commitDb((prev) => ({
          ...prev,
          savingsAccounts:
            input.kind === 'SB'
              ? prev.savingsAccounts.map((a) =>
                  a.id === input.accountId
                    ? {
                        ...a,
                        status: AccountStatus.Closed,
                        closedDate: nowDate,
                        closureAmount: 0,
                        closureRemarks: input.remarks?.trim() || undefined,
                      }
                    : a
                )
              : prev.savingsAccounts,
          mdAccounts:
            input.kind === 'MD'
              ? prev.mdAccounts.map((a) =>
                  a.id === input.accountId
                    ? {
                        ...a,
                        status: AccountStatus.Closed,
                        closedDate: nowDate,
                        closureAmount: 0,
                        closureRemarks: input.remarks?.trim() || undefined,
                      }
                    : a
                )
              : prev.mdAccounts,
          fdAccounts:
            input.kind === 'FD'
              ? prev.fdAccounts.map((a) =>
                  a.id === input.accountId
                    ? {
                        ...a,
                        status: AccountStatus.Closed,
                        closedDate: nowDate,
                        closureAmount: 0,
                        closureRemarks: input.remarks?.trim() || undefined,
                      }
                    : a
                )
              : prev.fdAccounts,
          rdAccounts:
            input.kind === 'RD'
              ? prev.rdAccounts.map((a) =>
                  a.id === input.accountId
                    ? {
                        ...a,
                        status: AccountStatus.Closed,
                        closedDate: nowDate,
                        closureAmount: 0,
                        closureRemarks: input.remarks?.trim() || undefined,
                      }
                    : a
                )
              : prev.rdAccounts,
        }));
      }

      notify(`Account ${accountNumber} closed at ₹${amt.toLocaleString('en-IN')}.`);
      return { ok: true, txn };
    },
    [commitDb, notify, session]
  );

  const restoreAccount = useCallback(
    (kind: 'SB' | 'MD' | 'FD' | 'RD', accountId: string) => {
      commitDb((prev) => ({
        ...prev,
        savingsAccounts:
          kind === 'SB'
            ? prev.savingsAccounts.map((a) =>
                a.id === accountId ? { ...a, status: AccountStatus.Active } : a
              )
            : prev.savingsAccounts,
        mdAccounts:
          kind === 'MD'
            ? prev.mdAccounts.map((a) =>
                a.id === accountId ? { ...a, status: AccountStatus.Active } : a
              )
            : prev.mdAccounts,
        fdAccounts:
          kind === 'FD'
            ? prev.fdAccounts.map((a) =>
                a.id === accountId ? { ...a, status: AccountStatus.Active } : a
              )
            : prev.fdAccounts,
        rdAccounts:
          kind === 'RD'
            ? prev.rdAccounts.map((a) =>
                a.id === accountId ? { ...a, status: AccountStatus.Active } : a
              )
            : prev.rdAccounts,
      }));
      notify('Account restored to Active.');
    },
    [commitDb, notify]
  );

  // ACCOUNTING
  const addAccountingLedger = useCallback(
    (input: {
      name: string;
      group: AccountingGroup;
      openingBalance: number;
      openingType: 'Dr' | 'Cr';
    }) => {
      const cleanName = input.name.trim();
      if (cleanName.length < 2) {
        return { ok: false, error: 'Enter a valid ledger account name.' };
      }
      const existing = dbRef.current.accountingLedgers ?? createDefaultLedgers();
      if (existing.some((l) => l.name.toLowerCase() === cleanName.toLowerCase())) {
        return { ok: false, error: 'A ledger with this name already exists.' };
      }
      const ledger: AccountingLedger = {
        id: `ldg-${Date.now()}`,
        name: cleanName,
        group: input.group,
        openingBalance: Math.max(0, Math.round((Number(input.openingBalance) || 0) * 100) / 100),
        openingType: input.openingType,
        createdAt: new Date().toISOString(),
      };
      commitDb((prev) => ({
        ...prev,
        accountingLedgers: [...(prev.accountingLedgers ?? createDefaultLedgers()), ledger],
      }));
      notify(`Ledger "${cleanName}" added.`);
      return { ok: true, ledger };
    },
    [commitDb, notify]
  );

  const updateLedgerOpeningBalance = useCallback(
    (ledgerId: string, openingBalance: number, openingType: 'Dr' | 'Cr') => {
      const amt = Math.max(0, Math.round((Number(openingBalance) || 0) * 100) / 100);
      commitDb((prev) => ({
        ...prev,
        accountingLedgers: (prev.accountingLedgers ?? createDefaultLedgers()).map((l) =>
          l.id === ledgerId ? { ...l, openingBalance: amt, openingType } : l
        ),
      }));
      notify('Opening balance updated.');
    },
    [commitDb, notify]
  );

  const addAccountingVoucher = useCallback(
    (input: {
      voucherType: VoucherType;
      date: string;
      debitLedgerId: string;
      creditLedgerId: string;
      amount: number;
      paymentMode?: PaymentMode;
      narration: string;
    }) => {
      const amt = Math.round((Number(input.amount) || 0) * 100) / 100;
      if (!Number.isFinite(amt) || amt <= 0) {
        return { ok: false, error: 'Enter a valid amount greater than zero.' };
      }
      if (!input.debitLedgerId || !input.creditLedgerId) {
        return { ok: false, error: 'Select both Debit and Credit ledger accounts.' };
      }
      if (input.debitLedgerId === input.creditLedgerId) {
        return { ok: false, error: 'Debit and Credit accounts cannot be the same.' };
      }
      const prefix =
        input.voucherType === 'Receipt'
          ? 'RCP'
          : input.voucherType === 'Payment'
          ? 'PMT'
          : input.voucherType === 'Contra'
          ? 'CNT'
          : 'JRN';
      const nextNum = (dbRef.current.counters.voucher ?? 0) + 1;
      const voucherNo = `${prefix}-${String(nextNum).padStart(4, '0')}`;
      const voucher: AccountingVoucher = {
        id: `vch-${Date.now()}`,
        voucherNo,
        voucherType: input.voucherType,
        date: input.date || todayISO(),
        debitLedgerId: input.debitLedgerId,
        creditLedgerId: input.creditLedgerId,
        amount: amt,
        paymentMode: input.paymentMode,
        narration: input.narration.trim() || `${input.voucherType} entry`,
        createdBy: session?.name ?? 'Admin',
        createdAt: new Date().toISOString(),
      };
      commitDb((prev) => {
        const seq = (prev.counters.voucher ?? 0) + 1;
        const mergedNo = `${prefix}-${String(seq).padStart(4, '0')}`;
        return {
          ...prev,
          accountingLedgers:
            prev.accountingLedgers && prev.accountingLedgers.length > 0
              ? prev.accountingLedgers
              : createDefaultLedgers(),
          accountingVouchers: [
            { ...voucher, voucherNo: mergedNo },
            ...(prev.accountingVouchers ?? []),
          ],
          counters: {
            ...prev.counters,
            voucher: Math.max(prev.counters.voucher ?? 0, seq, nextNum),
          },
        };
      });
      notify(`${input.voucherType} voucher ${voucherNo} recorded.`);
      return { ok: true, voucher };
    },
    [commitDb, notify, session]
  );

  const deleteAccountingVoucher = useCallback(
    (voucherId: string) => {
      commitDb((prev) => ({
        ...prev,
        accountingVouchers: (prev.accountingVouchers ?? []).filter((v) => v.id !== voucherId),
      }));
      notify('Voucher deleted.', 'info');
    },
    [commitDb, notify]
  );

  // PERSONAL LOANS
  const issuePersonalLoan = useCallback(
    (input: {
      memberId: string;
      principalAmount: number;
      interestRate: number;
      tenureMonths: number;
      tenureValue?: number;
      tenureUnit?: LoanTenureUnit;
      repaymentFrequency?: LoanFrequency;
      issuedDate: string;
      paymentMode?: PaymentMode;
      remarks?: string;
    }) => {
      const principal = Math.round((Number(input.principalAmount) || 0) * 100) / 100;
      const rate = Math.max(0, Number(input.interestRate) || 0);
      const tVal = Math.max(1, Math.round(Number(input.tenureValue ?? input.tenureMonths) || 1));
      const tUnit: LoanTenureUnit = input.tenureUnit ?? 'Months';
      const freq: LoanFrequency = input.repaymentFrequency ?? 'Monthly';
      if (!input.memberId) return { ok: false, error: 'Select a member.' };
      if (principal <= 0) return { ok: false, error: 'Enter a valid loan amount.' };

      const years =
        tUnit === 'Days'
          ? tVal / 365
          : tUnit === 'Weeks'
          ? tVal / 52
          : tUnit === 'Years'
          ? tVal
          : tVal / 12;
      const tenureMonths =
        tUnit === 'Days'
          ? Math.max(1, Math.round(tVal / 30))
          : tUnit === 'Weeks'
          ? Math.max(1, Math.round(tVal / 4))
          : tUnit === 'Years'
          ? tVal * 12
          : tVal;
      const totalInstallments =
        freq === 'Daily'
          ? tUnit === 'Days'
            ? tVal
            : tUnit === 'Weeks'
            ? tVal * 7
            : tUnit === 'Years'
            ? tVal * 365
            : tVal * 30
          : freq === 'Weekly'
          ? tUnit === 'Days'
            ? Math.max(1, Math.round(tVal / 7))
            : tUnit === 'Weeks'
            ? tVal
            : tUnit === 'Years'
            ? tVal * 52
            : tVal * 4
          : tenureMonths;

      const totalInterest = Math.round(principal * (rate / 100) * years * 100) / 100;
      const totalPayable = Math.round((principal + totalInterest) * 100) / 100;
      const emiAmount = Math.round((totalPayable / Math.max(1, totalInstallments)) * 100) / 100;

      const nextLoanSeq = (dbRef.current.counters.loan ?? 500000) + 1;
      const loanNumber = `RP-LN-${nextLoanSeq}`;
      const member = dbRef.current.members.find((m) => m.id === input.memberId);
      const { ref, nextCounter } = nextTxnRef(dbRef.current);

      const loan: PersonalLoan = {
        id: `ln-${Date.now()}`,
        loanNumber,
        memberId: input.memberId,
        principalAmount: principal,
        interestRate: rate,
        tenureMonths,
        tenureValue: tVal,
        tenureUnit: tUnit,
        repaymentFrequency: freq,
        issuedDate: input.issuedDate || todayISO(),
        emiAmount,
        totalInterest,
        totalPayable,
        totalPaid: 0,
        remainingBalance: totalPayable,
        status: 'Active',
        payments: [],
        remarks: input.remarks?.trim() || undefined,
        issuedById: session?.userId ?? 'ADMIN',
        issuedByName: session?.name ?? 'Admin',
        createdAt: new Date().toISOString(),
      };

      const txn: TransactionRecord = {
        id: `txn-${Date.now()}`,
        referenceNo: ref,
        memberId: input.memberId,
        memberName: member?.fullName ?? input.memberId,
        accountNumber: loanNumber,
        accountType: 'LN',
        type: TransactionType.LoanDisbursal,
        direction: 'debit',
        amount: principal,
        paymentMode: input.paymentMode ?? 'Cash',
        balanceAfter: totalPayable,
        dateTime: new Date().toISOString(),
        status: TransactionStatus.Completed,
        processedBy: session?.name ?? 'Admin',
        processedById: session?.userId ?? 'ADMIN',
        remarks:
          input.remarks?.trim() ||
          `Personal Loan issued (${tVal} ${tUnit} · ${freq} @ ${rate}% p.a., EMI ₹${emiAmount.toLocaleString('en-IN')})`,
      };

      commitDb((prev) => {
        const seq = (prev.counters.loan ?? 500000) + 1;
        const mergedLoanNo = (prev.loans ?? []).some((l) => l.loanNumber === loan.loanNumber)
          ? `RP-LN-${seq}`
          : loan.loanNumber;
        const tSeq = prev.transactions.some((t) => t.referenceNo === txn.referenceNo)
          ? nextTxnRef(prev)
          : { ref: txn.referenceNo, nextCounter };
        return {
          ...prev,
          loans: [{ ...loan, loanNumber: mergedLoanNo }, ...(prev.loans ?? [])],
          transactions: [
            { ...txn, accountNumber: mergedLoanNo, referenceNo: tSeq.ref },
            ...prev.transactions,
          ],
          counters: {
            ...prev.counters,
            loan: Math.max(prev.counters.loan ?? 500000, seq, nextLoanSeq),
            txn: Math.max(prev.counters.txn ?? 1000, tSeq.nextCounter, nextCounter),
          },
        };
      });

      notify(`Personal Loan ${loanNumber} issued for ₹${principal.toLocaleString('en-IN')}.`);
      return { ok: true, loan, txn };
    },
    [commitDb, notify, session]
  );

  const collectLoanEMI = useCallback(
    (input: {
      loanId: string;
      amount: number;
      paymentMode?: PaymentMode;
      date?: string;
      remarks?: string;
    }) => {
      const loan = (dbRef.current.loans ?? []).find((l) => l.id === input.loanId);
      if (!loan) return { ok: false, error: 'Loan not found.' };
      const amt = Math.round((Number(input.amount) || 0) * 100) / 100;
      if (!Number.isFinite(amt) || amt <= 0) {
        return { ok: false, error: 'Enter a valid EMI amount greater than zero.' };
      }
      if (amt > loan.remainingBalance) {
        return {
          ok: false,
          error: `Amount cannot exceed remaining balance (₹${loan.remainingBalance.toLocaleString('en-IN')}).`,
        };
      }

      const member = dbRef.current.members.find((m) => m.id === loan.memberId);
      const { ref, nextCounter } = nextTxnRef(dbRef.current);
      const newPaid = Math.round((loan.totalPaid + amt) * 100) / 100;
      const newRemaining = Math.max(0, Math.round((loan.remainingBalance - amt) * 100) / 100);
      const nowIso = input.date ? `${input.date}T12:00:00.000Z` : new Date().toISOString();

      const txn: TransactionRecord = {
        id: `txn-${Date.now()}`,
        referenceNo: ref,
        memberId: loan.memberId,
        memberName: member?.fullName ?? loan.memberId,
        accountNumber: loan.loanNumber,
        accountType: 'LN',
        type: TransactionType.LoanEMICollection,
        direction: 'credit',
        amount: amt,
        paymentMode: input.paymentMode ?? 'Cash',
        balanceAfter: newRemaining,
        dateTime: nowIso,
        status: TransactionStatus.Completed,
        processedBy: session?.name ?? 'Admin',
        processedById: session?.userId ?? 'ADMIN',
        commissionEarned: 0,
        remarks:
          input.remarks?.trim() ||
          `Personal Loan EMI collected (Remaining: ₹${newRemaining.toLocaleString('en-IN')})`,
      };

      commitDb((prev) => {
        const tSeq = prev.transactions.some((t) => t.referenceNo === txn.referenceNo)
          ? nextTxnRef(prev)
          : { ref: txn.referenceNo, nextCounter };
        const mergedTxn = { ...txn, referenceNo: tSeq.ref };
        return {
          ...prev,
          loans: (prev.loans ?? []).map((l) => {
            if (l.id !== input.loanId) return l;
            const latestPaid = Math.round((l.totalPaid + amt) * 100) / 100;
            const latestRem = Math.max(0, Math.round((l.remainingBalance - amt) * 100) / 100);
            return {
              ...l,
              totalPaid: latestPaid,
              remainingBalance: latestRem,
              status: latestRem <= 0 ? 'Closed' : 'Active',
              payments: [
                {
                  id: `lnp-${Date.now()}`,
                  referenceNo: tSeq.ref,
                  dateTime: nowIso,
                  amount: amt,
                  balanceAfter: latestRem,
                  paymentMode: input.paymentMode ?? 'Cash',
                  processedBy: session?.name ?? 'Admin',
                  remarks: input.remarks?.trim() || undefined,
                },
                ...l.payments,
              ],
            };
          }),
          transactions: [mergedTxn, ...prev.transactions],
          counters: {
            ...prev.counters,
            txn: Math.max(prev.counters.txn ?? 1000, tSeq.nextCounter, nextCounter),
          },
        };
      });

      notify(`Collected EMI of ₹${amt.toLocaleString('en-IN')} for ${loan.loanNumber}.`);
      return { ok: true, txn };
    },
    [commitDb, notify, session, computeStaffCommission]
  );

  const addLoanPenalty = useCallback(
    (input: { loanId: string; amount: number; date?: string; remarks?: string }) => {
      const loan = (dbRef.current.loans ?? []).find((l) => l.id === input.loanId);
      if (!loan) return { ok: false, error: 'Personal loan not found.' };
      const amt = Math.round((Number(input.amount) || 0) * 100) / 100;
      if (amt <= 0) return { ok: false, error: 'Penalty amount must be greater than ₹0.' };

      const member = dbRef.current.members.find((m) => m.id === loan.memberId);
      const { ref, nextCounter } = nextTxnRef(dbRef.current);
      const newRemaining = Math.round((loan.remainingBalance + amt) * 100) / 100;
      const nowIso = input.date ? `${input.date}T12:00:00.000Z` : new Date().toISOString();

      const txn: TransactionRecord = {
        id: `txn-${Date.now()}`,
        referenceNo: ref,
        memberId: loan.memberId,
        memberName: member?.fullName ?? loan.memberId,
        accountNumber: loan.loanNumber,
        accountType: 'LN',
        type: TransactionType.LoanPenalty,
        direction: 'debit',
        amount: amt,
        paymentMode: 'Cash',
        balanceAfter: newRemaining,
        dateTime: nowIso,
        status: TransactionStatus.Completed,
        processedBy: session?.name ?? 'Admin',
        processedById: session?.userId ?? 'ADMIN',
        commissionEarned: 0,
        remarks:
          input.remarks?.trim() ||
          `Loan penalty added (New Remaining: ₹${newRemaining.toLocaleString('en-IN')})`,
      };

      commitDb((prev) => {
        const tSeq = prev.transactions.some((t) => t.referenceNo === txn.referenceNo)
          ? nextTxnRef(prev)
          : { ref: txn.referenceNo, nextCounter };
        const mergedTxn = { ...txn, referenceNo: tSeq.ref };
        return {
          ...prev,
          loans: (prev.loans ?? []).map((l) => {
            if (l.id !== input.loanId) return l;
            const latestPayable = Math.round((l.totalPayable + amt) * 100) / 100;
            const latestPenalty = Math.round(((l.penaltyAmount ?? 0) + amt) * 100) / 100;
            const latestRem = Math.round((l.remainingBalance + amt) * 100) / 100;
            return {
              ...l,
              totalPayable: latestPayable,
              penaltyAmount: latestPenalty,
              remainingBalance: latestRem,
              status: latestRem > 0 ? 'Active' : l.status,
              payments: [
                {
                  id: `lnp-${Date.now()}`,
                  referenceNo: tSeq.ref,
                  dateTime: nowIso,
                  amount: amt,
                  balanceAfter: latestRem,
                  entryType: 'penalty',
                  processedBy: session?.name ?? 'Admin',
                  remarks: input.remarks?.trim() || 'Loan Penalty',
                },
                ...l.payments,
              ],
            };
          }),
          transactions: [mergedTxn, ...prev.transactions],
          counters: {
            ...prev.counters,
            txn: Math.max(prev.counters.txn ?? 1000, tSeq.nextCounter, nextCounter),
          },
        };
      });

      notify(`Penalty of ₹${amt.toLocaleString('en-IN')} added to ${loan.loanNumber}.`);
      return { ok: true };
    },
    [commitDb, notify, session]
  );

  const deletePersonalLoan = useCallback(
    async (loanId: string, adminPassword: string) => {
      const check = await verifyAdminPassword(adminPassword);
      if (!check.ok) return check;
      try {
        await commitDbAsync((prev) => ({
          ...prev,
          loans: (prev.loans ?? []).filter((l) => l.id !== loanId),
        }));
        notify('Personal loan deleted.', 'info');
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : 'Could not delete loan from Firebase Realtime DB.',
        };
      }
    },
    [verifyAdminPassword, commitDbAsync, notify]
  );

  // TRANSACTIONS — IMMUTABLE LEDGER WITH REVERSALS ONLY
  const reverseTransaction = useCallback(
    (transactionId: string, reason: string) => {
      const orig = db.transactions.find((t) => t.id === transactionId);
      if (!orig) return { ok: false, error: 'Transaction not found.' };
      if (orig.status === TransactionStatus.Reversed) {
        return { ok: false, error: 'This transaction has already been reversed.' };
      }
      if (orig.type === TransactionType.Reversal) {
        return { ok: false, error: 'A reversal entry cannot itself be reversed.' };
      }

      const reverseDir = orig.direction === 'credit' ? 'debit' : 'credit';
      const { ref, nextCounter } = nextTxnRef(db);
      let updatedSavings = db.savingsAccounts;
      let updatedMD = db.mdAccounts;
      let balanceAfter = orig.balanceAfter;

      if (orig.accountType === 'SB') {
        const sb = db.savingsAccounts.find((a) => a.accountNumber === orig.accountNumber);
        if (sb) {
          const nextBal =
            reverseDir === 'credit' ? sb.balance + orig.amount : Math.max(0, sb.balance - orig.amount);
          balanceAfter = nextBal;
          updatedSavings = db.savingsAccounts.map((a) =>
            a.id === sb.id ? { ...a, balance: nextBal } : a
          );
        }
      } else if (orig.accountType === 'MD') {
        const md = db.mdAccounts.find((a) => a.accountNumber === orig.accountNumber);
        if (md) {
          const nextTot =
            reverseDir === 'credit'
              ? md.totalCollected + orig.amount
              : Math.max(0, md.totalCollected - orig.amount);
          balanceAfter = nextTot;
          updatedMD = db.mdAccounts.map((a) =>
            a.id === md.id ? { ...a, totalCollected: nextTot } : a
          );
        }
      }

      const reversal: TransactionRecord = {
        id: `txn-${Date.now()}`,
        referenceNo: ref,
        memberId: orig.memberId,
        memberName: orig.memberName,
        accountNumber: orig.accountNumber,
        accountType: orig.accountType,
        type: TransactionType.Reversal,
        direction: reverseDir,
        amount: orig.amount,
        balanceAfter,
        dateTime: new Date().toISOString(),
        status: TransactionStatus.Completed,
        processedBy: session?.name ?? 'Admin',
        processedById: session?.userId ?? 'ADMIN',
        remarks: `Reversal of ${orig.referenceNo}: ${reason || 'Correction entry'}`,
        reversedTransactionId: orig.referenceNo,
      };

      commitDb((prev) => {
        const nextTxns = [
          reversal,
          ...prev.transactions.map((t) =>
            t.id === orig.id ? { ...t, status: TransactionStatus.Reversed } : t
          ),
        ];
        const nextSavings = updatedSavings.map((a) =>
          orig.accountType === 'SB' && a.accountNumber === orig.accountNumber
            ? { ...a, monthlyClosingBalances: computeMonthlyClosingMap(a, nextTxns) }
            : a
        );
        return {
          ...prev,
          savingsAccounts: nextSavings,
          mdAccounts: updatedMD,
          transactions: nextTxns,
          counters: { ...prev.counters, txn: nextCounter },
        };
      });
      return { ok: true, reversal };
    },
    [db, commitDb, session]
  );

  // SETTINGS & DATA
  const updateSettings = useCallback(
    (updates: Partial<AppSettings>) => {
      commitDb((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...updates },
      }));
      notify('Settings saved successfully.');
    },
    [commitDb, notify]
  );

  const clearAllTransactions = useCallback(
    async (adminPassword: string) => {
      const check = await verifyAdminPassword(adminPassword);
      if (!check.ok) return check;
      try {
        await commitDbAsync((prev) => ({
          ...prev,
          transactions: [],
          counters: {
            ...prev.counters,
            txn: 0,
          },
        }));
        notify('All transactions have been cleared.', 'info');
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : 'Could not clear transactions in Firebase Realtime DB.',
        };
      }
    },
    [verifyAdminPassword, commitDbAsync, notify]
  );

  const exportBackupJSON = useCallback(() => {
    return JSON.stringify(db, null, 2);
  }, [db]);

  const restoreBackupJSON = useCallback(
    (raw: string) => {
      try {
        const parsed = JSON.parse(raw) as AppDatabase;
        if (!parsed.members || !parsed.settings || !parsed.transactions) {
          return { ok: false, error: 'Invalid backup JSON structure.' };
        }
        commitDb(() => parsed);
        notify('Database restored from JSON backup.');
        return { ok: true };
      } catch {
        return { ok: false, error: 'Could not parse JSON backup file.' };
      }
    },
    [commitDb, notify]
  );

  const resetDemoData = useCallback(() => {
    const empty = createEmptyDatabase();
    commitDb(() => empty);
    notify('All records have been cleared.', 'info');
  }, [commitDb, notify]);

  // ATTENDANCE & SALARY
  const parseShiftMinutes = (hhmm?: string, fallback = 600): number => {
    if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return fallback;
    const [h, m] = hhmm.split(':').map(Number);
    return h * 60 + m;
  };

  const parseStaffQrPayload = (rawText: string): string => {
    const trimmed = rawText.trim();
    if (!trimmed) return '';
    if (trimmed.toUpperCase().startsWith('RP-ATT:')) {
      return trimmed.slice(7).trim();
    }
    if (trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed) as { staffId?: string };
        if (parsed.staffId) return String(parsed.staffId).trim();
      } catch {
        // ignore JSON parse errors
      }
    }
    return trimmed;
  };

  const scanStaffAttendanceQR = useCallback(
    (input: { qrText: string; mode?: 'auto' | 'checkin' | 'checkout' }) => {
      if (session?.role !== UserRole.Admin) {
        return { ok: false, error: 'Only Admin can scan attendance QR codes.' };
      }
      const parsedId = parseStaffQrPayload(input.qrText);
      const staffMember = dbRef.current.staff.find(
        (s) => s.id.toLowerCase() === parsedId.toLowerCase()
      );
      if (!staffMember) {
        return { ok: false, error: `Invalid QR code (${parsedId || 'empty'}). Staff not found.` };
      }
      if (staffMember.status !== StaffStatus.Active) {
        return { ok: false, error: `${staffMember.fullName} (${staffMember.id}) is Inactive.` };
      }

      const now = new Date();
      const nowIso = now.toISOString();
      const today = localDateISO(now);
      const mode = input.mode ?? 'auto';
      const existingList = dbRef.current.attendance ?? [];
      const existing = existingList.find(
        (a) => a.staffId === staffMember.id && a.date === today
      );

      if (mode === 'checkin' && existing?.checkInTime) {
        return {
          ok: false,
          error: `${staffMember.fullName} already checked in today.`,
        };
      }
      if (mode === 'checkout' && !existing?.checkInTime) {
        return {
          ok: false,
          error: `${staffMember.fullName} has not checked in today yet.`,
        };
      }

      if (!existing || !existing.checkInTime) {
        const effectiveStart =
          staffMember.shiftStartTime || dbRef.current.settings.staffShiftStartTime;
        const shiftStartMins = parseShiftMinutes(effectiveStart, 10 * 60);
        const graceMins = Math.max(0, Number(dbRef.current.settings.staffLateGraceMinutes ?? 15));
        const nowMins = now.getHours() * 60 + now.getMinutes();
        const isLate = nowMins > shiftStartMins + graceMins;
        const lateMinutes = isLate ? Math.max(1, nowMins - shiftStartMins) : 0;
        let lateDeduction = 0;
        if (isLate) {
          const perDay = Number(staffMember.lateDeductionPerDay);
          const perHour = Number(staffMember.lateDeductionPerHour);
          const hasCustomDay = staffMember.lateDeductionPerDay !== undefined && Number.isFinite(perDay);
          const hasCustomHour = staffMember.lateDeductionPerHour !== undefined && Number.isFinite(perHour);
          if (hasCustomDay || hasCustomHour) {
            const dayPart = hasCustomDay ? Math.max(0, perDay) : 0;
            const hourPart = hasCustomHour
              ? Math.max(0, perHour) * (lateMinutes / 60)
              : 0;
            lateDeduction = Math.round((dayPart + hourPart) * 100) / 100;
          } else {
            lateDeduction = Math.max(
              0,
              Number(dbRef.current.settings.staffLateDeductionAmount ?? 100)
            );
          }
        }

        const record: StaffAttendanceRecord = {
          id: existing?.id ?? `att-${staffMember.id}-${today}`,
          staffId: staffMember.id,
          staffName: staffMember.fullName,
          date: today,
          checkInTime: nowIso,
          isLate,
          lateMinutes,
          lateDeduction,
          status: isLate ? 'Late' : 'Present',
          markedBy: 'QR Scanner',
          createdAt: existing?.createdAt ?? nowIso,
          updatedAt: nowIso,
        };

        commitDb((prev) => {
          const list = prev.attendance ?? [];
          const has = list.some((a) => a.staffId === staffMember.id && a.date === today);
          return {
            ...prev,
            attendance: has
              ? list.map((a) =>
                  a.staffId === staffMember.id && a.date === today ? record : a
                )
              : [record, ...list],
          };
        });

        notify(
          isLate
            ? `${staffMember.fullName} checked in LATE (${lateMinutes}m · Deduction ₹${lateDeduction}).`
            : `${staffMember.fullName} checked in On Time.`
        );
        return { ok: true, action: 'checkin' as const, record, staff: staffMember };
      }

      if (!existing.checkOutTime) {
        const LOCK_DURATION_MS = 5 * 60 * 1000;
        const elapsedMs = now.getTime() - new Date(existing.checkInTime).getTime();
        if (elapsedMs >= 0 && elapsedMs < LOCK_DURATION_MS) {
          const remainingSec = Math.ceil((LOCK_DURATION_MS - elapsedMs) / 1000);
          const mins = Math.floor(remainingSec / 60);
          const secs = remainingSec % 60;
          const waitText = mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
          return {
            ok: false,
            error: `QR locked for ${staffMember.fullName}. Check-In already marked — wait ${waitText} before Check-Out.`,
          };
        }
        const effectiveEnd =
          staffMember.shiftEndTime || dbRef.current.settings.staffShiftEndTime;
        const shiftEndMins = parseShiftMinutes(effectiveEnd, 18 * 60);
        const nowOutMins = now.getHours() * 60 + now.getMinutes();
        const isEarlyCheckout = nowOutMins < shiftEndMins;
        const earlyCheckoutMinutes = isEarlyCheckout ? Math.max(1, shiftEndMins - nowOutMins) : 0;
        const nextStatus: StaffAttendanceRecord['status'] = isEarlyCheckout
          ? existing.isLate
            ? existing.status
            : 'Early Checkout'
          : existing.status;

        const updatedRecord: StaffAttendanceRecord = {
          ...existing,
          checkOutTime: nowIso,
          isEarlyCheckout,
          earlyCheckoutMinutes,
          status: nextStatus,
          updatedAt: nowIso,
        };
        commitDb((prev) => ({
          ...prev,
          attendance: (prev.attendance ?? []).map((a) =>
            a.id === existing.id ? updatedRecord : a
          ),
        }));
        notify(
          isEarlyCheckout
            ? `${staffMember.fullName} checked out EARLY (${earlyCheckoutMinutes}m before shift end).`
            : `${staffMember.fullName} checked out.`
        );
        return { ok: true, action: 'checkout' as const, record: updatedRecord, staff: staffMember };
      }

      return {
        ok: false,
        error: `${staffMember.fullName} already completed Check-In and Check-Out today.`,
      };
    },
    [session, commitDb, notify]
  );

  const upsertManualAttendance = useCallback(
    (input: {
      staffId: string;
      date: string;
      checkInHHMM?: string;
      checkOutHHMM?: string;
      isLate?: boolean;
      lateMinutes?: number;
      lateDeduction?: number;
      status?: StaffAttendanceRecord['status'];
      remarks?: string;
    }) => {
      if (session?.role !== UserRole.Admin) {
        return { ok: false, error: 'Only Admin can modify attendance.' };
      }
      const staffMember = dbRef.current.staff.find((s) => s.id === input.staffId);
      if (!staffMember) return { ok: false, error: 'Staff not found.' };
      if (!input.date) return { ok: false, error: 'Select a valid date.' };

      const toLocalIso = (dateStr: string, hhmm?: string): string | undefined => {
        if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return undefined;
        const [y, m, d] = dateStr.split('-').map(Number);
        const [hh, mm] = hhmm.split(':').map(Number);
        return new Date(y, m - 1, d, hh, mm, 0).toISOString();
      };

      const checkInIso = toLocalIso(input.date, input.checkInHHMM);
      const checkOutIso = toLocalIso(input.date, input.checkOutHHMM);
      const effectiveStart =
        staffMember.shiftStartTime || dbRef.current.settings.staffShiftStartTime;
      const shiftStartMins = parseShiftMinutes(effectiveStart, 10 * 60);
      const graceMins = Math.max(0, Number(dbRef.current.settings.staffLateGraceMinutes ?? 15));

      let computedLate = input.isLate;
      let computedLateMins = input.lateMinutes ?? 0;
      if (computedLate === undefined && input.checkInHHMM && /^\d{2}:\d{2}$/.test(input.checkInHHMM)) {
        const inMins = parseShiftMinutes(input.checkInHHMM, 0);
        computedLate = inMins > shiftStartMins + graceMins;
        computedLateMins = computedLate ? Math.max(1, inMins - shiftStartMins) : 0;
      }
      const isLate = Boolean(computedLate);
      let defaultDeduction = Math.max(
        0,
        Number(dbRef.current.settings.staffLateDeductionAmount ?? 100)
      );
      if (isLate) {
        const perDay = Number(staffMember.lateDeductionPerDay);
        const perHour = Number(staffMember.lateDeductionPerHour);
        const hasCustomDay =
          staffMember.lateDeductionPerDay !== undefined && Number.isFinite(perDay);
        const hasCustomHour =
          staffMember.lateDeductionPerHour !== undefined && Number.isFinite(perHour);
        if (hasCustomDay || hasCustomHour) {
          const dayPart = hasCustomDay ? Math.max(0, perDay) : 0;
          const hourPart = hasCustomHour
            ? Math.max(0, perHour) * (computedLateMins / 60)
            : 0;
          defaultDeduction = Math.round((dayPart + hourPart) * 100) / 100;
        }
      }
      const lateDeduction =
        input.lateDeduction !== undefined
          ? Math.max(0, Number(input.lateDeduction) || 0)
          : isLate
          ? defaultDeduction
          : 0;

      const existing = (dbRef.current.attendance ?? []).find(
        (a) => a.staffId === staffMember.id && a.date === input.date
      );
      const nowIso = new Date().toISOString();
      const record: StaffAttendanceRecord = {
        id: existing?.id ?? `att-${staffMember.id}-${input.date}`,
        staffId: staffMember.id,
        staffName: staffMember.fullName,
        date: input.date,
        checkInTime: checkInIso ?? existing?.checkInTime,
        checkOutTime: checkOutIso ?? existing?.checkOutTime,
        isLate,
        lateMinutes: computedLateMins,
        lateDeduction,
        status: input.status ?? (isLate ? 'Late' : 'Present'),
        markedBy: 'Manual',
        remarks: input.remarks?.trim() || undefined,
        createdAt: existing?.createdAt ?? nowIso,
        updatedAt: nowIso,
      };

      commitDb((prev) => {
        const list = prev.attendance ?? [];
        const has = list.some((a) => a.staffId === staffMember.id && a.date === input.date);
        return {
          ...prev,
          attendance: has
            ? list.map((a) =>
                a.staffId === staffMember.id && a.date === input.date ? record : a
              )
            : [record, ...list],
        };
      });

      notify(`Attendance saved for ${staffMember.fullName} (${input.date}).`);
      return { ok: true, record };
    },
    [session, commitDb, notify]
  );

  const updateAttendanceRecord = useCallback(
    (recordId: string, updates: Partial<StaffAttendanceRecord>) => {
      commitDb((prev) => ({
        ...prev,
        attendance: (prev.attendance ?? []).map((a) =>
          a.id === recordId
            ? { ...a, ...updates, updatedAt: new Date().toISOString() }
            : a
        ),
      }));
      notify('Attendance record updated.');
    },
    [commitDb, notify]
  );

  const deleteAttendanceRecord = useCallback(
    (recordId: string) => {
      commitDb((prev) => ({
        ...prev,
        attendance: (prev.attendance ?? []).filter((a) => a.id !== recordId),
      }));
      notify('Attendance record removed.', 'info');
    },
    [commitDb, notify]
  );

  const updateStaffSalary = useCallback(
    (staffId: string, monthlySalary: number) => {
      const cleanSalary = Math.max(0, Math.round((Number(monthlySalary) || 0) * 100) / 100);
      commitDb((prev) => ({
        ...prev,
        staff: prev.staff.map((s) =>
          s.id === staffId ? { ...s, monthlySalary: cleanSalary } : s
        ),
      }));
      notify('Staff monthly salary updated.');
    },
    [commitDb, notify]
  );

  return (
    <AppContext.Provider
      value={{
        db,
        session,
        toasts,
        notify,
        dismissToast,
        loginAdmin,
        loginStaff,
        loginAsStaff,
        loginAsMember,
        returnToAdmin,
        loginMember,
        completeMemberPasswordChange,
        logout,
        registerStaff,
        updateStaff,
        toggleStaffStatus,
        deleteStaff,
        assignMembersToStaff,
        getStaffById,
        scanStaffAttendanceQR,
        upsertManualAttendance,
        updateAttendanceRecord,
        deleteAttendanceRecord,
        updateStaffSalary,
        registerMember,
        updateMember,
        updateMemberPassword,
        resetAllMemberPasswords,
        toggleMemberStatus,
        deleteMember,
        openSavingsAccount,
        savingsDeposit,
        savingsWithdraw,
        updateSavingsStatus,
        updateSavingsLien,
        recordSavingsLienPayment,
        saveSavingsMonthlyClosings,
        approveSavingsInterestCredit,
        openMDAccount,
        recordMDCollection,
        updateMDStatus,
        updateMDLien,
        recordMDLienPayment,
        deleteMDAccount,
        openFDAccount,
        renewFD,
        closeFDPremature,
        deleteFDAccount,
        openRDAccount,
        collectRDInstallment,
        markRDInstallmentMissed,
        deleteRDInstallment,
        updateRDLien,
        recordRDLienPayment,
        closeAccount,
        restoreAccount,
        addAccountingLedger,
        updateLedgerOpeningBalance,
        addAccountingVoucher,
        deleteAccountingVoucher,
        issuePersonalLoan,
        collectLoanEMI,
        addLoanPenalty,
        deletePersonalLoan,
        reverseTransaction,
        updateSettings,
        clearAllTransactions,
        exportBackupJSON,
        restoreBackupJSON,
        resetDemoData,
        getMemberById,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
