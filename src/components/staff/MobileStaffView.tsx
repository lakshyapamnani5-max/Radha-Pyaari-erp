import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users,
  IndianRupee,
  FileText,
  UserPlus,
  LogOut,
  Search,
  ChevronRight,
  ChevronLeft,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeft,
  Calendar,
  User,
  QrCode,
  Clock,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useScopedDb } from '../../hooks/useScopedDb';
import { AccountStatus, Member, PaymentMode, TransactionStatus, TransactionType } from '../../types';
import { formatDate, formatINR, todayISO } from '../../services/format';
import { canStaffCollect, computeStaffMetrics, formatStaffRoles } from '../../services/staffStats';
import { MemberAvatar, StatusText } from '../common/StatusText';
import { ConfirmDialog, Modal } from '../common/Modal';
import { PaymentModeSelector } from '../common/PaymentModeSelector';
import { PrintModal, PrintPayload } from '../common/PrintModal';
import { AddMemberPage } from '../admin/AddMemberPage';
import { SelfViewTab, StaffAttendanceSelfView } from './StaffAttendanceSelfView';

type MobileStaffTab = 'customers' | 'collect' | 'collection' | 'add' | 'ledger' | 'profile';

export const MobileStaffView: React.FC = () => {
  const {
    db: fullDb,
    session,
    logout,
    returnToAdmin,
    notify,
    savingsDeposit,
    recordMDCollection,
    collectRDInstallment,
    collectLoanEMI,
  } = useApp();
  const db = useScopedDb();
  const navigate = useNavigate();

  const staffRecord = useMemo(
    () => (fullDb.staff ?? []).find((s) => s.id === session?.userId),
    [fullDb.staff, session?.userId]
  );

  const staffMetrics = useMemo(
    () => (staffRecord ? computeStaffMetrics(fullDb, staffRecord) : null),
    [fullDb, staffRecord]
  );

  const hasCollectionAccess = canStaffCollect(staffRecord);
  const [tab, setTab] = useState<MobileStaffTab>('customers');
  const [selfTab, setSelfTab] = useState<SelfViewTab>('attendance');
  const [homeFilter, setHomeFilter] = useState<'all' | 'unpaid' | 'ledger'>('all');
  const [collectionDate, setCollectionDate] = useState(todayISO());
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [todayModalOpen, setTodayModalOpen] = useState(false);
  const [printDoc, setPrintDoc] = useState<PrintPayload | null>(null);

  const [collectTarget, setCollectTarget] = useState<{
    kind: 'SB' | 'MD' | 'RD' | 'LN';
    id: string;
    accountNumber: string;
    memberName: string;
    defaultAmount: string;
    rdInstallmentNumber?: number;
    rdPenalty?: number;
  } | null>(null);
  const [amount, setAmount] = useState('');
  const [collectDate, setCollectDate] = useState(todayISO());
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('Cash');
  const [remarks, setRemarks] = useState('');

  const todayStats = useMemo(() => {
    const today = todayISO();
    const todayCredits = (db.transactions ?? []).filter(
      (t) =>
        t.status === TransactionStatus.Completed &&
        t.type !== TransactionType.Reversal &&
        t.direction === 'credit' &&
        (t.dateTime ?? '').startsWith(today) &&
        (t.processedById === session?.userId || (!t.processedById && t.processedBy === session?.name))
    );
    const cash = todayCredits
      .filter((t) => t.paymentMode !== 'GPay / UPI')
      .reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const upi = todayCredits
      .filter((t) => t.paymentMode === 'GPay / UPI')
      .reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const rate = staffRecord?.commissionRate ?? 0;
    const commission = todayCredits.reduce((s, t) => {
      if (t.accountType === 'LN' || t.type === TransactionType.LoanEMICollection) {
        return s;
      }
      const c =
        t.commissionEarned !== undefined
          ? t.commissionEarned
          : Math.round(((t.amount * rate) / 100) * 100) / 100;
      return s + c;
    }, 0);
    return {
      total: cash + upi,
      cash,
      upi,
      commission: Math.round(commission * 100) / 100,
      count: todayCredits.length,
      txns: todayCredits,
    };
  }, [db.transactions, session, staffRecord]);

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const members = db.members ?? [];
    if (!q) return members;
    return members.filter(
      (m) =>
        (m.fullName ?? '').toLowerCase().includes(q) ||
        (m.id ?? '').toLowerCase().includes(q) ||
        (m.mobile ?? '').includes(q)
    );
  }, [db.members, search]);

  const paidTodayIds = useMemo(
    () => new Set(todayStats.txns.map((t) => t.memberId)),
    [todayStats.txns]
  );

  const unpaidTodayMembers = useMemo(
    () => filteredMembers.filter((m) => !paidTodayIds.has(m.id)),
    [filteredMembers, paidTodayIds]
  );

  const daywiseCollection = useMemo(() => {
    const dayCredits = (db.transactions ?? []).filter(
      (t) =>
        t.status === TransactionStatus.Completed &&
        t.type !== TransactionType.Reversal &&
        t.direction === 'credit' &&
        (t.dateTime ?? '').startsWith(collectionDate) &&
        (t.processedById === session?.userId || (!t.processedById && t.processedBy === session?.name))
    );
    const cash = dayCredits
      .filter((t) => t.paymentMode !== 'GPay / UPI')
      .reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const upi = dayCredits
      .filter((t) => t.paymentMode === 'GPay / UPI')
      .reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const rate = staffRecord?.commissionRate ?? 0;
    const commission = dayCredits.reduce((s, t) => {
      if (t.accountType === 'LN' || t.type === TransactionType.LoanEMICollection) {
        return s;
      }
      const c =
        t.commissionEarned !== undefined
          ? t.commissionEarned
          : Math.round(((t.amount * rate) / 100) * 100) / 100;
      return s + c;
    }, 0);
    return {
      total: cash + upi,
      cash,
      upi,
      commission: Math.round(commission * 100) / 100,
      txns: dayCredits,
    };
  }, [db.transactions, collectionDate, session, staffRecord]);

  const activeMember: Member | null = useMemo(
    () => (selectedMemberId ? db.members.find((m) => m.id === selectedMemberId) ?? null : null),
    [db.members, selectedMemberId]
  );

  const memberAccounts = useMemo(() => {
    if (!activeMember) return null;
    return {
      sb: db.savingsAccounts.filter((a) => a.memberId === activeMember.id),
      md: db.mdAccounts.filter((a) => a.memberId === activeMember.id),
      rd: db.rdAccounts.filter((a) => a.memberId === activeMember.id),
      loans: (db.loans ?? []).filter((l) => l.memberId === activeMember.id && l.remainingBalance > 0),
    };
  }, [db, activeMember]);

  const handleLogout = async () => {
    await logout();
    notify('Signed out.', 'info');
    navigate('/login', { replace: true });
  };

  // Attendance-only mobile view for Bank Staff without collection access
  if (staffRecord && !hasCollectionAccess) {
    return (
      <div className="min-h-screen bg-[#FAF6ED] flex flex-col">
        <header className="sticky top-0 z-20 bg-[#172E47] text-white px-4 pt-3 pb-3 flex items-center justify-between gap-2 shadow-sm">
          <div className="min-w-0">
            <h1 className="font-serif-heading text-base font-semibold leading-tight truncate">
              Radha Pyaari Staff
            </h1>
            <p className="text-[11px] text-[#E2DAC6] truncate font-mono">
              {staffRecord.fullName} ({staffRecord.id}) · {formatStaffRoles(staffRecord)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {session?.impersonatedByAdmin && (
              <button
                type="button"
                onClick={() => {
                  returnToAdmin();
                  navigate('/admin', { replace: true });
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-white bg-[#8C6D2E] rounded-lg"
              >
                <ArrowLeft className="w-3 h-3" />
                Admin
              </button>
            )}
            <button
              type="button"
              onClick={() => setLogoutConfirmOpen(true)}
              aria-label="Logout"
              className="p-2 text-[#E5B8B8] hover:text-white rounded-lg"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto px-4 pt-4 pb-24">
          <StaffAttendanceSelfView
            staff={staffRecord}
            activeTab={selfTab}
            onTabChange={setSelfTab}
            showInternalTabs={false}
            onLogout={() => setLogoutConfirmOpen(true)}
          />
        </main>

        <nav className="fixed bottom-3 left-3 right-3 z-30 bg-white/95 backdrop-blur border border-[#E2DAC6] rounded-full px-2 py-1.5 shadow-lg grid grid-cols-3 gap-1">
          {(
            [
              ['attendance', 'Attendance', Clock],
              ['qr', 'My QR', QrCode],
              ['profile', 'Profile', User],
            ] as [SelfViewTab, string, React.ComponentType<{ className?: string }>][]
          ).map(([id, label, Icon]) => {
            const active = selfTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSelfTab(id)}
                className={`py-2 rounded-full flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium transition-colors ${
                  active ? 'bg-[#C49A45] text-white' : 'text-[#172E47]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <ConfirmDialog
          open={logoutConfirmOpen}
          onClose={() => setLogoutConfirmOpen(false)}
          onConfirm={handleLogout}
          title="Confirm Logout?"
          description="Are you sure you want to sign out of the Staff Portal?"
          confirmLabel="Logout"
          destructive
        />
      </div>
    );
  }

  const openCollect = (target: NonNullable<typeof collectTarget>) => {
    setCollectTarget(target);
    setAmount(target.defaultAmount);
    setCollectDate(todayISO());
    setPaymentMode('Cash');
    setRemarks('');
  };

  const handleCollectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectTarget) return;
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      notify('Enter a valid amount greater than zero.', 'error');
      return;
    }

    if (collectTarget.kind === 'SB') {
      const txn = savingsDeposit(collectTarget.id, amt, remarks.trim(), paymentMode, collectDate);
      if (txn) {
        notify(`Collected ${formatINR(amt)} (${paymentMode}).`);
        setPrintDoc({
          title: 'Savings Collection Receipt',
          referenceNo: txn.referenceNo,
          amountHighlight: { label: 'Collected', value: formatINR(txn.amount, true) },
          rows: [
            { label: 'Member', value: `${txn.memberName} (${txn.memberId})` },
            { label: 'Account', value: txn.accountNumber, mono: true },
            { label: 'Date', value: formatDate(txn.dateTime) },
            { label: 'Payment Mode', value: paymentMode },
          ],
        });
      }
    } else if (collectTarget.kind === 'MD') {
      const txn = recordMDCollection(collectTarget.id, amt, remarks.trim(), paymentMode, collectDate);
      if (txn) {
        notify(`Collected ${formatINR(amt)} (${paymentMode}).`);
        setPrintDoc({
          title: 'MD Collection Receipt',
          referenceNo: txn.referenceNo,
          amountHighlight: { label: 'Collected', value: formatINR(txn.amount, true) },
          rows: [
            { label: 'Member', value: `${txn.memberName} (${txn.memberId})` },
            { label: 'Account', value: txn.accountNumber, mono: true },
            { label: 'Date', value: formatDate(txn.dateTime) },
            { label: 'Payment Mode', value: paymentMode },
          ],
        });
      }
    } else if (collectTarget.kind === 'RD' && collectTarget.rdInstallmentNumber) {
      const txn = collectRDInstallment(
        collectTarget.id,
        collectTarget.rdInstallmentNumber,
        (collectTarget.rdPenalty ?? 0) > 0,
        paymentMode,
        amt,
        collectDate
      );
      if (txn) {
        notify(`RD instalment #${collectTarget.rdInstallmentNumber} collected (${paymentMode}).`);
      }
    } else if (collectTarget.kind === 'LN') {
      const res = collectLoanEMI({
        loanId: collectTarget.id,
        amount: amt,
        paymentMode,
        date: collectDate,
        remarks: remarks.trim(),
      });
      if (!res.ok) {
        notify(res.error || 'Could not collect EMI.', 'error');
        return;
      }
    }

    setCollectTarget(null);
  };

  return (
    <div className="min-h-screen bg-[#FBF8F1] flex flex-col">
      {/* Mobile Header */}
      <header className="sticky top-0 z-20 bg-[#172E47] text-white px-4 py-3 flex items-center justify-between">
        <div>
          <p className="text-[10px] uppercase tracking-wider text-[#B99A55]">
            Agent Mobile Portal
          </p>
          <p className="font-serif-heading text-sm font-semibold truncate">
            {session?.name ?? 'Field Agent'} ({session?.userId ?? 'STAFF'})
          </p>
        </div>
        <div className="flex items-center gap-2">
          {session?.impersonatedByAdmin && (
            <button
              type="button"
              onClick={() => {
                returnToAdmin();
                navigate('/admin', { replace: true });
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-white bg-[#8C6D2E] rounded-lg"
            >
              <ArrowLeft className="w-3 h-3" />
              Admin
            </button>
          )}
          <button
            type="button"
            onClick={() => setLogoutConfirmOpen(true)}
            aria-label="Logout"
            className="p-2 text-[#E5B8B8] hover:text-white rounded-lg"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto px-4 pt-4 pb-24 space-y-4">
        {(tab === 'customers' || tab === 'collect') && (
          <>
            {activeMember ? (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => setSelectedMemberId('')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#172E47]"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Back to Assigned Customers
                </button>

                <div className="bg-white border border-[#E2DAC6] rounded-xl p-4 flex items-center gap-3">
                  <MemberAvatar
                    name={activeMember.fullName}
                    color={activeMember.avatarColor}
                    size="md"
                  />
                  <div className="min-w-0">
                    <p className="font-serif-heading text-base font-bold text-[#172E47] truncate">
                      {activeMember.fullName}
                    </p>
                    <p className="font-mono text-xs text-[#5C6B7C]">
                      {activeMember.id} · {activeMember.mobile || 'No phone'}
                    </p>
                  </div>
                </div>

                {memberAccounts && (
                  <div className="space-y-2.5">
                    {memberAccounts.sb
                      .filter((a) => a.status === AccountStatus.Active)
                      .map((sb) => (
                        <div
                          key={sb.id}
                          className="bg-white border border-[#E2DAC6] rounded-xl p-3.5 flex items-center justify-between gap-2"
                        >
                          <div>
                            <p className="text-xs font-semibold text-[#172E47]">
                              Savings · <span className="font-mono">{sb.accountNumber}</span>
                            </p>
                            <p className="text-[11px] font-mono text-[#5C6B7C]">
                              Bal: {formatINR(sb.balance, true)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              openCollect({
                                kind: 'SB',
                                id: sb.id,
                                accountNumber: sb.accountNumber,
                                memberName: activeMember.fullName,
                                defaultAmount: '500',
                              })
                            }
                            className="px-3 py-1.5 text-xs font-medium text-white bg-[#172E47] rounded-lg"
                          >
                            Collect
                          </button>
                        </div>
                      ))}

                    {memberAccounts.md
                      .filter((a) => a.status === AccountStatus.Active)
                      .map((md) => (
                        <div
                          key={md.id}
                          className="bg-white border border-[#E2DAC6] rounded-xl p-3.5 flex items-center justify-between gap-2"
                        >
                          <div>
                            <p className="text-xs font-semibold text-[#172E47]">
                              MD · <span className="font-mono">{md.accountNumber}</span>
                            </p>
                            <p className="text-[11px] text-[#5C6B7C]">
                              {formatINR(md.depositAmount)} / {md.frequency}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              openCollect({
                                kind: 'MD',
                                id: md.id,
                                accountNumber: md.accountNumber,
                                memberName: activeMember.fullName,
                                defaultAmount: '',
                              })
                            }
                            className="px-3 py-1.5 text-xs font-medium text-white bg-[#172E47] rounded-lg"
                          >
                            Collect
                          </button>
                        </div>
                      ))}

                    {memberAccounts.rd
                      .filter((a) => a.status === AccountStatus.Active)
                      .map((rd) => {
                        const nextInst =
                          rd.installments.find((i) => i.status === 'Missed') ??
                          rd.installments.find((i) => i.status === 'Pending');
                        return (
                          <div
                            key={rd.id}
                            className="bg-white border border-[#E2DAC6] rounded-xl p-3.5 flex items-center justify-between gap-2"
                          >
                            <div>
                              <p className="text-xs font-semibold text-[#172E47]">
                                RD · <span className="font-mono">{rd.accountNumber}</span>
                              </p>
                              <p className="text-[11px] text-[#5C6B7C]">
                                {nextInst
                                  ? `Next #${nextInst.number} (${formatDate(nextInst.dueDate)})`
                                  : 'All instalments paid'}
                              </p>
                            </div>
                            {nextInst && (
                              <button
                                type="button"
                                onClick={() =>
                                  openCollect({
                                    kind: 'RD',
                                    id: rd.id,
                                    accountNumber: rd.accountNumber,
                                    memberName: activeMember.fullName,
                                    defaultAmount: '',
                                    rdInstallmentNumber: nextInst.number,
                                    rdPenalty: nextInst.penalty,
                                  })
                                }
                                className="px-3 py-1.5 text-xs font-medium text-white bg-[#172E47] rounded-lg"
                              >
                                Collect
                              </button>
                            )}
                          </div>
                        );
                      })}

                    {memberAccounts.loans.map((ln) => (
                      <div
                        key={ln.id}
                        className="bg-white border border-[#E2DAC6] rounded-xl p-3.5 flex items-center justify-between gap-2"
                      >
                        <div>
                          <p className="text-xs font-semibold text-[#172E47]">
                            Personal Loan · <span className="font-mono">{ln.loanNumber}</span>
                          </p>
                          <p className="text-[11px] text-[#5C6B7C]">
                            Rem: {formatINR(ln.remainingBalance, true)} · EMI {formatINR(ln.emiAmount)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            openCollect({
                              kind: 'LN',
                              id: ln.id,
                              accountNumber: ln.loanNumber,
                              memberName: activeMember.fullName,
                              defaultAmount: String(Math.min(ln.emiAmount, ln.remainingBalance)),
                            })
                          }
                          className="px-3 py-1.5 text-xs font-medium text-white bg-[#166534] rounded-lg"
                        >
                          Collect EMI
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {tab === 'customers' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setTodayModalOpen(true)}
                      className="w-full text-left rounded-2xl bg-gradient-to-br from-[#204569] via-[#133252] to-[#0D233A] p-4 text-white shadow-[0_8px_20px_rgba(17,44,72,0.18)] active:scale-[0.99] transition-transform"
                    >
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-medium text-white/85">
                          Today's Collection · {formatDate(todayISO())}
                        </p>
                        <span className="text-[11px] font-mono text-[#E0C178]">
                          {todayStats.count} entries →
                        </span>
                      </div>
                      <p className="text-2xl font-bold tracking-tight tabular-nums mt-1.5">
                        {formatINR(todayStats.total, true)}
                      </p>
                      <div className="mt-2.5 pt-2.5 border-t border-white/15 flex items-center justify-between text-[11px] text-[#D3DCE6] font-mono">
                        <span>Cash: {formatINR(todayStats.cash, true)}</span>
                        <span>GPay/UPI: {formatINR(todayStats.upi, true)}</span>
                      </div>
                    </button>

                    <div className="grid grid-cols-3 gap-1.5 bg-white border border-[#E2DAC6] p-1 rounded-xl text-[11px] font-medium">
                      <button
                        type="button"
                        onClick={() => setHomeFilter('all')}
                        className={`py-2 rounded-lg transition-colors ${
                          homeFilter === 'all'
                            ? 'bg-[#172E47] text-white'
                            : 'text-[#5C6B7C]'
                        }`}
                      >
                        All ({filteredMembers.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setHomeFilter('unpaid')}
                        className={`py-2 rounded-lg transition-colors ${
                          homeFilter === 'unpaid'
                            ? 'bg-[#991B1B] text-white'
                            : 'text-[#991B1B]'
                        }`}
                      >
                        Not Paid ({unpaidTodayMembers.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setHomeFilter('ledger')}
                        className={`py-2 rounded-lg transition-colors ${
                          homeFilter === 'ledger'
                            ? 'bg-[#8C6D2E] text-white'
                            : 'text-[#8C6D2E]'
                        }`}
                      >
                        Today's Ledger ({todayStats.count})
                      </button>
                    </div>
                  </>
                )}

                {tab === 'customers' && homeFilter === 'ledger' ? (
                  <div className="space-y-2">
                    {todayStats.txns.length === 0 ? (
                      <p className="py-8 text-center text-xs text-[#5C6B7C]">
                        No collections recorded today.
                      </p>
                    ) : (
                      todayStats.txns.map((t) => (
                        <div
                          key={t.id}
                          className="bg-white border border-[#E2DAC6] rounded-xl p-3 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-[#172E47] truncate">{t.memberName}</p>
                            <p className="text-[11px] font-mono text-[#5C6B7C] truncate">
                              {t.type} · {t.accountNumber} · {t.paymentMode ?? 'Cash'}
                            </p>
                          </div>
                          <p className="font-mono font-bold text-[#166534] tabular-nums shrink-0">
                            +{formatINR(t.amount, true)}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                ) : (
                  <>
                    <div className="relative">
                      <Search className="w-4 h-4 text-[#5C6B7C] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search assigned customers…"
                        className="w-full pl-9 pr-3 py-2.5 text-xs bg-white border border-[#D8D1C0] rounded-xl text-[#172E47]"
                      />
                    </div>

                    {(tab === 'customers' && homeFilter === 'unpaid'
                      ? unpaidTodayMembers
                      : filteredMembers
                    ).length === 0 ? (
                      <p className="py-8 text-center text-xs text-[#5C6B7C]">
                        {tab === 'customers' && homeFilter === 'unpaid'
                          ? 'All assigned customers have paid today!'
                          : 'No assigned customers found.'}
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {(tab === 'customers' && homeFilter === 'unpaid'
                          ? unpaidTodayMembers
                          : filteredMembers
                        ).map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setSelectedMemberId(m.id)}
                            className="w-full bg-white border border-[#E2DAC6] rounded-xl p-3.5 flex items-center justify-between gap-3 text-left"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <MemberAvatar name={m.fullName} color={m.avatarColor} size="sm" />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-[#172E47] truncate">
                                  {m.fullName}
                                </p>
                                <p className="text-[11px] font-mono text-[#5C6B7C]">
                                  {m.id} · {m.mobile || 'No phone'}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {!paidTodayIds.has(m.id) && (
                                <span className="px-2 py-0.5 text-[10px] font-semibold rounded bg-[#FEF2F2] text-[#991B1B]">
                                  Unpaid
                                </span>
                              )}
                              <ChevronRight className="w-4 h-4 text-[#8C6D2E]" />
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </>
        )}

        {tab === 'collection' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-serif-heading text-base font-bold text-[#172E47]">
                Daywise Collection
              </h2>
              <input
                type="date"
                value={collectionDate}
                onChange={(e) => setCollectionDate(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-white border border-[#D8D1C0] rounded-lg text-[#172E47]"
              />
            </div>

            <div className="rounded-2xl bg-gradient-to-br from-[#204569] via-[#133252] to-[#0D233A] p-4 text-white">
              <div className="flex items-center justify-between">
                <p className="text-xs text-white/85">{formatDate(collectionDate)}</p>
                <span className="text-[11px] font-mono text-[#E0C178]">
                  {daywiseCollection.txns.length} entries
                </span>
              </div>
              <p className="text-2xl font-bold tracking-tight tabular-nums mt-1">
                {formatINR(daywiseCollection.total, true)}
              </p>
              <div className="mt-2 pt-2 border-t border-white/15 flex items-center justify-between text-[11px] text-[#D3DCE6] font-mono">
                <span>Cash: {formatINR(daywiseCollection.cash, true)}</span>
                <span>GPay/UPI: {formatINR(daywiseCollection.upi, true)}</span>
              </div>
            </div>

            {daywiseCollection.txns.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#5C6B7C]">
                No collections found for {formatDate(collectionDate)}.
              </p>
            ) : (
              <div className="space-y-2">
                {daywiseCollection.txns.map((t) => (
                  <div
                    key={t.id}
                    className="bg-white border border-[#E2DAC6] rounded-xl p-3 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[#172E47] truncate">{t.memberName}</p>
                      <p className="text-[11px] font-mono text-[#5C6B7C] truncate">
                        {t.type} · {t.accountNumber} · {t.paymentMode ?? 'Cash'}
                      </p>
                    </div>
                    <p className="font-mono font-bold text-[#166534] tabular-nums shrink-0">
                      +{formatINR(t.amount, true)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'add' && (
          <AddMemberPage
            onComplete={() => setTab('customers')}
            onOpenSavings={() => setTab('customers')}
          />
        )}

        {tab === 'ledger' && (
          <div className="space-y-2.5">
            <h2 className="font-serif-heading text-base font-bold text-[#172E47]">
              Assigned Customer Transactions
            </h2>
            {db.transactions.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#5C6B7C]">No transactions yet.</p>
            ) : (
              db.transactions.slice(0, 30).map((t) => (
                <div
                  key={t.id}
                  className="bg-white border border-[#E2DAC6] rounded-xl p-3 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#172E47] truncate flex items-center gap-1">
                      {t.direction === 'credit' ? (
                        <ArrowDownLeft className="w-3.5 h-3.5 text-[#166534] shrink-0" />
                      ) : (
                        <ArrowUpRight className="w-3.5 h-3.5 text-[#991B1B] shrink-0" />
                      )}
                      {t.memberName}
                    </p>
                    <p className="text-[11px] font-mono text-[#5C6B7C] truncate">
                      {t.type} · {t.accountNumber} · {t.paymentMode ?? 'Cash'}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className={`font-mono font-bold tabular-nums ${
                        t.direction === 'credit' ? 'text-[#166534]' : 'text-[#991B1B]'
                      }`}
                    >
                      {t.direction === 'credit' ? '+' : '−'}
                      {formatINR(t.amount, true)}
                    </p>
                    <StatusText status={t.status} />
                  </div>
                </div>
              ))
            )}
          </div>
        )}
        {tab === 'profile' && staffRecord && (
          <StaffAttendanceSelfView
            staff={staffRecord}
            onLogout={() => setLogoutConfirmOpen(true)}
          />
        )}
      </main>

      {/* Bottom Pill Nav */}
      <nav className="fixed bottom-3 left-2 right-2 z-30 bg-white/95 backdrop-blur border border-[#E2DAC6] rounded-full px-1 py-1.5 shadow-lg grid grid-cols-6 gap-0.5">
        {(
          [
            ['customers', 'Customers', Users],
            ['collect', 'Collect', IndianRupee],
            ['collection', 'Daily', Calendar],
            ['add', 'Add', UserPlus],
            ['ledger', 'Ledger', FileText],
            ['profile', 'Profile', User],
          ] as [MobileStaffTab, string, React.ComponentType<{ className?: string }>][]
        ).map(([id, label, Icon]) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                if (id !== 'customers' && id !== 'collect') setSelectedMemberId('');
              }}
              className={`py-2 rounded-full flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium transition-colors ${
                active ? 'bg-[#C49A45] text-white' : 'text-[#172E47]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Collect Modal */}
      <Modal
        open={!!collectTarget}
        onClose={() => setCollectTarget(null)}
        title={`Collect ${collectTarget?.kind ?? ''} · ${collectTarget?.accountNumber ?? ''}`}
        subtitle={collectTarget?.memberName ?? ''}
        size="sm"
      >
        <form onSubmit={handleCollectSubmit} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium text-[#172E47] mb-1">Amount (INR) *</label>
            <input
              type="number"
              required
              min={1}
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-[#D8D1C0] rounded text-[#172E47]"
            />
          </div>
          <div>
            <label className="block font-medium text-[#172E47] mb-1">Collection Date *</label>
            <input
              type="date"
              required
              value={collectDate}
              onChange={(e) => setCollectDate(e.target.value)}
              className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
            />
          </div>
          <PaymentModeSelector value={paymentMode} onChange={setPaymentMode} />
          <div>
            <label className="block font-medium text-[#172E47] mb-1">Remarks</label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Optional note"
              className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCollectTarget(null)}
              className="px-4 py-2 border border-[#DED8C9] rounded text-[#172E47]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-[#172E47] text-white font-medium rounded"
            >
              Save Collection
            </button>
          </div>
        </form>
      </Modal>

      {/* Today's Transactions Modal */}
      <Modal
        open={todayModalOpen}
        onClose={() => setTodayModalOpen(false)}
        title={`Today's Transactions · ${formatDate(todayISO())}`}
        subtitle={`Total: ${formatINR(todayStats.total, true)} (Cash: ${formatINR(
          todayStats.cash,
          true
        )} · GPay/UPI: ${formatINR(todayStats.upi, true)})`}
        size="md"
      >
        {todayStats.txns.length === 0 ? (
          <p className="py-6 text-center text-xs text-[#5C6B7C]">
            No collections recorded today.
          </p>
        ) : (
          <div className="divide-y divide-[#EFECE4] max-h-80 overflow-y-auto text-xs">
            {todayStats.txns.map((t) => (
              <div key={t.id} className="py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-[#172E47] truncate">{t.memberName}</p>
                  <p className="text-[11px] font-mono text-[#5C6B7C] truncate">
                    {t.type} · {t.accountNumber} · {t.paymentMode ?? 'Cash'}
                  </p>
                  <p className="text-[10px] font-mono text-[#8C6D2E]">{t.referenceNo}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-mono font-bold text-[#166534] tabular-nums">
                    +{formatINR(t.amount, true)}
                  </p>
                  <StatusText status={t.status} />
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={logoutConfirmOpen}
        onClose={() => setLogoutConfirmOpen(false)}
        onConfirm={handleLogout}
        title="Confirm Logout?"
        description="Are you sure you want to sign out of the Agent Mobile Portal?"
        confirmLabel="Logout"
        destructive
      />

      <PrintModal doc={printDoc} onClose={() => setPrintDoc(null)} />
    </div>
  );
};
