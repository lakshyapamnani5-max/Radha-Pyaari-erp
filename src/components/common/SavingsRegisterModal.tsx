import React, { useMemo, useState } from 'react';
import { CheckCircle2, Calculator, Save } from 'lucide-react';
import { AccountStatus, MemberCategory, SavingsAccount, UserRole } from '../../types';
import { useApp } from '../../context/AppContext';
import { formatDate, formatINR } from '../../services/format';
import {
  buildSavingsRegisterSummary,
  getDefaultFYStartYear,
  RegisterPeriodType,
} from '../../services/savingsInterest';
import { Modal } from './Modal';

interface SavingsRegisterModalProps {
  account: SavingsAccount | null;
  onClose: () => void;
}

export const SavingsRegisterModal: React.FC<SavingsRegisterModalProps> = ({
  account,
  onClose,
}) => {
  const {
    db,
    session,
    saveSavingsMonthlyClosings,
    approveSavingsInterestCredit,
    notify,
  } = useApp();

  const currentFY = getDefaultFYStartYear();
  const [periodType, setPeriodType] = useState<RegisterPeriodType>('FY');
  const [startYear, setStartYear] = useState<number>(currentFY);

  const liveAccount = useMemo(
    () =>
      account
        ? db.savingsAccounts.find((a) => a.id === account.id) ?? account
        : null,
    [account, db.savingsAccounts]
  );

  const member = useMemo(
    () =>
      liveAccount ? db.members.find((m) => m.id === liveAccount.memberId) : undefined,
    [liveAccount, db.members]
  );

  const isSeniorCitizen = member?.memberCategory === MemberCategory.SeniorCitizen;
  const annualRate = isSeniorCitizen
    ? db.settings.seniorCitizenSavingsInterestRate ?? db.settings.savingsInterestRate
    : db.settings.savingsInterestRate;

  const summary = useMemo(() => {
    if (!liveAccount) return null;
    return buildSavingsRegisterSummary(
      liveAccount,
      db.transactions,
      annualRate,
      startYear,
      periodType
    );
  }, [liveAccount, db.transactions, annualRate, startYear, periodType]);

  const yearOptions = useMemo(() => {
    const base = new Date().getFullYear();
    return [base - 2, base - 1, base, base + 1];
  }, []);

  const isAdmin = session?.role === UserRole.Admin;

  const handleApprove = () => {
    if (!liveAccount || !summary) return;
    const res = approveSavingsInterestCredit({
      accountId: liveAccount.id,
      periodKey: summary.periodKey,
      periodLabel: summary.periodLabel,
      totalMonthlyClosingBalances: summary.totalMonthlyClosingBalances,
      annualInterestRate: summary.annualInterestRate,
      interestAmount: summary.calculatedInterest,
    });
    if (!res.ok) {
      notify(res.error || 'Could not approve interest credit.', 'error');
      return;
    }
    notify(
      `Interest of ${formatINR(summary.calculatedInterest, true)} credited to ${liveAccount.accountNumber} (${res.txn?.referenceNo}).`
    );
  };

  return (
    <Modal
      open={!!liveAccount}
      onClose={onClose}
      title={`Monthly Savings Register & Interest · ${liveAccount?.accountNumber ?? ''}`}
      subtitle={
        liveAccount
          ? `${member?.fullName ?? liveAccount.memberId} (${liveAccount.memberId}) · Current Balance: ${formatINR(
              liveAccount.balance,
              true
            )}`
          : ''
      }
      size="xl"
      footer={
        liveAccount &&
        summary &&
        isAdmin && (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => saveSavingsMonthlyClosings(liveAccount.id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#172E47] bg-white border border-[#DED8C9] hover:border-[#B99A55] rounded"
            >
              <Save className="w-3.5 h-3.5" />
              Save Closing Balances
            </button>
            {!summary.alreadyCredited && (
              <button
                type="button"
                disabled={
                  summary.calculatedInterest <= 0 ||
                  liveAccount.status === AccountStatus.Closed
                }
                onClick={handleApprove}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#166534] hover:bg-[#14532D] rounded disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Approve & Credit Interest ({formatINR(summary.calculatedInterest, true)})
              </button>
            )}
          </div>
        )
      }
    >
      {liveAccount && summary && (
        <div className="space-y-4 text-xs">
          {/* Period Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F8F6EF] border border-[#E2DAC6] rounded p-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={periodType}
                onChange={(e) => setPeriodType(e.target.value as RegisterPeriodType)}
                className="px-2.5 py-1.5 bg-white border border-[#D8D1C0] rounded text-[#172E47]"
              >
                <option value="FY">Financial Year (Apr – Mar)</option>
                <option value="CY">Calendar Year (Jan – Dec)</option>
              </select>
              <select
                value={startYear}
                onChange={(e) => setStartYear(Number(e.target.value))}
                className="px-2.5 py-1.5 bg-white border border-[#D8D1C0] rounded text-[#172E47] font-mono"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {periodType === 'FY'
                      ? `FY ${y}–${String((y + 1) % 100).padStart(2, '0')}`
                      : `Year ${y}`}
                  </option>
                ))}
              </select>
            </div>
            <div className="text-[11px] text-[#5C6B7C]">
              Configured Annual Rate:{' '}
              <strong className="text-[#172E47] font-mono">
                {summary.annualInterestRate}% p.a.
              </strong>{' '}
              <span className="text-[#8C6D2E]">
                ({isSeniorCitizen ? 'Senior Citizen' : 'General'})
              </span>
            </div>
          </div>

          {/* Approval Status Banner */}
          {summary.alreadyCredited && (
            <div className="flex items-center justify-between gap-3 px-4 py-3 bg-[#F0FDF4] border border-[#BBF7D0] rounded text-[#166534]">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  <strong>Interest Approved & Credited:</strong>{' '}
                  {formatINR(summary.alreadyCredited.interestAmount, true)} recorded on{' '}
                  {formatDate(summary.alreadyCredited.approvedAt)}
                </span>
              </div>
              <span className="font-mono text-[11px] font-semibold">
                {summary.alreadyCredited.transactionRef}
              </span>
            </div>
          )}

          {/* 12-Month Register Table */}
          <div className="overflow-x-auto border border-[#E2DAC6] rounded">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8F6EF] border-b border-[#E2DAC6] text-[11px] font-semibold text-[#5C6B7C]">
                  <th className="px-3 py-2">Month</th>
                  <th className="px-3 py-2 text-right">Opening Balance</th>
                  <th className="px-3 py-2 text-right">Deposits (+)</th>
                  <th className="px-3 py-2 text-right">Withdrawals (−)</th>
                  <th className="px-3 py-2 text-right">Closing Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4]">
                {summary.rows.map((row) => (
                  <tr
                    key={row.monthKey}
                    className={row.isFuture ? 'bg-[#F8F6EF]/40 text-[#8C96A3]' : ''}
                  >
                    <td className="px-3 py-2 font-medium text-[#172E47] whitespace-nowrap">
                      {row.monthLabel}
                      {row.isFuture && (
                        <span className="ml-1.5 text-[10px] text-[#8C96A3]">(Upcoming)</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">
                      {row.isFuture ? '—' : formatINR(row.openingBalance, true)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums text-[#166534]">
                      {row.deposits > 0 ? `+${formatINR(row.deposits, true)}` : '—'}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums text-[#991B1B]">
                      {row.withdrawals > 0 ? `−${formatINR(row.withdrawals, true)}` : '—'}
                    </td>
                    <td className="px-3 py-2 text-right font-mono font-semibold text-[#172E47] tabular-nums">
                      {row.isFuture ? '—' : formatINR(row.closingBalance, true)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-[#F4EBD7]/70 border-t-2 border-[#D8C7A0] font-semibold text-[#172E47]">
                  <td colSpan={4} className="px-3 py-2.5 text-right">
                    Total of 12 Monthly Closing Balances (Yearly Cumulative):
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-sm tabular-nums">
                    {formatINR(summary.totalMonthlyClosingBalances, true)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Interest Formula & Result Card */}
          <div className="bg-[#F8F6EF] border border-[#E2DAC6] rounded p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="font-semibold text-[#172E47] flex items-center gap-1.5">
                <Calculator className="w-4 h-4 text-[#B99A55]" />
                Handwritten Register Interest Formula
              </p>
              <p className="text-[11px] text-[#5C6B7C] font-mono">
                ({formatINR(summary.totalMonthlyClosingBalances, true)} ×{' '}
                {summary.annualInterestRate} ÷ 100 ÷ 365) × 12
              </p>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-[11px] text-[#5C6B7C]">Calculated Annual Interest</p>
              <p className="font-serif-heading text-2xl font-bold text-[#166534] tabular-nums">
                {formatINR(summary.calculatedInterest, true)}
              </p>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
};
