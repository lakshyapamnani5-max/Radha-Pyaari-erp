import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Home,
  IndianRupee,
  Users,
  FileText,
  Menu,
  Bell,
  X,
  LogOut,
  Search,
  UserPlus,
  PlusCircle,
  Printer,
  Copy,
  ArrowRight,
  ArrowDownLeft,
  ArrowUpRight,
  ChevronRight,
  ChevronLeft,
  Wallet,
  Coins,
  CalendarClock,
  Landmark,
  Briefcase,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  AccountStatus,
  DepositFrequency,
  InterestPayoutType,
  KycStatus,
  Member,
  MemberStatus,
  MembershipType,
} from '../types';
import { computeStaffMetrics } from '../services/staffStats';
import { formatDate, formatDateTime, formatINR, todayISO } from '../services/format';
import { BrandLogo } from '../components/common/BrandLogo';
import { MemberAvatar, StatusText } from '../components/common/StatusText';
import { Modal } from '../components/common/Modal';
import { PrintModal, PrintPayload } from '../components/common/PrintModal';
import { PWAInstallButton } from '../components/common/PWAInstallButton';
import {
  CardLotusWatermark,
  PiggyBankGoldIcon,
} from '../components/mobile/MobileIllustrations';

type StaffTab = 'home' | 'collect' | 'customers' | 'ledger';
type OpenAccountKind = 'SB' | 'MD' | 'RD' | 'FD';

export const StaffPortal: React.FC = () => {
  const {
    db,
    session,
    logout,
    notify,
    registerMember,
    openSavingsAccount,
    savingsDeposit,
    openMDAccount,
    recordMDCollection,
    openFDAccount,
    openRDAccount,
    collectRDInstallment,
  } = useApp();
  const navigate = useNavigate();

  const staff = useMemo(
    () =>
      db.staff.find((s) => s.id === session?.userId) ?? {
        id: session?.userId ?? 'STAFF',
        fullName: session?.name ?? 'Field Agent',
        mobile: '',
        email: session?.email ?? '',
        commissionRate: 0,
        accountOpeningBonus: 0,
        assignedArea: '',
        joiningDate: todayISO(),
        status: 'Active' as const,
        avatarColor: '#172E47',
        createdAt: new Date().toISOString(),
      },
    [db.staff, session]
  );

  const metrics = useMemo(
    () => computeStaffMetrics(db, staff as Parameters<typeof computeStaffMetrics>[1]),
    [db, staff]
  );

  const [tab, setTab] = useState<StaffTab>('home');
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [accountsModalOpen, setAccountsModalOpen] = useState(false);

  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedMemberId, setSelectedMemberId] = useState<string>('');
  const [txnSearch, setTxnSearch] = useState('');
  const [txnTypeFilter, setTxnTypeFilter] = useState<'ALL' | 'SB' | 'MD' | 'RD' | 'FD'>('ALL');
  const [txnScope, setTxnScope] = useState<'mine' | 'all'>('mine');
  const [printDoc, setPrintDoc] = useState<PrintPayload | null>(null);

  // Collection Modal state
  const [collectTarget, setCollectTarget] = useState<{
    kind: 'SB' | 'MD' | 'RD';
    accountId: string;
    accountNumber: string;
    memberName: string;
    memberId: string;
    defaultAmount: string;
    rdInstallmentNumber?: number;
    rdPenalty?: number;
  } | null>(null);
  const [collectAmount, setCollectAmount] = useState('');
  const [collectRemarks, setCollectRemarks] = useState('');
  const [applyPenalty, setApplyPenalty] = useState(true);

  // Open Account Modal state
  const [openAccMember, setOpenAccMember] = useState<Member | null>(null);
  const [openAccKind, setOpenAccKind] = useState<OpenAccountKind>('SB');
  const [accForm, setAccForm] = useState({
    openingDate: todayISO(),
    amount: '500',
    frequency: DepositFrequency.Daily,
    tenureMonths: '12',
    interestRate: String(db.settings.rdInterestRate || 7.25),
    fdSchemeId: db.settings.fdSchemes[0]?.id ?? '',
    payoutType: InterestPayoutType.Cumulative,
    autoRenew: false,
    remarks: '',
  });

  // Add Customer Modal state
  const [addCustOpen, setAddCustOpen] = useState(false);
  const [addingCust, setAddingCust] = useState(false);
  const [custError, setCustError] = useState('');
  const [custForm, setCustForm] = useState({
    fullName: '',
    fatherOrSpouseName: '',
    mobile: '',
    email: '',
    password: '',
    houseNo: '',
    city: 'Jaipur',
    state: 'Rajasthan',
    pinCode: '',
    aadhaarNumber: '',
    panNumber: '',
    nomineeName: '',
    nomineeRelationship: 'Spouse',
    nomineeMobile: '',
  });

  const filteredMembers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return db.members;
    return db.members.filter(
      (m) =>
        m.fullName.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q) ||
        m.mobile.includes(q) ||
        (m.email ?? '').toLowerCase().includes(q)
    );
  }, [db.members, customerSearch]);

  const activeMember = useMemo(
    () => (selectedMemberId ? db.members.find((m) => m.id === selectedMemberId) ?? null : null),
    [db.members, selectedMemberId]
  );

  const activeMemberAccounts = useMemo(() => {
    if (!activeMember) return null;
    return {
      sb: db.savingsAccounts.filter((a) => a.memberId === activeMember.id),
      md: db.mdAccounts.filter((a) => a.memberId === activeMember.id),
      rd: db.rdAccounts.filter((a) => a.memberId === activeMember.id),
      fd: db.fdAccounts.filter((a) => a.memberId === activeMember.id),
    };
  }, [db, activeMember]);

  const visibleTxns = useMemo(() => {
    const source = txnScope === 'mine' ? metrics.transactions : db.transactions;
    const q = txnSearch.trim().toLowerCase();
    return source.filter((t) => {
      if (txnTypeFilter !== 'ALL' && t.accountType !== txnTypeFilter) return false;
      if (!q) return true;
      return (
        t.referenceNo.toLowerCase().includes(q) ||
        t.memberName.toLowerCase().includes(q) ||
        t.accountNumber.toLowerCase().includes(q) ||
        t.processedBy.toLowerCase().includes(q)
      );
    });
  }, [txnScope, metrics.transactions, db.transactions, txnTypeFilter, txnSearch]);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good Morning,' : hour < 17 ? 'Good Afternoon,' : 'Good Evening,';

  const copyStaffId = () => {
    navigator.clipboard?.writeText(staff.id).catch(() => {});
    notify(`Copied ${staff.id}`);
  };

  const handleLogout = async () => {
    await logout();
    notify('Signed out.', 'info');
    navigate('/login', { replace: true });
  };

  const openCollectModal = (target: NonNullable<typeof collectTarget>) => {
    setCollectTarget(target);
    setCollectAmount(target.defaultAmount);
    setCollectRemarks('');
    setApplyPenalty((target.rdPenalty ?? 0) > 0);
  };

  const handleCollectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectTarget) return;

    if (collectTarget.kind === 'SB') {
      const amt = Number(collectAmount);
      if (!amt || amt <= 0) {
        notify('Enter a valid deposit amount.', 'error');
        return;
      }
      const txn = savingsDeposit(
        collectTarget.accountId,
        amt,
        collectRemarks.trim() || 'Field agent savings collection'
      );
      if (txn) {
        notify(`Collected ${formatINR(amt)} into ${collectTarget.accountNumber}.`);
        setPrintDoc({
          title: 'Collection Receipt',
          referenceNo: txn.referenceNo,
          issuedAt: txn.dateTime,
          amountHighlight: { label: 'Savings Deposit', value: formatINR(txn.amount) },
          rows: [
            { label: 'Reference No', value: txn.referenceNo, mono: true },
            { label: 'Customer', value: `${txn.memberName} (${txn.memberId})` },
            { label: 'Account', value: txn.accountNumber, mono: true },
            { label: 'Collected By', value: `${staff.fullName} (${staff.id})` },
            { label: 'Remarks', value: txn.remarks ?? '—' },
          ],
        });
      }
    } else if (collectTarget.kind === 'MD') {
      const amt = Number(collectAmount);
      if (!amt || amt <= 0) {
        notify('Enter a valid MD collection amount.', 'error');
        return;
      }
      const txn = recordMDCollection(
        collectTarget.accountId,
        amt,
        collectRemarks.trim() || 'Field agent MD collection'
      );
      if (txn) {
        notify(`Collected ${formatINR(amt)} for ${collectTarget.accountNumber}.`);
        setPrintDoc({
          title: 'MD Collection Receipt',
          referenceNo: txn.referenceNo,
          issuedAt: txn.dateTime,
          amountHighlight: { label: 'Mini Deposit Collection', value: formatINR(txn.amount) },
          rows: [
            { label: 'Reference No', value: txn.referenceNo, mono: true },
            { label: 'Customer', value: `${txn.memberName} (${txn.memberId})` },
            { label: 'Account', value: txn.accountNumber, mono: true },
            { label: 'Collected By', value: `${staff.fullName} (${staff.id})` },
            { label: 'Remarks', value: txn.remarks ?? '—' },
          ],
        });
      }
    } else if (collectTarget.kind === 'RD' && collectTarget.rdInstallmentNumber) {
      const txn = collectRDInstallment(
        collectTarget.accountId,
        collectTarget.rdInstallmentNumber,
        applyPenalty
      );
      if (txn) {
        notify(
          `RD instalment #${collectTarget.rdInstallmentNumber} collected (${formatINR(txn.amount)}).`
        );
        setPrintDoc({
          title: 'RD Instalment Receipt',
          referenceNo: txn.referenceNo,
          issuedAt: txn.dateTime,
          amountHighlight: { label: 'RD Collection', value: formatINR(txn.amount) },
          rows: [
            { label: 'Reference No', value: txn.referenceNo, mono: true },
            { label: 'Customer', value: `${txn.memberName} (${txn.memberId})` },
            { label: 'Account', value: txn.accountNumber, mono: true },
            { label: 'Collected By', value: `${staff.fullName} (${staff.id})` },
            { label: 'Remarks', value: txn.remarks ?? '—' },
          ],
        });
      }
    }

    setCollectTarget(null);
  };

  const openAccountModalFor = (member: Member, kind: OpenAccountKind) => {
    setOpenAccMember(member);
    setOpenAccKind(kind);
    const firstScheme = db.settings.fdSchemes[0];
    setAccForm({
      openingDate: todayISO(),
      amount: kind === 'SB' ? '500' : kind === 'MD' ? '100' : kind === 'RD' ? '1000' : '10000',
      frequency: DepositFrequency.Daily,
      tenureMonths: kind === 'FD' ? String(firstScheme?.tenureMonths ?? 12) : '12',
      interestRate: String(
        kind === 'RD'
          ? db.settings.rdInterestRate
          : kind === 'FD'
          ? firstScheme?.rate ?? 7.25
          : db.settings.savingsInterestRate
      ),
      fdSchemeId: firstScheme?.id ?? '',
      payoutType: InterestPayoutType.Cumulative,
      autoRenew: false,
      remarks: '',
    });
  };

  const handleOpenAccountSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!openAccMember) return;
    const amt = Math.max(0, Number(accForm.amount) || 0);

    if (openAccKind === 'SB') {
      const { account } = openSavingsAccount({
        memberId: openAccMember.id,
        openingDate: accForm.openingDate,
        initialDeposit: amt,
        status: AccountStatus.Active,
        remarks: accForm.remarks.trim() || `Opened by ${staff.fullName}`,
      });
      notify(`Savings account ${account.accountNumber} opened.`);
    } else if (openAccKind === 'MD') {
      if (amt <= 0) {
        notify('Enter a valid deposit amount.', 'error');
        return;
      }
      const md = openMDAccount({
        memberId: openAccMember.id,
        depositAmount: amt,
        frequency: accForm.frequency,
        openingDate: accForm.openingDate,
        tenureMonths: Math.max(1, Number(accForm.tenureMonths) || 12),
        remarks: accForm.remarks.trim() || `Opened by ${staff.fullName}`,
      });
      notify(`MD account ${md.accountNumber} opened.`);
    } else if (openAccKind === 'RD') {
      if (amt <= 0) {
        notify('Enter a valid monthly RD instalment amount.', 'error');
        return;
      }
      const { rd } = openRDAccount({
        memberId: openAccMember.id,
        monthlyAmount: amt,
        interestRate: Number(accForm.interestRate) || db.settings.rdInterestRate,
        tenureMonths: Math.max(3, Number(accForm.tenureMonths) || 12),
        startDate: accForm.openingDate,
      });
      notify(`RD account ${rd.accountNumber} opened with 1st instalment.`);
    } else if (openAccKind === 'FD') {
      if (amt <= 0) {
        notify('Enter a valid FD principal amount.', 'error');
        return;
      }
      const scheme = db.settings.fdSchemes.find((s) => s.id === accForm.fdSchemeId);
      const { fd } = openFDAccount({
        memberId: openAccMember.id,
        schemeName: scheme?.name ?? 'Custom FD',
        principalAmount: amt,
        interestRate: scheme?.rate ?? (Number(accForm.interestRate) || 7.25),
        tenureMonths: scheme?.tenureMonths ?? Math.max(3, Number(accForm.tenureMonths) || 12),
        openingDate: accForm.openingDate,
        payoutType: accForm.payoutType,
        autoRenew: accForm.autoRenew,
      });
      notify(`FD account ${fd.accountNumber} opened.`);
    }

    setOpenAccMember(null);
  };

  const handleAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (addingCust) return;
    setCustError('');

    if (!/^\d{10}$/.test(custForm.mobile.trim())) {
      setCustError('Enter a valid 10-digit customer mobile number.');
      return;
    }
    if (!/^\d{12}$/.test(custForm.aadhaarNumber.replace(/\s/g, ''))) {
      setCustError('Enter a valid 12-digit Aadhaar number.');
      return;
    }
    if (!/^[A-Z]{5}\d{4}[A-Z]$/i.test(custForm.panNumber.trim())) {
      setCustError('Enter a valid PAN number (e.g. ABCDE1234F).');
      return;
    }
    if (!/^\d{6}$/.test(custForm.pinCode.trim())) {
      setCustError('Enter a valid 6-digit PIN code.');
      return;
    }
    if (!/^\d{10}$/.test(custForm.nomineeMobile.trim())) {
      setCustError('Enter a valid 10-digit nominee mobile number.');
      return;
    }
    if (custForm.password.length < 6) {
      setCustError('Password must be at least 6 characters.');
      return;
    }

    setAddingCust(true);
    try {
      const res = await registerMember(
        {
          fullName: custForm.fullName.trim(),
          fatherOrSpouseName: custForm.fatherOrSpouseName.trim(),
          dob: '1990-01-01',
          gender: 'Male',
          maritalStatus: 'Married',
          occupation: 'Member',
          annualIncome: 0,
          mobile: custForm.mobile.trim(),
          email: custForm.email.trim().toLowerCase(),
          houseNo: custForm.houseNo.trim(),
          street: '',
          area: '',
          city: custForm.city.trim(),
          state: custForm.state.trim(),
          pinCode: custForm.pinCode.trim(),
          aadhaarNumber: custForm.aadhaarNumber.replace(/\s/g, ''),
          panNumber: custForm.panNumber.trim().toUpperCase(),
          kycStatus: KycStatus.Pending,
          kycDocs: {},
          nominee: {
            fullName: custForm.nomineeName.trim(),
            relationship: custForm.nomineeRelationship,
            dob: '1992-01-01',
            gender: 'Female',
            mobile: custForm.nomineeMobile.trim(),
            address: `${custForm.houseNo.trim()}, ${custForm.city.trim()}, ${custForm.state.trim()} - ${custForm.pinCode.trim()}`,
          },
          membershipType: MembershipType.Individual,
          joiningDate: todayISO(),
          status: MemberStatus.Active,
        },
        custForm.password
      );
      if (!res.ok || !res.member) {
        setCustError(res.error || 'Could not register customer.');
        return;
      }
      notify(`Customer ${res.member.fullName} (${res.member.id}) registered.`);
      setSelectedMemberId(res.member.id);
      setAddCustOpen(false);
      setCustForm({
        fullName: '',
        fatherOrSpouseName: '',
        mobile: '',
        email: '',
        password: '',
        houseNo: '',
        city: 'Jaipur',
        state: 'Rajasthan',
        pinCode: '',
        aadhaarNumber: '',
        panNumber: '',
        nomineeName: '',
        nomineeRelationship: 'Spouse',
        nomineeMobile: '',
      });
    } finally {
      setAddingCust(false);
    }
  };

  const navItems: {
    id: StaffTab;
    label: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'collect', label: 'Collect', icon: IndianRupee },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'ledger', label: 'Ledger', icon: FileText },
  ];

  const previewCommission = useMemo(() => {
    const amt =
      collectTarget?.kind === 'RD'
        ? Number(collectTarget.defaultAmount) + (applyPenalty ? collectTarget.rdPenalty ?? 0 : 0)
        : Number(collectAmount) || 0;
    return Math.round(((amt * (staff.commissionRate || 0)) / 100) * 100) / 100;
  }, [collectTarget, collectAmount, applyPenalty, staff.commissionRate]);

  const notifications = [
    ...metrics.transactions.slice(0, 4).map((t) => ({
      title: `${t.type} · ${t.direction === 'credit' ? '+' : '−'}${formatINR(t.amount)}`,
      sub: `${t.memberName} (${t.accountNumber}) · ${formatDate(t.dateTime)}`,
    })),
    ...metrics.openedAccounts.slice(0, 2).map((a) => ({
      title: `Opened ${a.kind} · ${a.accountNumber}`,
      sub: `${a.memberName} · ${formatDate(a.openingDate)}`,
    })),
  ];

  return (
    <div className="min-h-screen bg-[#F2ECE0] flex items-center justify-center md:py-5 md:px-4">
      {/* Authentic Mobile Frame centered on desktop, full-bleed on mobile (matches MobileBankingApp) */}
      <div className="w-full md:max-w-[430px] min-h-screen md:min-h-[820px] md:max-h-[900px] bg-[#FBF8F1] md:rounded-[34px] md:border md:border-[#E2D8C2] md:shadow-[0_24px_60px_rgba(17,44,72,0.14)] flex flex-col relative overflow-hidden">
        {/* Scrollable Viewport */}
        <div className="flex-1 overflow-y-auto pb-28">
          {/* HOME TAB */}
          {tab === 'home' && (
            <div className="px-4 pt-3 pb-4 space-y-4">
              {/* Top Bar: Hamburger + Bell */}
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setMenuOpen(true)}
                  aria-label="Open menu"
                  className="w-10 h-10 flex items-center justify-center rounded-xl text-[#112C48] hover:bg-[#F2EAD8] transition-colors"
                >
                  <Menu className="w-6 h-6" strokeWidth={1.9} />
                </button>
                <span className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#9C7A32]">
                  Staff Agent
                </span>
                <button
                  type="button"
                  onClick={() => setNotifOpen(true)}
                  aria-label="Notifications"
                  className="w-10 h-10 flex items-center justify-center rounded-xl text-[#112C48] hover:bg-[#F2EAD8] transition-colors relative"
                >
                  <Bell className="w-5 h-5" strokeWidth={1.9} fill="#112C48" />
                  {notifications.length > 0 && (
                    <span className="w-2 h-2 rounded-full bg-[#DC2626] border border-[#FBF8F1] absolute top-2 right-2" />
                  )}
                </button>
              </div>

              {/* Greeting Header */}
              <div className="flex items-center gap-3 px-1">
                <div className="w-12 h-12 rounded-full bg-[#F3E9D2] border border-[#E4D5B3] flex items-center justify-center shrink-0">
                  <Briefcase className="w-5 h-5 text-[#9C7A32]" strokeWidth={1.8} />
                </div>
                <div className="min-w-0">
                  <p className="text-[12px] text-[#556474] leading-tight">{greeting}</p>
                  <h1 className="font-serif-heading text-[21px] font-bold text-[#112C48] leading-tight truncate">
                    {staff.fullName}
                  </h1>
                  <p className="text-[11.5px] font-medium text-[#556474] leading-tight mt-0.5">
                    Staff ID: <span className="font-mono text-[#112C48]">{staff.id}</span>
                    {staff.assignedArea ? ` · ${staff.assignedArea}` : ''}
                  </p>
                </div>
              </div>

              {/* Signature Navy Hero Card (matching Customer Savings Card) */}
              <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#204569] via-[#133252] to-[#0D233A] p-5 text-white shadow-[0_10px_24px_rgba(17,44,72,0.22)]">
                <CardLotusWatermark className="absolute -right-2 -bottom-2 w-32 h-24 pointer-events-none" />

                <div className="relative z-10 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[14px] font-medium text-white/95">Today's Collection</p>
                    <div className="flex items-center gap-2 mt-1">
                      <p className="text-[12px] text-[#D3DCE6] font-mono truncate">
                        Total: {formatINR(metrics.totalCollected)}
                      </p>
                      <button
                        type="button"
                        onClick={copyStaffId}
                        aria-label="Copy staff ID"
                        className="text-[#E0C178] hover:text-white shrink-0"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-[29px] font-bold tracking-tight tabular-nums leading-tight mt-3">
                      {formatINR(metrics.todayCollected, true)}
                    </p>
                    <button
                      type="button"
                      onClick={() => setTab('ledger')}
                      className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#E2C278] hover:text-white transition-colors"
                    >
                      <span>View Collections</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="shrink-0 pr-1">
                    <PiggyBankGoldIcon className="w-[74px] h-[68px]" />
                  </div>
                </div>
              </div>

              {/* 2x2 Quick Action Tiles */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setTab('collect')}
                  className="bg-white border border-[#EAE2D0] hover:border-[#C49A45] rounded-2xl px-3.5 py-3.5 flex items-center gap-2.5 shadow-[0_2px_8px_rgba(17,44,72,0.04)] text-left transition-colors"
                >
                  <IndianRupee className="w-6 h-6 text-[#B58E3C] shrink-0" strokeWidth={1.8} />
                  <span className="text-[13px] font-semibold text-[#112C48] leading-snug">
                    Daily Collection
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setTab('customers')}
                  className="bg-white border border-[#EAE2D0] hover:border-[#C49A45] rounded-2xl px-3.5 py-3.5 flex items-center gap-2.5 shadow-[0_2px_8px_rgba(17,44,72,0.04)] text-left transition-colors"
                >
                  <PlusCircle className="w-6 h-6 text-[#B58E3C] shrink-0" strokeWidth={1.8} />
                  <span className="text-[13px] font-semibold text-[#112C48] leading-snug">
                    Open Account
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setAddCustOpen(true)}
                  className="bg-white border border-[#EAE2D0] hover:border-[#C49A45] rounded-2xl px-3.5 py-3.5 flex items-center gap-2.5 shadow-[0_2px_8px_rgba(17,44,72,0.04)] text-left transition-colors"
                >
                  <UserPlus className="w-6 h-6 text-[#B58E3C] shrink-0" strokeWidth={1.8} />
                  <span className="text-[13px] font-semibold text-[#112C48] leading-snug">
                    Add Customer
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setTab('ledger')}
                  className="bg-white border border-[#EAE2D0] hover:border-[#C49A45] rounded-2xl px-3.5 py-3.5 flex items-center gap-2.5 shadow-[0_2px_8px_rgba(17,44,72,0.04)] text-left transition-colors"
                >
                  <FileText className="w-6 h-6 text-[#B58E3C] shrink-0" strokeWidth={1.8} />
                  <span className="text-[13px] font-semibold text-[#112C48] leading-snug">
                    Transactions
                  </span>
                </button>
              </div>

              {/* My Performance Card (matching Customer "My Holdings" Card) */}
              <div className="bg-white border border-[#EAE2D0] rounded-2xl overflow-hidden shadow-[0_2px_10px_rgba(17,44,72,0.04)]">
                <button
                  type="button"
                  onClick={() => setAccountsModalOpen(true)}
                  className="w-full px-4 py-3 bg-[#F4EBD7] flex items-center justify-between text-left"
                >
                  <span className="font-serif-heading text-[16px] font-bold text-[#112C48]">
                    My Performance
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#A88235]" strokeWidth={2.2} />
                </button>

                <div className="divide-y divide-[#F0E9DA]">
                  <button
                    type="button"
                    onClick={() => setAccountsModalOpen(true)}
                    className="w-full px-4 py-3 flex items-center justify-between gap-2 hover:bg-[#FBF8F1] transition-colors"
                  >
                    <span className="flex items-center gap-2.5 text-[13.5px] font-medium text-[#112C48]">
                      <Wallet className="w-[18px] h-[18px] text-[#B58E3C]" strokeWidth={1.8} />
                      Accounts Opened
                    </span>
                    <span className="font-mono text-[14px] font-bold text-[#112C48] tabular-nums">
                      {metrics.totalAccountsOpened}
                    </span>
                  </button>

                  <div className="px-4 py-2.5 bg-[#FBF8F1]/70 flex items-center justify-between text-[11.5px] text-[#5C6B7C] tabular-nums">
                    <span>SB: <strong className="text-[#112C48]">{metrics.sbOpened}</strong></span>
                    <span>MD: <strong className="text-[#112C48]">{metrics.mdOpened}</strong></span>
                    <span>RD: <strong className="text-[#112C48]">{metrics.rdOpened}</strong></span>
                    <span>FD: <strong className="text-[#112C48]">{metrics.fdOpened}</strong></span>
                  </div>

                  <div className="px-4 py-3 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2.5 text-[13.5px] font-medium text-[#112C48]">
                      <Coins className="w-[18px] h-[18px] text-[#B58E3C]" strokeWidth={1.8} />
                      Collection Commission ({staff.commissionRate}%)
                    </span>
                    <span className="font-mono text-[14px] font-bold text-[#166534] tabular-nums">
                      {formatINR(metrics.collectionCommission)}
                    </span>
                  </div>

                  <div className="px-4 py-3 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2.5 text-[13.5px] font-medium text-[#112C48]">
                      <Landmark className="w-[18px] h-[18px] text-[#B58E3C]" strokeWidth={1.8} />
                      Opening Bonus ({formatINR(staff.accountOpeningBonus)}/acct)
                    </span>
                    <span className="font-mono text-[14px] font-bold text-[#112C48] tabular-nums">
                      {formatINR(metrics.openingBonusEarned)}
                    </span>
                  </div>

                  <div className="px-4 py-3 flex items-center justify-between gap-2 bg-[#FAF6ED]/60">
                    <span className="text-[13.5px] font-semibold text-[#112C48]">
                      Total Estimated Commission
                    </span>
                    <span className="font-mono text-[15px] font-bold text-[#9C7A32] tabular-nums">
                      {formatINR(metrics.totalCommission)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Recent Activity */}
              <div className="bg-white border border-[#EAE2D0] rounded-2xl overflow-hidden shadow-[0_2px_10px_rgba(17,44,72,0.04)]">
                <div className="px-4 py-3 bg-[#F4EBD7]/70 flex items-center justify-between">
                  <span className="font-serif-heading text-[15px] font-bold text-[#112C48]">
                    Recent Collections
                  </span>
                  <button
                    type="button"
                    onClick={() => setTab('ledger')}
                    className="text-[11.5px] font-semibold text-[#9C7A32]"
                  >
                    See All
                  </button>
                </div>
                {metrics.transactions.length === 0 ? (
                  <p className="px-4 py-6 text-center text-xs text-[#5C6B7C]">
                    No collections yet. Tap <strong>Daily Collection</strong> to begin.
                  </p>
                ) : (
                  <div className="divide-y divide-[#F0E9DA]">
                    {metrics.transactions.slice(0, 4).map((t) => (
                      <div
                        key={t.id}
                        className="px-4 py-3 flex items-center justify-between gap-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#112C48] truncate">{t.memberName}</p>
                          <p className="text-[11px] text-[#5C6B7C] font-mono truncate">
                            {t.type} · {t.accountNumber}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p
                            className={`font-mono font-bold tabular-nums ${
                              t.direction === 'credit' ? 'text-[#166534]' : 'text-[#991B1B]'
                            }`}
                          >
                            {t.direction === 'credit' ? '+' : '−'}
                            {formatINR(t.amount)}
                          </p>
                          {(t.commissionEarned ?? 0) > 0 && (
                            <p className="text-[10px] font-mono text-[#9C7A32]">
                              +{formatINR(t.commissionEarned ?? 0)} comm
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* COLLECT TAB (Mobile-First Daily Collection) */}
          {tab === 'collect' && (
            <div className="px-4 pt-3 pb-4 space-y-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (activeMember) setSelectedMemberId('');
                    else setTab('home');
                  }}
                  aria-label="Back"
                  className="w-9 h-9 flex items-center justify-center rounded-xl text-[#112C48] hover:bg-[#F2EAD8]"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <div>
                  <h1 className="font-serif-heading text-[19px] font-bold text-[#112C48] leading-tight">
                    {activeMember ? activeMember.fullName : 'Daily Collection'}
                  </h1>
                  <p className="text-[11px] text-[#5C6B7C]">
                    {activeMember
                      ? `${activeMember.id} · ${activeMember.mobile}`
                      : 'Choose any customer to collect Savings, MD, or RD'}
                  </p>
                </div>
              </div>

              {!activeMember ? (
                <>
                  <div className="relative">
                    <Search className="w-4 h-4 text-[#9C7A32] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={customerSearch}
                      onChange={(e) => setCustomerSearch(e.target.value)}
                      placeholder="Search name, ID, mobile, or email…"
                      className="w-full pl-10 pr-4 py-3 text-[13px] bg-white border border-[#DED6C3] rounded-2xl text-[#112C48] focus:outline-none focus:border-[#C49A45]"
                    />
                  </div>

                  {filteredMembers.length === 0 ? (
                    <div className="bg-white border border-[#EAE2D0] rounded-2xl p-8 text-center text-xs text-[#5C6B7C]">
                      No customers found.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {filteredMembers.map((m) => {
                        const sbCount = db.savingsAccounts.filter((a) => a.memberId === m.id).length;
                        const mdCount = db.mdAccounts.filter((a) => a.memberId === m.id).length;
                        const rdCount = db.rdAccounts.filter((a) => a.memberId === m.id).length;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setSelectedMemberId(m.id)}
                            className="w-full bg-white border border-[#EAE2D0] hover:border-[#C49A45] rounded-2xl p-3.5 flex items-center gap-3 text-left shadow-[0_2px_8px_rgba(17,44,72,0.03)] transition-colors"
                          >
                            <MemberAvatar name={m.fullName} color={m.avatarColor} size="md" />
                            <div className="min-w-0 flex-1">
                              <p className="text-[13.5px] font-semibold text-[#112C48] truncate">
                                {m.fullName}
                              </p>
                              <p className="font-mono text-[11px] text-[#5C6B7C]">
                                {m.id} · {m.mobile}
                              </p>
                              <p className="text-[10.5px] text-[#9C7A32] mt-0.5">
                                SB {sbCount} · MD {mdCount} · RD {rdCount}
                              </p>
                            </div>
                            <ChevronRight className="w-4 h-4 text-[#A88235] shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </>
              ) : (
                activeMemberAccounts && (
                  <div className="space-y-3.5">
                    {/* Customer Header Card */}
                    <div className="bg-gradient-to-br from-[#204569] to-[#0D233A] text-white rounded-2xl p-4 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <MemberAvatar
                          name={activeMember.fullName}
                          color="#B99A55"
                          size="md"
                        />
                        <div className="min-w-0">
                          <p className="font-semibold text-sm truncate">{activeMember.fullName}</p>
                          <p className="font-mono text-[11px] text-[#D3DCE6]">
                            {activeMember.id} · {activeMember.mobile}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => openAccountModalFor(activeMember, 'SB')}
                        className="px-3 py-1.5 text-[11px] font-semibold bg-[#C49A45] text-white rounded-xl shrink-0"
                      >
                        + Account
                      </button>
                    </div>

                    {/* Savings */}
                    <div className="bg-white border border-[#EAE2D0] rounded-2xl overflow-hidden">
                      <div className="px-4 py-2.5 bg-[#F4EBD7]/70 flex items-center gap-2 text-xs font-bold text-[#112C48]">
                        <Wallet className="w-4 h-4 text-[#B58E3C]" />
                        Savings Accounts ({activeMemberAccounts.sb.length})
                      </div>
                      <div className="p-3 space-y-2">
                        {activeMemberAccounts.sb.length === 0 ? (
                          <p className="text-xs text-[#5C6B7C] py-2 text-center">
                            No savings account opened yet.
                          </p>
                        ) : (
                          activeMemberAccounts.sb.map((sb) => (
                            <div
                              key={sb.id}
                              className="p-3 bg-[#FBF8F1] border border-[#EAE2D0] rounded-xl flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="font-mono font-semibold text-[#112C48]">
                                  {sb.accountNumber}
                                </p>
                                <p className="text-[#5C6B7C] tabular-nums">
                                  Bal: <strong className="text-[#112C48]">{formatINR(sb.balance)}</strong>
                                </p>
                              </div>
                              {sb.status === AccountStatus.Active && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openCollectModal({
                                      kind: 'SB',
                                      accountId: sb.id,
                                      accountNumber: sb.accountNumber,
                                      memberName: activeMember.fullName,
                                      memberId: activeMember.id,
                                      defaultAmount: '500',
                                    })
                                  }
                                  className="px-3.5 py-2 bg-[#112C48] text-white font-semibold rounded-xl shrink-0"
                                >
                                  + Deposit
                                </button>
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    {/* MD */}
                    <div className="bg-white border border-[#EAE2D0] rounded-2xl overflow-hidden">
                      <div className="px-4 py-2.5 bg-[#F4EBD7]/70 flex items-center gap-2 text-xs font-bold text-[#112C48]">
                        <Coins className="w-4 h-4 text-[#B58E3C]" />
                        Mini Deposits / MD ({activeMemberAccounts.md.length})
                      </div>
                      <div className="p-3 space-y-2">
                        {activeMemberAccounts.md.length === 0 ? (
                          <p className="text-xs text-[#5C6B7C] py-2 text-center">
                            No MD plan yet.
                          </p>
                        ) : (
                          activeMemberAccounts.md.map((md) => (
                            <div
                              key={md.id}
                              className="p-3 bg-[#FBF8F1] border border-[#EAE2D0] rounded-xl flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="font-mono font-semibold text-[#112C48]">
                                  {md.accountNumber} · {md.frequency}
                                </p>
                                <p className="text-[#5C6B7C] tabular-nums">
                                  {formatINR(md.depositAmount)} · Total{' '}
                                  <strong className="text-[#112C48]">
                                    {formatINR(md.totalCollected)}
                                  </strong>
                                </p>
                              </div>
                              {md.status === AccountStatus.Active && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openCollectModal({
                                      kind: 'MD',
                                      accountId: md.id,
                                      accountNumber: md.accountNumber,
                                      memberName: activeMember.fullName,
                                      memberId: activeMember.id,
                                      defaultAmount: String(md.depositAmount),
                                    })
                                  }
                                  className="px-3.5 py-2 bg-[#112C48] text-white font-semibold rounded-xl shrink-0"
                                >
                                  + Collect
                                </button>
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    {/* RD */}
                    <div className="bg-white border border-[#EAE2D0] rounded-2xl overflow-hidden">
                      <div className="px-4 py-2.5 bg-[#F4EBD7]/70 flex items-center gap-2 text-xs font-bold text-[#112C48]">
                        <CalendarClock className="w-4 h-4 text-[#B58E3C]" />
                        Recurring Deposits ({activeMemberAccounts.rd.length})
                      </div>
                      <div className="p-3 space-y-2">
                        {activeMemberAccounts.rd.length === 0 ? (
                          <p className="text-xs text-[#5C6B7C] py-2 text-center">
                            No RD plan yet.
                          </p>
                        ) : (
                          activeMemberAccounts.rd.map((rd) => {
                            const nextDue =
                              rd.installments.find((i) => i.status === 'Missed') ??
                              rd.installments.find((i) => i.status === 'Pending');
                            return (
                              <div
                                key={rd.id}
                                className="p-3 bg-[#FBF8F1] border border-[#EAE2D0] rounded-xl flex items-center justify-between gap-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <p className="font-mono font-semibold text-[#112C48]">
                                    {rd.accountNumber}
                                  </p>
                                  <p className="text-[#5C6B7C] tabular-nums">
                                    {formatINR(rd.monthlyAmount)}/mo ·{' '}
                                    {nextDue ? `Due #${nextDue.number}` : 'All paid'}
                                  </p>
                                </div>
                                {rd.status === AccountStatus.Active && nextDue && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openCollectModal({
                                        kind: 'RD',
                                        accountId: rd.id,
                                        accountNumber: rd.accountNumber,
                                        memberName: activeMember.fullName,
                                        memberId: activeMember.id,
                                        defaultAmount: String(nextDue.amount),
                                        rdInstallmentNumber: nextDue.number,
                                        rdPenalty:
                                          nextDue.status === 'Missed'
                                            ? nextDue.penalty ||
                                              db.settings.rdPenaltyPerMissedMonth
                                            : 0,
                                      })
                                    }
                                    className="px-3.5 py-2 bg-[#112C48] text-white font-semibold rounded-xl shrink-0"
                                  >
                                    + #{nextDue.number}
                                  </button>
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </div>
                )
              )}
            </div>
          )}

          {/* CUSTOMERS & OPEN ACCOUNT TAB */}
          {tab === 'customers' && (
            <div className="px-4 pt-3 pb-4 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTab('home')}
                    aria-label="Back"
                    className="w-9 h-9 flex items-center justify-center rounded-xl text-[#112C48] hover:bg-[#F2EAD8]"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <div>
                    <h1 className="font-serif-heading text-[19px] font-bold text-[#112C48] leading-tight">
                      All Customers
                    </h1>
                    <p className="text-[11px] text-[#5C6B7C]">
                      {db.members.length} registered · Open SB, MD, RD, FD
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAddCustOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#112C48] rounded-xl shrink-0"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  New
                </button>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-[#9C7A32] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder="Search name, ID, mobile, email…"
                  className="w-full pl-10 pr-4 py-3 text-[13px] bg-white border border-[#DED6C3] rounded-2xl text-[#112C48] focus:outline-none focus:border-[#C49A45]"
                />
              </div>

              {filteredMembers.length === 0 ? (
                <div className="bg-white border border-[#EAE2D0] rounded-2xl p-8 text-center text-xs text-[#5C6B7C]">
                  No customers found. Tap <strong>New</strong> to register a customer.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredMembers.map((m) => {
                    const sbCount = db.savingsAccounts.filter((a) => a.memberId === m.id).length;
                    const mdCount = db.mdAccounts.filter((a) => a.memberId === m.id).length;
                    const rdCount = db.rdAccounts.filter((a) => a.memberId === m.id).length;
                    const fdCount = db.fdAccounts.filter((a) => a.memberId === m.id).length;
                    return (
                      <div
                        key={m.id}
                        className="bg-white border border-[#EAE2D0] rounded-2xl p-4 space-y-3 shadow-[0_2px_8px_rgba(17,44,72,0.03)]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <MemberAvatar name={m.fullName} color={m.avatarColor} size="md" />
                            <div className="min-w-0">
                              <p className="text-[13.5px] font-semibold text-[#112C48] truncate">
                                {m.fullName}
                              </p>
                              <p className="font-mono text-[11px] text-[#5C6B7C]">
                                {m.id} · {m.mobile}
                              </p>
                              <p className="text-[11px] text-[#5C6B7C] truncate">{m.email}</p>
                            </div>
                          </div>
                          <StatusText status={m.status} />
                        </div>

                        <div className="flex items-center justify-between text-[11px] text-[#5C6B7C] bg-[#FBF8F1] px-3 py-2 rounded-xl border border-[#EFE9DB]">
                          <span>
                            SB <strong>{sbCount}</strong> · MD <strong>{mdCount}</strong> · RD{' '}
                            <strong>{rdCount}</strong> · FD <strong>{fdCount}</strong>
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedMemberId(m.id);
                              setTab('collect');
                            }}
                            className="font-semibold text-[#112C48]"
                          >
                            Collect →
                          </button>
                        </div>

                        <div className="grid grid-cols-4 gap-1.5">
                          {(['SB', 'MD', 'RD', 'FD'] as OpenAccountKind[]).map((kind) => (
                            <button
                              key={kind}
                              type="button"
                              onClick={() => openAccountModalFor(m, kind)}
                              className="py-2 text-[11px] font-semibold text-[#112C48] bg-[#F4EBD7]/60 hover:bg-[#F4EBD7] border border-[#E4D5B3] rounded-xl transition-colors"
                            >
                              +{kind}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* LEDGER / TRANSACTIONS TAB */}
          {tab === 'ledger' && (
            <div className="px-4 pt-3 pb-4 space-y-3.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTab('home')}
                  aria-label="Back"
                  className="w-9 h-9 flex items-center justify-center rounded-xl text-[#112C48] hover:bg-[#F2EAD8]"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <div>
                  <h1 className="font-serif-heading text-[19px] font-bold text-[#112C48] leading-tight">
                    Transactions Ledger
                  </h1>
                  <p className="text-[11px] text-[#5C6B7C]">
                    Collected: {formatINR(metrics.totalCollected)} · Comm:{' '}
                    {formatINR(metrics.totalCommission)}
                  </p>
                </div>
              </div>

              {/* Scope toggle */}
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#EFE7D3]/70 border border-[#E2D8C2] rounded-2xl text-xs">
                <button
                  type="button"
                  onClick={() => setTxnScope('mine')}
                  className={`py-2 rounded-xl font-semibold transition-all ${
                    txnScope === 'mine'
                      ? 'bg-[#112C48] text-white shadow-sm'
                      : 'text-[#5C6B7C]'
                  }`}
                >
                  My Collections ({metrics.transactions.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTxnScope('all')}
                  className={`py-2 rounded-xl font-semibold transition-all ${
                    txnScope === 'all'
                      ? 'bg-[#112C48] text-white shadow-sm'
                      : 'text-[#5C6B7C]'
                  }`}
                >
                  All Society ({db.transactions.length})
                </button>
              </div>

              {/* Search */}
              <div className="relative">
                <Search className="w-4 h-4 text-[#9C7A32] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={txnSearch}
                  onChange={(e) => setTxnSearch(e.target.value)}
                  placeholder="Search ref, customer, account…"
                  className="w-full pl-10 pr-4 py-2.5 text-[13px] bg-white border border-[#DED6C3] rounded-2xl text-[#112C48]"
                />
              </div>

              {/* Service filter chips */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {(['ALL', 'SB', 'MD', 'RD', 'FD'] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setTxnTypeFilter(type)}
                    className={`px-3.5 py-1.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${
                      txnTypeFilter === type
                        ? 'bg-[#C49A45] text-white border-[#C49A45]'
                        : 'bg-white text-[#112C48] border-[#E2D8C2]'
                    }`}
                  >
                    {type === 'ALL' ? 'All' : type}
                  </button>
                ))}
              </div>

              {/* Mobile transaction cards */}
              {visibleTxns.length === 0 ? (
                <div className="bg-white border border-[#EAE2D0] rounded-2xl p-8 text-center text-xs text-[#5C6B7C]">
                  No matching transactions recorded yet.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {visibleTxns.map((t) => (
                    <div
                      key={t.id}
                      className="bg-white border border-[#EAE2D0] rounded-2xl p-3.5 space-y-2 shadow-[0_2px_8px_rgba(17,44,72,0.03)]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <div
                            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                              t.direction === 'credit'
                                ? 'bg-[#ECFDF5] text-[#166534]'
                                : 'bg-[#FEF2F2] text-[#991B1B]'
                            }`}
                          >
                            {t.direction === 'credit' ? (
                              <ArrowDownLeft className="w-4 h-4" />
                            ) : (
                              <ArrowUpRight className="w-4 h-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-[13px] font-semibold text-[#112C48] truncate">
                              {t.memberName}
                            </p>
                            <p className="text-[11px] text-[#5C6B7C] truncate">
                              {t.type} · <span className="font-mono">{t.accountNumber}</span>
                            </p>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p
                            className={`font-mono text-[13.5px] font-bold tabular-nums ${
                              t.direction === 'credit' ? 'text-[#166534]' : 'text-[#991B1B]'
                            }`}
                          >
                            {t.direction === 'credit' ? '+' : '−'}
                            {formatINR(t.amount)}
                          </p>
                          {(t.commissionEarned ?? 0) > 0 && (
                            <p className="text-[10.5px] font-mono text-[#9C7A32]">
                              +{formatINR(t.commissionEarned ?? 0)} comm
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-[#F0E9DA] text-[10.5px] text-[#5C6B7C]">
                        <span className="font-mono truncate">
                          {t.referenceNo} · {formatDateTime(t.dateTime)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setPrintDoc({
                              title: 'Transaction Receipt',
                              referenceNo: t.referenceNo,
                              issuedAt: t.dateTime,
                              amountHighlight: {
                                label: t.type,
                                value: formatINR(t.amount),
                              },
                              rows: [
                                { label: 'Reference No', value: t.referenceNo, mono: true },
                                { label: 'Customer', value: `${t.memberName} (${t.memberId})` },
                                { label: 'Account', value: t.accountNumber, mono: true },
                                { label: 'Processed By', value: t.processedBy },
                                { label: 'Remarks', value: t.remarks ?? '—' },
                              ],
                            })
                          }
                          className="inline-flex items-center gap-1 font-semibold text-[#9C7A32] shrink-0"
                        >
                          <Printer className="w-3 h-3" />
                          Receipt
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Fixed Pill-Shaped Bottom Navigation Bar (exact match to MobileBankingApp) */}
        <nav
          aria-label="Staff navigation"
          className="fixed md:absolute bottom-4 left-1/2 -translate-x-1/2 w-[calc(100%-24px)] max-w-[400px] z-30 bg-[#FFFFFF]/95 backdrop-blur-md border border-[#E5DCC7] rounded-full px-2 py-1.5 shadow-[0_10px_28px_rgba(17,44,72,0.14)] no-print"
        >
          <div className="grid grid-cols-4 gap-1 items-center">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-full transition-all ${
                    isActive
                      ? 'bg-[#C49A45] text-white shadow-[0_4px_12px_rgba(196,154,69,0.4)]'
                      : 'text-[#3A4A5C] hover:bg-[#FAF6ED]'
                  }`}
                >
                  <Icon
                    className={`w-[19px] h-[19px] ${isActive ? 'text-white' : 'text-[#112C48]'}`}
                    strokeWidth={isActive ? 2.1 : 1.7}
                  />
                  <span
                    className={`text-[10.5px] leading-tight ${
                      isActive ? 'font-semibold text-white' : 'font-medium text-[#112C48]'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Hamburger Menu Slide-Over Drawer (exact match to MobileBankingApp) */}
        {menuOpen && (
          <div className="absolute inset-0 z-40 flex no-print">
            <div
              className="absolute inset-0 bg-[#102236]/45"
              onClick={() => setMenuOpen(false)}
            />
            <div className="relative w-72 max-w-[82%] h-full bg-[#FBF8F1] border-r border-[#E2D8C2] shadow-2xl flex flex-col z-10 animate-fade-in">
              <div className="p-5 bg-[#112C48] text-white flex items-start justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <BrandLogo size="sm" />
                  <div className="min-w-0">
                    <p className="font-serif-heading text-sm font-semibold truncate">
                      {staff.fullName}
                    </p>
                    <p className="font-mono text-[11px] text-[#E0C178]">{staff.id}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMenuOpen(false)}
                  className="p-1 text-white/80 hover:text-white"
                  aria-label="Close menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-3 space-y-1 text-sm">
                {[
                  { label: 'Home & Performance', action: () => setTab('home'), icon: Home },
                  { label: 'Daily Collection', action: () => setTab('collect'), icon: IndianRupee },
                  { label: 'All Customers', action: () => setTab('customers'), icon: Users },
                  { label: 'Transactions Ledger', action: () => setTab('ledger'), icon: FileText },
                  {
                    label: `Accounts Opened (${metrics.totalAccountsOpened})`,
                    action: () => setAccountsModalOpen(true),
                    icon: Wallet,
                  },
                  {
                    label: 'Register Customer',
                    action: () => setAddCustOpen(true),
                    icon: UserPlus,
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => {
                        item.action();
                        setMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left text-[#3A4A5C] hover:bg-white transition-colors"
                    >
                      <Icon className="w-4 h-4 text-[#B99A55]" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
              <div className="p-3 border-t border-[#E5DCC7] space-y-2">
                <PWAInstallButton variant="full" />
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center justify-center gap-2 py-2.5 text-sm font-semibold text-[#991B1B] bg-white border border-[#E5DCC7] rounded-xl hover:bg-[#FEF2F2]"
                >
                  <LogOut className="w-4 h-4" />
                  Logout
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Accounts Opened Modal */}
      <Modal
        open={accountsModalOpen}
        onClose={() => setAccountsModalOpen(false)}
        title={`Accounts Opened (${metrics.totalAccountsOpened})`}
        subtitle={`${staff.fullName} · Bonus ${formatINR(metrics.openingBonusEarned)}`}
        size="sm"
      >
        {metrics.openedAccounts.length === 0 ? (
          <p className="text-xs text-[#5C6B7C] text-center py-6">
            You haven't opened any customer accounts yet.
          </p>
        ) : (
          <div className="divide-y divide-[#EFECE4] max-h-96 overflow-y-auto text-xs">
            {metrics.openedAccounts.map((a) => (
              <div key={`${a.kind}-${a.accountNumber}`} className="py-2.5 flex justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-[#112C48] truncate">{a.memberName}</p>
                  <p className="font-mono text-[11px] text-[#5C6B7C]">
                    {a.kind} · {a.accountNumber}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-mono font-bold text-[#112C48]">{formatINR(a.amount)}</p>
                  <p className="text-[10.5px] text-[#5C6B7C]">{formatDate(a.openingDate)}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* Notifications Modal */}
      <Modal
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        title="Recent Activity"
        size="sm"
      >
        {notifications.length === 0 ? (
          <p className="text-xs text-[#5C6B7C] text-center py-6">No recent activity yet.</p>
        ) : (
          <div className="divide-y divide-[#EFECE4]">
            {notifications.map((n, i) => (
              <div key={i} className="py-3 first:pt-0 last:pb-0">
                <p className="text-sm font-medium text-[#112C48]">{n.title}</p>
                <p className="text-xs text-[#5C6B7C] mt-0.5">{n.sub}</p>
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* Collect Money Modal */}
      <Modal
        open={!!collectTarget}
        onClose={() => setCollectTarget(null)}
        title={
          collectTarget
            ? `Collect ${collectTarget.kind} · ${collectTarget.accountNumber}`
            : 'Collect Money'
        }
        subtitle={
          collectTarget ? `${collectTarget.memberName} (${collectTarget.memberId})` : ''
        }
        size="sm"
      >
        {collectTarget && (
          <form onSubmit={handleCollectSubmit} className="space-y-4 text-xs">
            {collectTarget.kind === 'RD' ? (
              <div className="space-y-2">
                <p className="text-[#112C48]">
                  Collecting Instalment <strong>#{collectTarget.rdInstallmentNumber}</strong> for{' '}
                  <strong className="font-mono">
                    {formatINR(Number(collectTarget.defaultAmount))}
                  </strong>
                  .
                </p>
                {(collectTarget.rdPenalty ?? 0) > 0 && (
                  <label className="flex items-center gap-2 text-[#92400E]">
                    <input
                      type="checkbox"
                      checked={applyPenalty}
                      onChange={(e) => setApplyPenalty(e.target.checked)}
                    />
                    Include late penalty ({formatINR(collectTarget.rdPenalty ?? 0)})
                  </label>
                )}
              </div>
            ) : (
              <div>
                <label className="block font-medium text-[#112C48] mb-1">Amount (INR) *</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={collectAmount}
                  onChange={(e) => setCollectAmount(e.target.value)}
                  className="w-full px-3 py-2.5 border border-[#DED6C3] rounded-xl text-[#112C48] font-mono text-sm"
                />
              </div>
            )}

            <div>
              <label className="block font-medium text-[#112C48] mb-1">Remarks</label>
              <input
                type="text"
                value={collectRemarks}
                onChange={(e) => setCollectRemarks(e.target.value)}
                placeholder="Cash collected in field"
                className="w-full px-3 py-2.5 border border-[#DED6C3] rounded-xl text-[#112C48]"
              />
            </div>

            {staff.commissionRate > 0 && (
              <div className="p-2.5 bg-[#F4EBD7]/70 border border-[#C49A45]/40 rounded-xl text-[11px] text-[#112C48]">
                Estimated commission ({staff.commissionRate}%):{' '}
                <strong className="font-mono text-[#9C7A32]">
                  {formatINR(previewCommission)}
                </strong>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCollectTarget(null)}
                className="px-4 py-2 border border-[#DED6C3] rounded-xl text-[#112C48]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-[#112C48] text-white font-semibold rounded-xl"
              >
                Confirm
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Open Account Modal */}
      <Modal
        open={!!openAccMember}
        onClose={() => setOpenAccMember(null)}
        title={`Open Account · ${openAccMember?.fullName ?? ''}`}
        subtitle={`Opening bonus: ${formatINR(staff.accountOpeningBonus)}`}
        size="sm"
      >
        <form onSubmit={handleOpenAccountSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-4 gap-1.5">
            {(['SB', 'MD', 'RD', 'FD'] as OpenAccountKind[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setOpenAccKind(k);
                  setAccForm((p) => ({
                    ...p,
                    amount: k === 'SB' ? '500' : k === 'MD' ? '100' : k === 'RD' ? '1000' : '10000',
                  }));
                }}
                className={`py-2 rounded-xl font-semibold border ${
                  openAccKind === k
                    ? 'bg-[#112C48] text-white border-[#112C48]'
                    : 'bg-white text-[#5C6B7C] border-[#DED6C3]'
                }`}
              >
                {k}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            <div>
              <label className="block font-medium text-[#112C48] mb-1">Opening Date</label>
              <input
                type="date"
                value={accForm.openingDate}
                onChange={(e) => setAccForm((p) => ({ ...p, openingDate: e.target.value }))}
                className="w-full px-3 py-2.5 border border-[#DED6C3] rounded-xl text-[#112C48]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#112C48] mb-1">
                {openAccKind === 'SB'
                  ? 'Initial Deposit (₹)'
                  : openAccKind === 'MD'
                  ? 'Deposit Amount (₹)'
                  : openAccKind === 'RD'
                  ? 'Monthly Instalment (₹)'
                  : 'Principal Amount (₹)'}
              </label>
              <input
                type="number"
                min={openAccKind === 'SB' ? 0 : 1}
                required
                value={accForm.amount}
                onChange={(e) => setAccForm((p) => ({ ...p, amount: e.target.value }))}
                className="w-full px-3 py-2.5 border border-[#DED6C3] rounded-xl text-[#112C48] font-mono"
              />
            </div>

            {openAccKind === 'MD' && (
              <div>
                <label className="block font-medium text-[#112C48] mb-1">Frequency</label>
                <select
                  value={accForm.frequency}
                  onChange={(e) =>
                    setAccForm((p) => ({ ...p, frequency: e.target.value as DepositFrequency }))
                  }
                  className="w-full px-3 py-2.5 border border-[#DED6C3] rounded-xl bg-white text-[#112C48]"
                >
                  <option value={DepositFrequency.Daily}>Daily</option>
                  <option value={DepositFrequency.Weekly}>Weekly</option>
                  <option value={DepositFrequency.Monthly}>Monthly</option>
                </select>
              </div>
            )}

            {(openAccKind === 'MD' || openAccKind === 'RD') && (
              <div>
                <label className="block font-medium text-[#112C48] mb-1">Tenure (Months)</label>
                <input
                  type="number"
                  min={1}
                  value={accForm.tenureMonths}
                  onChange={(e) => setAccForm((p) => ({ ...p, tenureMonths: e.target.value }))}
                  className="w-full px-3 py-2.5 border border-[#DED6C3] rounded-xl text-[#112C48] font-mono"
                />
              </div>
            )}

            {openAccKind === 'FD' && (
              <>
                <div>
                  <label className="block font-medium text-[#112C48] mb-1">FD Scheme</label>
                  <select
                    value={accForm.fdSchemeId}
                    onChange={(e) => setAccForm((p) => ({ ...p, fdSchemeId: e.target.value }))}
                    className="w-full px-3 py-2.5 border border-[#DED6C3] rounded-xl bg-white text-[#112C48]"
                  >
                    {db.settings.fdSchemes.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.rate}%)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-[#112C48] mb-1">Payout Type</label>
                  <select
                    value={accForm.payoutType}
                    onChange={(e) =>
                      setAccForm((p) => ({
                        ...p,
                        payoutType: e.target.value as InterestPayoutType,
                      }))
                    }
                    className="w-full px-3 py-2.5 border border-[#DED6C3] rounded-xl bg-white text-[#112C48]"
                  >
                    <option value={InterestPayoutType.Cumulative}>Cumulative</option>
                    <option value={InterestPayoutType.Quarterly}>Quarterly</option>
                    <option value={InterestPayoutType.Monthly}>Monthly</option>
                  </select>
                </div>
              </>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setOpenAccMember(null)}
              className="px-4 py-2 border border-[#DED6C3] rounded-xl text-[#112C48]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-[#112C48] text-white font-semibold rounded-xl"
            >
              Open {openAccKind}
            </button>
          </div>
        </form>
      </Modal>

      {/* Register Customer Modal */}
      <Modal
        open={addCustOpen}
        onClose={() => setAddCustOpen(false)}
        title="Register New Customer"
        subtitle="Creates login in Firebase Auth & profile in Realtime DB"
        size="sm"
      >
        <form onSubmit={handleAddCustomer} className="space-y-3 text-xs max-h-[68vh] overflow-y-auto pr-1">
          <div>
            <label className="block font-medium text-[#112C48] mb-1">Full Name *</label>
            <input
              type="text"
              required
              value={custForm.fullName}
              onChange={(e) => setCustForm((p) => ({ ...p, fullName: e.target.value }))}
              className="w-full px-3 py-2 border border-[#DED6C3] rounded-xl"
            />
          </div>
          <div>
            <label className="block font-medium text-[#112C48] mb-1">Father / Spouse *</label>
            <input
              type="text"
              required
              value={custForm.fatherOrSpouseName}
              onChange={(e) => setCustForm((p) => ({ ...p, fatherOrSpouseName: e.target.value }))}
              className="w-full px-3 py-2 border border-[#DED6C3] rounded-xl"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block font-medium text-[#112C48] mb-1">Mobile *</label>
              <input
                type="tel"
                maxLength={10}
                required
                value={custForm.mobile}
                onChange={(e) => setCustForm((p) => ({ ...p, mobile: e.target.value }))}
                className="w-full px-3 py-2 border border-[#DED6C3] rounded-xl font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-[#112C48] mb-1">PIN Code *</label>
              <input
                type="text"
                maxLength={6}
                required
                value={custForm.pinCode}
                onChange={(e) => setCustForm((p) => ({ ...p, pinCode: e.target.value }))}
                className="w-full px-3 py-2 border border-[#DED6C3] rounded-xl font-mono"
              />
            </div>
          </div>
          <div>
            <label className="block font-medium text-[#112C48] mb-1">Login Email *</label>
            <input
              type="email"
              required
              value={custForm.email}
              onChange={(e) => setCustForm((p) => ({ ...p, email: e.target.value }))}
              className="w-full px-3 py-2 border border-[#DED6C3] rounded-xl"
            />
          </div>
          <div>
            <label className="block font-medium text-[#112C48] mb-1">Login Password *</label>
            <input
              type="password"
              required
              value={custForm.password}
              onChange={(e) => setCustForm((p) => ({ ...p, password: e.target.value }))}
              placeholder="Min 6 characters"
              className="w-full px-3 py-2 border border-[#DED6C3] rounded-xl"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block font-medium text-[#112C48] mb-1">Address / House *</label>
              <input
                type="text"
                required
                value={custForm.houseNo}
                onChange={(e) => setCustForm((p) => ({ ...p, houseNo: e.target.value }))}
                className="w-full px-3 py-2 border border-[#DED6C3] rounded-xl"
              />
            </div>
            <div>
              <label className="block font-medium text-[#112C48] mb-1">City *</label>
              <input
                type="text"
                required
                value={custForm.city}
                onChange={(e) => setCustForm((p) => ({ ...p, city: e.target.value }))}
                className="w-full px-3 py-2 border border-[#DED6C3] rounded-xl"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block font-medium text-[#112C48] mb-1">Aadhaar *</label>
              <input
                type="text"
                maxLength={12}
                required
                value={custForm.aadhaarNumber}
                onChange={(e) => setCustForm((p) => ({ ...p, aadhaarNumber: e.target.value }))}
                className="w-full px-3 py-2 border border-[#DED6C3] rounded-xl font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-[#112C48] mb-1">PAN *</label>
              <input
                type="text"
                maxLength={10}
                required
                value={custForm.panNumber}
                onChange={(e) =>
                  setCustForm((p) => ({ ...p, panNumber: e.target.value.toUpperCase() }))
                }
                placeholder="ABCDE1234F"
                className="w-full px-3 py-2 border border-[#DED6C3] rounded-xl font-mono uppercase"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block font-medium text-[#112C48] mb-1">Nominee Name *</label>
              <input
                type="text"
                required
                value={custForm.nomineeName}
                onChange={(e) => setCustForm((p) => ({ ...p, nomineeName: e.target.value }))}
                className="w-full px-3 py-2 border border-[#DED6C3] rounded-xl"
              />
            </div>
            <div>
              <label className="block font-medium text-[#112C48] mb-1">Nominee Mobile *</label>
              <input
                type="tel"
                maxLength={10}
                required
                value={custForm.nomineeMobile}
                onChange={(e) => setCustForm((p) => ({ ...p, nomineeMobile: e.target.value }))}
                className="w-full px-3 py-2 border border-[#DED6C3] rounded-xl font-mono"
              />
            </div>
          </div>

          {custError && (
            <div className="p-2.5 bg-[#FEF2F2] border border-[#DC2626]/30 rounded-xl text-xs text-[#991B1B]">
              {custError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddCustOpen(false)}
              disabled={addingCust}
              className="px-4 py-2 border border-[#DED6C3] rounded-xl text-[#112C48]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={addingCust}
              className="px-4 py-2 bg-[#112C48] text-white font-semibold rounded-xl disabled:opacity-60"
            >
              {addingCust ? 'Saving…' : 'Register'}
            </button>
          </div>
        </form>
      </Modal>

      <PrintModal doc={printDoc} onClose={() => setPrintDoc(null)} />
    </div>
  );
};
