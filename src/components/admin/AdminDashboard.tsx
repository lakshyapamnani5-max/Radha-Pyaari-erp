import React, { useMemo } from 'react';
import {
  UserPlus,
  Wallet,
  Landmark,
  Repeat,
  Coins,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowRight,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { useApp } from '../../context/AppContext';
import { useScopedDb } from '../../hooks/useScopedDb';
import { formatDate, formatINR, formatINRCompact, todayISO } from '../../services/format';
import {
  AccountStatus,
  MemberStatus,
  PersonalLoan,
  TransactionStatus,
  TransactionType,
  UserRole,
} from '../../types';
import { AdminSection } from './AdminLayout';
import { MemberAvatar, StatusText } from '../common/StatusText';

interface AdminDashboardProps {
  onNavigate: (section: AdminSection) => void;
  onViewMember?: (memberId: string) => void;
}

function parseISODateUTC(dateStr: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateStr || '').trim());
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]) - 1;
  const d = Number(match[3]);
  return new Date(Date.UTC(y, m, d));
}

function isLoanEmiDueOnDate(loan: PersonalLoan, dateISO: string): boolean {
  if (loan.status !== 'Active' || loan.remainingBalance <= 0) return false;
  if (!loan.issuedDate || dateISO <= loan.issuedDate) return false;
  const issued = parseISODateUTC(loan.issuedDate);
  const target = parseISODateUTC(dateISO);
  if (!issued || !target) return false;

  const freq = loan.repaymentFrequency ?? 'Monthly';
  const diffDays = Math.round((target.getTime() - issued.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return false;

  if (freq === 'Daily') return true;
  if (freq === 'Weekly') return diffDays % 7 === 0;

  // Monthly: match day-of-month, or last day of month if issued on 29-31
  const issuedDay = issued.getUTCDate();
  const targetYear = target.getUTCFullYear();
  const targetMonth = target.getUTCMonth();
  const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const expectedDay = Math.min(issuedDay, lastDayOfTargetMonth);
  return target.getUTCDate() === expectedDay;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onNavigate }) => {
  const { session, addLoanPenalty, notify } = useApp();
  const db = useScopedDb();
  const isStaffMode = session?.role === UserRole.Staff;
  const today = todayISO();
  const configuredLoanPenalty = db.settings.loanPenaltyAmount ?? 100;

  const metrics = useMemo(() => {
    const activeMembers = db.members.filter((m) => m.status === MemberStatus.Active).length;
    const totalSavings = db.savingsAccounts
      .filter((a) => a.status !== AccountStatus.Closed)
      .reduce((sum, a) => sum + a.balance, 0);
    const totalMD = db.mdAccounts
      .filter((a) => a.status !== AccountStatus.Closed)
      .reduce((sum, a) => sum + a.totalCollected, 0);
    const totalFD = db.fdAccounts
      .filter((a) => a.status === AccountStatus.Active)
      .reduce((sum, a) => sum + a.principalAmount, 0);
    const totalRD = db.rdAccounts
      .filter((a) => a.status === AccountStatus.Active)
      .reduce((sum, a) => sum + a.totalDeposited, 0);

    const todayTxns = db.transactions.filter(
      (t) =>
        t.dateTime.startsWith(today) &&
        t.status === TransactionStatus.Completed &&
        t.type !== TransactionType.Reversal
    );
    const todayDeposits = todayTxns
      .filter((t) => t.direction === 'credit')
      .reduce((sum, t) => sum + t.amount, 0);
    const todayWithdrawals = todayTxns
      .filter((t) => t.direction === 'debit')
      .reduce((sum, t) => sum + t.amount, 0);

    const loans = db.loans ?? [];
    const activeLoans = loans.filter((l) => l.status === 'Active');
    const totalLoanGiven = loans.reduce((sum, l) => sum + l.principalAmount, 0);
    const totalLoanRemaining = activeLoans.reduce((sum, l) => sum + l.remainingBalance, 0);

    const dueLoansToday = activeLoans.filter((l) => isLoanEmiDueOnDate(l, today));
    const todayLoanEmiReceivable = dueLoansToday.reduce(
      (sum, l) => sum + Math.min(l.emiAmount, l.remainingBalance),
      0
    );

    const todayLoanReceivedTxns = todayTxns.filter(
      (t) => t.type === TransactionType.LoanEMICollection
    );
    const todayLoanReceived = todayLoanReceivedTxns.reduce((sum, t) => sum + t.amount, 0);

    const paidLoanNosToday = new Set(todayLoanReceivedTxns.map((t) => t.accountNumber));
    const penaltyLoanNosToday = new Set(
      todayTxns
        .filter((t) => t.type === TransactionType.LoanPenalty)
        .map((t) => t.accountNumber)
    );

    const unpaidDueLoansToday = dueLoansToday
      .filter((l) => !paidLoanNosToday.has(l.loanNumber))
      .map((l) => {
        const member = db.members.find((m) => m.id === l.memberId);
        return {
          loan: l,
          memberName: member?.fullName ?? l.memberId,
          dueAmount: Math.min(l.emiAmount, l.remainingBalance),
          penaltyAddedToday: penaltyLoanNosToday.has(l.loanNumber),
        };
      });

    return {
      totalMembers: db.members.length,
      activeMembers,
      totalSavings,
      totalMD,
      totalFD,
      totalRD,
      todayDeposits,
      todayWithdrawals,
      totalLoanGiven,
      totalLoanRemaining,
      totalLoansCount: loans.length,
      activeLoansCount: activeLoans.length,
      todayLoanEmiReceivable,
      dueTodayCount: dueLoansToday.length,
      todayLoanReceived,
      receivedTodayCount: todayLoanReceivedTxns.length,
      unpaidDueLoansToday,
    };
  }, [db, today]);

  const depositChartData = useMemo(
    () => [
      { category: 'Savings', amount: metrics.totalSavings },
      { category: 'Mini Deposits', amount: metrics.totalMD },
      { category: 'Fixed Deposits', amount: metrics.totalFD },
      { category: 'Recurring', amount: metrics.totalRD },
    ],
    [metrics]
  );

  const upcomingFDMaturities = useMemo(() => {
    return db.fdAccounts
      .filter((f) => f.status === AccountStatus.Active)
      .sort((a, b) => a.maturityDate.localeCompare(b.maturityDate))
      .slice(0, 4);
  }, [db.fdAccounts]);

  const upcomingRDInstalments = useMemo(() => {
    const items: {
      rdId: string;
      accountNumber: string;
      memberName: string;
      dueDate: string;
      amount: number;
      status: string;
      number: number;
    }[] = [];
    for (const rd of db.rdAccounts) {
      if (rd.status !== AccountStatus.Active) continue;
      const nextInst =
        rd.installments.find((i) => i.status === 'Missed') ??
        rd.installments.find((i) => i.status === 'Pending');
      if (nextInst) {
        const member = db.members.find((m) => m.id === rd.memberId);
        items.push({
          rdId: rd.id,
          accountNumber: rd.accountNumber,
          memberName: member?.fullName ?? rd.memberId,
          dueDate: nextInst.dueDate,
          amount: nextInst.amount,
          status: nextInst.status,
          number: nextInst.number,
        });
      }
    }
    return items.sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 4);
  }, [db.rdAccounts, db.members]);

  const recentTxns = db.transactions.slice(0, 6);
  const recentMembers = db.members.slice(0, 4);

  const kpiCards = [
    {
      label: 'Total Members',
      value: String(metrics.totalMembers),
      sub: `${metrics.activeMembers} active`,
      onClick: () => onNavigate('members-all'),
    },
    {
      label: 'Total Savings Balance',
      value: formatINR(metrics.totalSavings),
      sub: `${db.savingsAccounts.length} accounts`,
      onClick: () => onNavigate('savings-all'),
    },
    {
      label: 'Total MD Deposits',
      value: formatINR(metrics.totalMD),
      sub: `${db.mdAccounts.length} active plans`,
      onClick: () => onNavigate('md-all'),
    },
    {
      label: 'Total FD Amount',
      value: formatINR(metrics.totalFD),
      sub: `${db.fdAccounts.filter((f) => f.status === AccountStatus.Active).length} active FDs`,
      onClick: () => onNavigate('fd'),
    },
    {
      label: 'Total RD Amount',
      value: formatINR(metrics.totalRD),
      sub: `${db.rdAccounts.filter((r) => r.status === AccountStatus.Active).length} active RDs`,
      onClick: () => onNavigate('rd'),
    },
    {
      label: 'Total Loan Given',
      value: formatINR(metrics.totalLoanGiven),
      sub: `${metrics.activeLoansCount}/${metrics.totalLoansCount} active · ${formatINR(metrics.totalLoanRemaining)} due`,
      onClick: () => onNavigate('loans'),
    },
    {
      label: 'Loan EMI Receivable Today',
      value: formatINR(metrics.todayLoanEmiReceivable),
      sub: `${metrics.dueTodayCount} EMI due today · ${metrics.unpaidDueLoansToday.length} pending`,
      onClick: () => onNavigate('loans'),
    },
    {
      label: 'Loan Received Today',
      value: formatINR(metrics.todayLoanReceived),
      sub: `${metrics.receivedTodayCount} EMI collection(s) today`,
      onClick: () => onNavigate('loans'),
    },
    {
      label: "Today's Deposits",
      value: formatINR(metrics.todayDeposits),
      sub: 'Recorded today',
      onClick: () => onNavigate('transactions'),
    },
    {
      label: "Today's Withdrawals",
      value: formatINR(metrics.todayWithdrawals),
      sub: 'Recorded today',
      onClick: () => onNavigate('transactions'),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Quick Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif-heading text-xl font-semibold text-[#172E47]">
            {isStaffMode ? 'Agent Portfolio Snapshot' : 'Society Snapshot'}
          </h2>
          <p className="text-xs text-[#5C6B7C] mt-0.5">
            {isStaffMode
              ? 'Live figures for members assigned to your agent account'
              : 'Live figures computed directly from local society records'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('members-add')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#172E47] hover:bg-[#1E3A5A] rounded transition-colors whitespace-nowrap shrink-0"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Add Member
          </button>
          <button
            type="button"
            onClick={() => onNavigate('savings-open')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#172E47] bg-white border border-[#DED8C9] hover:border-[#B99A55] rounded transition-colors whitespace-nowrap shrink-0"
          >
            <Wallet className="w-3.5 h-3.5 text-[#B99A55]" />
            Open Savings
          </button>
          <button
            type="button"
            onClick={() => onNavigate('md-create')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#172E47] bg-white border border-[#DED8C9] hover:border-[#B99A55] rounded transition-colors whitespace-nowrap shrink-0"
          >
            <Coins className="w-3.5 h-3.5 text-[#B99A55]" />
            Record MD
          </button>
          <button
            type="button"
            onClick={() => onNavigate('fd')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#172E47] bg-white border border-[#DED8C9] hover:border-[#B99A55] rounded transition-colors whitespace-nowrap shrink-0"
          >
            <Landmark className="w-3.5 h-3.5 text-[#B99A55]" />
            Open FD
          </button>
          <button
            type="button"
            onClick={() => onNavigate('rd')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#172E47] bg-white border border-[#DED8C9] hover:border-[#B99A55] rounded transition-colors whitespace-nowrap shrink-0"
          >
            <Repeat className="w-3.5 h-3.5 text-[#B99A55]" />
            Open RD
          </button>
        </div>
      </div>

      {/* 8 KPI Cards Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {kpiCards.map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={card.onClick}
            className="text-left bg-white border border-[#E2DAC6] hover:border-[#B99A55] rounded-md p-4 transition-colors"
          >
            <p className="text-xs font-medium text-[#5C6B7C] truncate">{card.label}</p>
            <p className="font-serif-heading text-xl sm:text-[22px] font-semibold text-[#172E47] tabular-nums mt-1.5 truncate">
              {card.value}
            </p>
            <p className="text-[11px] text-[#8C6D2E] mt-1">{card.sub}</p>
          </button>
        ))}
      </div>

      {/* Chart + Recently Added Members */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white border border-[#E2DAC6] rounded-md p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="font-serif-heading text-base font-semibold text-[#172E47]">
                Deposit Overview
              </h3>
              <p className="text-xs text-[#5C6B7C]">
                Total corpus across active deposit products (INR)
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="text-xs font-medium text-[#8C6D2E] hover:text-[#172E47] inline-flex items-center gap-1 whitespace-nowrap"
            >
              View reports
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={depositChartData} margin={{ top: 8, right: 8, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFECE4" vertical={false} />
                <XAxis
                  dataKey="category"
                  tick={{ fill: '#5C6B7C', fontSize: 12 }}
                  axisLine={{ stroke: '#E2DAC6' }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v) => formatINRCompact(Number(v))}
                  tick={{ fill: '#5C6B7C', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={68}
                />
                <Tooltip
                  formatter={(value) => [formatINR(Number(value)), 'Total Corpus']}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E2DAC6',
                    borderRadius: '4px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="amount" fill="#172E47" radius={[3, 3, 0, 0]} maxBarSize={56} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-[#E2DAC6] rounded-md p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h3 className="font-serif-heading text-base font-semibold text-[#172E47]">
              Recently Added Members
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('members-all')}
              className="text-xs font-medium text-[#8C6D2E] hover:text-[#172E47] whitespace-nowrap"
            >
              All members
            </button>
          </div>
          <div className="divide-y divide-[#EFECE4] flex-1">
            {recentMembers.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-xs text-[#5C6B7C]">No members registered yet.</p>
                <button
                  type="button"
                  onClick={() => onNavigate('members-add')}
                  className="mt-2.5 text-xs font-medium text-[#8C6D2E] hover:text-[#172E47]"
                >
                  + Register first member
                </button>
              </div>
            ) : (
              recentMembers.map((m) => (
                <div key={m.id} className="py-3 first:pt-0 last:pb-0 flex items-center gap-3">
                  <MemberAvatar name={m.fullName} color={m.avatarColor} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-[#172E47] truncate">{m.fullName}</p>
                    <p className="text-[11px] text-[#5C6B7C] font-mono">
                      {m.id} · {formatDate(m.joiningDate)}
                    </p>
                  </div>
                  <StatusText status={m.kycStatus} />
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Today's Pending Loan EMIs (Not Received) */}
      <div className="bg-white border border-[#E2DAC6] rounded-md p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="font-serif-heading text-base font-semibold text-[#172E47]">
              Today&apos;s Loan EMIs Pending ({formatDate(today)})
            </h3>
            <p className="text-xs text-[#5C6B7C]">
              Active loans with EMI due today that have not been received yet
            </p>
          </div>
          <div className="flex items-center gap-3">
            {!isStaffMode && (
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="text-xs font-medium text-[#5C6B7C] hover:text-[#172E47]"
              >
                Penalty Setting: <span className="font-mono font-semibold">{formatINR(configuredLoanPenalty)}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('loans')}
              className="text-xs font-medium text-[#8C6D2E] hover:text-[#172E47]"
            >
              Manage Loans
            </button>
          </div>
        </div>
        {metrics.unpaidDueLoansToday.length === 0 ? (
          <div className="py-5 text-center text-xs text-[#5C6B7C] flex items-center justify-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#166534]" />
            {metrics.dueTodayCount === 0
              ? 'No loan EMIs scheduled for today.'
              : 'All loan EMIs due today have been received.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2DAC6] text-[11px] font-semibold text-[#5C6B7C]">
                  <th className="py-2 pr-3">Loan No.</th>
                  <th className="py-2 pr-3">Member</th>
                  <th className="py-2 pr-3">Schedule</th>
                  <th className="py-2 pr-3 text-right">EMI Due</th>
                  <th className="py-2 pr-3 text-right">Remaining</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4] text-xs">
                {metrics.unpaidDueLoansToday.map(({ loan, memberName, dueAmount, penaltyAddedToday }) => (
                  <tr key={loan.id} className="hover:bg-[#F8F6EF]/50">
                    <td className="py-2.5 pr-3 font-mono font-medium text-[#172E47] whitespace-nowrap">
                      {loan.loanNumber}
                    </td>
                    <td className="py-2.5 pr-3 text-[#172E47] whitespace-nowrap">
                      {memberName}
                    </td>
                    <td className="py-2.5 pr-3 text-[#5C6B7C] whitespace-nowrap">
                      {loan.repaymentFrequency ?? 'Monthly'} · Issued {formatDate(loan.issuedDate)}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono font-semibold text-[#8C6D2E] tabular-nums whitespace-nowrap">
                      {formatINR(dueAmount, true)}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono text-[#172E47] tabular-nums whitespace-nowrap">
                      {formatINR(loan.remainingBalance, true)}
                    </td>
                    <td className="py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {penaltyAddedToday ? (
                          <span className="px-2 py-1 text-[11px] font-medium bg-[#FEF2F2] text-[#991B1B] rounded">
                            Penalty Added Today
                          </span>
                        ) : !isStaffMode ? (
                          <button
                            type="button"
                            onClick={() => {
                              if (configuredLoanPenalty <= 0) {
                                notify('Set Loan Penalty Amount in Settings first.', 'error');
                                onNavigate('settings');
                                return;
                              }
                              const res = addLoanPenalty({
                                loanId: loan.id,
                                amount: configuredLoanPenalty,
                                date: today,
                                remarks: 'Missed EMI penalty (Dashboard)',
                              });
                              if (!res.ok) {
                                notify(res.error || 'Could not add penalty.', 'error');
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-white bg-[#991B1B] hover:bg-[#7F1D1D] rounded"
                          >
                            <AlertTriangle className="w-3 h-3" />
                            Add Penalty ({formatINR(configuredLoanPenalty)})
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => onNavigate('loans')}
                          className="px-2.5 py-1 text-[11px] font-medium text-[#172E47] bg-[#F8F6EF] border border-[#E2DAC6] hover:border-[#B99A55] rounded"
                        >
                          Collect
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Upcoming FD Maturities + RD Instalments */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-[#E2DAC6] rounded-md p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="font-serif-heading text-base font-semibold text-[#172E47]">
              Upcoming FD Maturities
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('fd')}
              className="text-xs font-medium text-[#8C6D2E] hover:text-[#172E47]"
            >
              Manage FDs
            </button>
          </div>
          {upcomingFDMaturities.length === 0 ? (
            <p className="text-xs text-[#5C6B7C] py-6 text-center">No active fixed deposits.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2DAC6] text-[11px] font-semibold text-[#5C6B7C]">
                    <th className="py-2 pr-3">Account</th>
                    <th className="py-2 pr-3">Member</th>
                    <th className="py-2 pr-3">Maturity</th>
                    <th className="py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE4] text-xs">
                  {upcomingFDMaturities.map((fd) => {
                    const member = db.members.find((m) => m.id === fd.memberId);
                    return (
                      <tr key={fd.id}>
                        <td className="py-2.5 pr-3 font-mono text-[#172E47] whitespace-nowrap">
                          {fd.accountNumber}
                        </td>
                        <td className="py-2.5 pr-3 text-[#172E47] truncate max-w-[140px]">
                          {member?.fullName ?? fd.memberId}
                        </td>
                        <td className="py-2.5 pr-3 text-[#5C6B7C] whitespace-nowrap">
                          {formatDate(fd.maturityDate)}
                        </td>
                        <td className="py-2.5 text-right font-mono font-medium text-[#172E47] tabular-nums">
                          {formatINR(fd.maturityAmount)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bg-white border border-[#E2DAC6] rounded-md p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="font-serif-heading text-base font-semibold text-[#172E47]">
              Upcoming RD Instalments
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('rd')}
              className="text-xs font-medium text-[#8C6D2E] hover:text-[#172E47]"
            >
              Manage RDs
            </button>
          </div>
          {upcomingRDInstalments.length === 0 ? (
            <p className="text-xs text-[#5C6B7C] py-6 text-center">No pending RD instalments.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2DAC6] text-[11px] font-semibold text-[#5C6B7C]">
                    <th className="py-2 pr-3">Account</th>
                    <th className="py-2 pr-3">Member</th>
                    <th className="py-2 pr-3">Due / Status</th>
                    <th className="py-2 text-right">Instalment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE4] text-xs">
                  {upcomingRDInstalments.map((item) => (
                    <tr key={`${item.rdId}-${item.number}`}>
                      <td className="py-2.5 pr-3 font-mono text-[#172E47] whitespace-nowrap">
                        {item.accountNumber} #{item.number}
                      </td>
                      <td className="py-2.5 pr-3 text-[#172E47] truncate max-w-[130px]">
                        {item.memberName}
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <span className="text-[#5C6B7C] mr-1.5">{formatDate(item.dueDate)}</span>
                        <StatusText status={item.status} />
                      </td>
                      <td className="py-2.5 text-right font-mono font-medium text-[#172E47] tabular-nums">
                        {formatINR(item.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Recent Transactions Table */}
      <div className="bg-white border border-[#E2DAC6] rounded-md">
        <div className="flex items-center justify-between gap-2 px-5 py-4 border-b border-[#E2DAC6]">
          <h3 className="font-serif-heading text-base font-semibold text-[#172E47]">
            Recent Transactions
          </h3>
          <button
            type="button"
            onClick={() => onNavigate('transactions')}
            className="text-xs font-medium text-[#8C6D2E] hover:text-[#172E47] whitespace-nowrap"
          >
            View full ledger
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8F6EF]/70 border-b border-[#E2DAC6] text-[11px] font-semibold text-[#5C6B7C]">
                <th className="px-5 py-2.5">Reference</th>
                <th className="px-4 py-2.5">Member</th>
                <th className="px-4 py-2.5">Account</th>
                <th className="px-4 py-2.5">Type</th>
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-5 py-2.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE4] text-xs">
              {recentTxns.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-xs text-[#5C6B7C]">
                    No transactions recorded yet.
                  </td>
                </tr>
              ) : (
                recentTxns.map((txn) => (
                  <tr key={txn.id} className="hover:bg-[#F8F6EF]/50 transition-colors">
                    <td className="px-5 py-2.5 font-mono text-[#172E47] whitespace-nowrap">
                      {txn.referenceNo}
                    </td>
                    <td className="px-4 py-2.5 text-[#172E47] whitespace-nowrap">
                      {txn.memberName}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[#5C6B7C] whitespace-nowrap">
                      {txn.accountNumber}
                    </td>
                    <td className="px-4 py-2.5 text-[#172E47] whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        {txn.direction === 'credit' ? (
                          <ArrowDownLeft className="w-3.5 h-3.5 text-[#166534]" />
                        ) : (
                          <ArrowUpRight className="w-3.5 h-3.5 text-[#991B1B]" />
                        )}
                        {txn.type}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-[#5C6B7C] whitespace-nowrap">
                      {formatDate(txn.dateTime)}
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusText status={txn.status} />
                    </td>
                    <td
                      className={`px-5 py-2.5 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                        txn.direction === 'credit' ? 'text-[#166534]' : 'text-[#991B1B]'
                      }`}
                    >
                      {txn.direction === 'credit' ? '+' : '−'}
                      {formatINR(txn.amount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
