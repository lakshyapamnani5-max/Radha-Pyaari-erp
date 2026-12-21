import React, { useState } from 'react';
import {
  ChevronLeft,
  Copy,
  BookOpen,
  FileText,
  Info,
  MoreHorizontal,
  ArrowDown,
  ArrowUp,
  Download,
  Calculator,
} from 'lucide-react';
import { SavingsRegisterModal } from '../common/SavingsRegisterModal';
import { Member, SavingsAccount, TransactionRecord } from '../../types';
import { exportToCSV, formatDate, formatDateTime, formatINR } from '../../services/format';
import { useApp } from '../../context/AppContext';
import { PrintPayload } from '../common/PrintModal';
import { Modal } from '../common/Modal';
import { StatusText } from '../common/StatusText';
import { EmptyState } from '../common/EmptyState';
import { CardLotusWatermark, PiggyBankGoldIcon } from './MobileIllustrations';

interface MobileAccountsProps {
  member: Member;
  savings: SavingsAccount[];
  transactions: TransactionRecord[];
  onBack: () => void;
  onPrint: (doc: PrintPayload) => void;
}

export const MobileAccounts: React.FC<MobileAccountsProps> = ({
  member,
  savings,
  transactions,
  onBack,
  onPrint,
}) => {
  const { notify } = useApp();
  const [activeId, setActiveId] = useState(savings[0]?.id ?? '');
  const [showAll, setShowAll] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [registerOpen, setRegisterOpen] = useState(false);

  const selected = savings.find((a) => a.id === activeId) ?? savings[0];

  if (savings.length === 0) {
    return (
      <div className="px-4 pt-3 space-y-4">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="w-10 h-10 flex items-center justify-center rounded-xl text-[#112C48] hover:bg-[#F2EAD8]"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <h1 className="font-serif-heading text-[20px] font-bold text-[#112C48]">
            Savings Account
          </h1>
          <div className="w-10" />
        </div>
        <EmptyState
          title="No Savings Accounts Linked"
          description="Visit the Radha Pyaari branch to open a savings account under your Member ID."
        />
      </div>
    );
  }

  const accTxns = transactions.filter((t) => t.accountNumber === selected.accountNumber);
  const visibleTxns = showAll ? accTxns : accTxns.slice(0, 6);

  const copyAcc = () => {
    navigator.clipboard?.writeText(selected.accountNumber).catch(() => {});
    notify(`Copied ${selected.accountNumber}`);
  };

  const openStatement = () => {
    onPrint({
      title: 'Savings Account Statement',
      referenceNo: selected.accountNumber,
      subtitle: `${member.fullName} (${member.id}) · Status: ${selected.status}`,
      amountHighlight: { label: 'Available Balance', value: formatINR(selected.balance, true) },
      table: {
        headers: ['Date', 'Ref', 'Particulars', 'Amount', 'Balance'],
        rows: accTxns.map((t) => ({
          cells: [
            formatDate(t.dateTime),
            t.referenceNo,
            t.type,
            `${t.direction === 'credit' ? '+' : '-'}${formatINR(t.amount)}`,
            formatINR(t.balanceAfter ?? 0),
          ],
          rightAlign: [3, 4],
        })),
      },
      onExportCSV: () => {
        exportToCSV(
          `${selected.accountNumber}_statement.csv`,
          ['Date', 'Reference', 'Type', 'Direction', 'Amount', 'Balance'],
          accTxns.map((t) => [
            formatDateTime(t.dateTime),
            t.referenceNo,
            t.type,
            t.direction,
            t.amount,
            t.balanceAfter ?? '',
          ])
        );
      },
    });
  };

  return (
    <div className="px-4 pt-3 pb-4 space-y-4">
      {/* Header matching Reference Screen 4 */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to home"
          className="w-10 h-10 flex items-center justify-center rounded-xl text-[#112C48] hover:bg-[#F2EAD8]"
        >
          <ChevronLeft className="w-6 h-6" strokeWidth={2} />
        </button>
        <h1 className="font-serif-heading text-[20px] font-bold text-[#112C48]">
          Savings Account
        </h1>
        <div className="w-10" />
      </div>

      {/* Navy Hero Card */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#204569] via-[#133252] to-[#0D233A] p-5 text-white shadow-[0_10px_24px_rgba(17,44,72,0.22)]">
        <CardLotusWatermark className="absolute -right-2 -bottom-2 w-32 h-24 pointer-events-none" />
        <div className="relative z-10 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[14px] font-medium text-white/95">Savings Account</p>
            <div className="flex items-center gap-2 mt-1">
              <p className="text-[12px] text-[#D3DCE6] font-mono truncate">
                A/c No. {selected.accountNumber}
              </p>
              <button
                type="button"
                onClick={copyAcc}
                aria-label="Copy account number"
                className="text-[#E0C178] hover:text-white shrink-0"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-[30px] font-bold tracking-tight tabular-nums leading-tight mt-3">
              {formatINR(selected.balance, true)}
            </p>
            {(selected.lienRemaining ?? selected.lienAmount ?? 0) > 0 && (
              <p className="text-[11px] text-[#F5D791] mt-1 font-mono">
                Lien: {formatINR(selected.lienRemaining ?? selected.lienAmount ?? 0)} left
                {(selected.lienPaidAmount ?? 0) > 0 ? ` (of ${formatINR(selected.lienAmount ?? 0)})` : ''}{' '}
                ({selected.lienInterestRate ?? 18}%/mo) · Avail:{' '}
                {formatINR(Math.max(0, selected.balance - (selected.lienRemaining ?? selected.lienAmount ?? 0)))}
              </p>
            )}
          </div>
          <PiggyBankGoldIcon className="w-[74px] h-[68px] shrink-0" />
        </div>
      </div>

      {/* 4-Tile Action Strip matching Reference Screen 4 */}
      <div className="grid grid-cols-4 gap-2.5">
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="bg-white border border-[#EAE2D0] hover:border-[#C49A45] rounded-2xl py-3 px-1.5 flex flex-col items-center justify-center gap-1.5 shadow-[0_2px_8px_rgba(17,44,72,0.04)]"
        >
          <BookOpen className="w-5 h-5 text-[#B58E3C]" strokeWidth={1.8} />
          <span className="text-[11px] font-semibold text-[#112C48] whitespace-nowrap">
            Passbook
          </span>
        </button>

        <button
          type="button"
          onClick={openStatement}
          className="bg-white border border-[#EAE2D0] hover:border-[#C49A45] rounded-2xl py-3 px-1.5 flex flex-col items-center justify-center gap-1.5 shadow-[0_2px_8px_rgba(17,44,72,0.04)]"
        >
          <FileText className="w-5 h-5 text-[#B58E3C]" strokeWidth={1.8} />
          <span className="text-[11px] font-semibold text-[#112C48] whitespace-nowrap">
            Statement
          </span>
        </button>

        <button
          type="button"
          onClick={() => setDetailsOpen(true)}
          className="bg-white border border-[#EAE2D0] hover:border-[#C49A45] rounded-2xl py-3 px-1.5 flex flex-col items-center justify-center gap-1.5 shadow-[0_2px_8px_rgba(17,44,72,0.04)]"
        >
          <Info className="w-5 h-5 text-[#B58E3C]" strokeWidth={1.8} />
          <span className="text-[11px] font-semibold text-[#112C48] whitespace-nowrap">
            A/c Details
          </span>
        </button>

        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          className="bg-white border border-[#EAE2D0] hover:border-[#C49A45] rounded-2xl py-3 px-1.5 flex flex-col items-center justify-center gap-1.5 shadow-[0_2px_8px_rgba(17,44,72,0.04)]"
        >
          <MoreHorizontal className="w-5 h-5 text-[#B58E3C]" strokeWidth={2.2} />
          <span className="text-[11px] font-semibold text-[#112C48] whitespace-nowrap">More</span>
        </button>
      </div>

      {/* Recent Transactions matching Reference Screen 4 */}
      <div className="pt-1 space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="font-serif-heading text-[18px] font-bold text-[#112C48]">
            Recent Transactions
          </h2>
          {accTxns.length > 0 && (
            <button
              type="button"
              onClick={() => setShowAll((p) => !p)}
              className="text-[12.5px] font-semibold text-[#A88235] hover:text-[#112C48]"
            >
              {showAll ? 'Show Less' : 'View All'}
            </button>
          )}
        </div>

        {visibleTxns.length === 0 ? (
          <div className="bg-white border border-[#EAE2D0] rounded-2xl p-6 text-center text-xs text-[#5C6B7C]">
            No transactions recorded for this savings account yet.
          </div>
        ) : (
          <div className="space-y-2.5">
            {visibleTxns.map((t) => {
              const isCredit = t.direction === 'credit';
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() =>
                    onPrint({
                      title: 'Transaction Receipt',
                      referenceNo: t.referenceNo,
                      issuedAt: t.dateTime,
                      amountHighlight: {
                        label: `${t.type} (${isCredit ? 'Credit' : 'Debit'})`,
                        value: formatINR(t.amount),
                      },
                      rows: [
                        { label: 'Reference No.', value: t.referenceNo, mono: true, emphasis: true },
                        { label: 'Account No.', value: t.accountNumber, mono: true },
                        { label: 'Member Name', value: member.fullName },
                        { label: 'Balance After', value: formatINR(t.balanceAfter ?? 0), mono: true },
                        { label: 'Remarks', value: t.remarks ?? '—' },
                      ],
                    })
                  }
                  className="w-full bg-white border border-[#EAE2D0] hover:border-[#C49A45] rounded-2xl px-3.5 py-3 flex items-center justify-between gap-3 shadow-[0_2px_6px_rgba(17,44,72,0.03)] text-left transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                        isCredit ? 'bg-[#E2F4E9]' : 'bg-[#FDE8E8]'
                      }`}
                    >
                      {isCredit ? (
                        <ArrowDown className="w-4 h-4 text-[#16A34A]" strokeWidth={2.4} />
                      ) : (
                        <ArrowUp className="w-4 h-4 text-[#DC2626]" strokeWidth={2.4} />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-semibold text-[#112C48] truncate">
                        {t.type}
                      </p>
                      <p className="text-[11px] text-[#5C6B7C] truncate">
                        {formatDateTime(t.dateTime)}
                      </p>
                    </div>
                  </div>
                  <p
                    className={`font-mono text-[13.5px] font-bold tabular-nums whitespace-nowrap ${
                      isCredit ? 'text-[#16A34A]' : 'text-[#DC2626]'
                    }`}
                  >
                    {isCredit ? '+ ' : '- '}
                    {formatINR(t.amount)}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* A/c Details Modal */}
      <Modal
        open={detailsOpen}
        onClose={() => setDetailsOpen(false)}
        title="Savings Account Details"
        subtitle={selected.accountNumber}
        size="sm"
      >
        <div className="space-y-3 text-xs">
          <div className="flex justify-between py-1.5 border-b border-[#EFECE4]">
            <span className="text-[#5C6B7C]">Account Number</span>
            <span className="font-mono font-semibold text-[#112C48]">{selected.accountNumber}</span>
          </div>
          <div className="flex justify-between py-1.5 border-b border-[#EFECE4]">
            <span className="text-[#5C6B7C]">Account Holder</span>
            <span className="font-medium text-[#112C48]">{member.fullName}</span>
          </div>
          <div className="flex justify-between py-1.5 border-b border-[#EFECE4]">
            <span className="text-[#5C6B7C]">Status</span>
            <StatusText status={selected.status} />
          </div>
          <div className="flex justify-between py-1.5 border-b border-[#EFECE4]">
            <span className="text-[#5C6B7C]">Opening Date</span>
            <span className="text-[#112C48]">{formatDate(selected.openingDate)}</span>
          </div>
          {(selected.lienAmount ?? 0) > 0 && (
            <>
              <div className="flex justify-between py-1.5 border-b border-[#EFECE4]">
                <span className="text-[#5C6B7C]">Lien Taken</span>
                <span className="font-mono font-semibold text-[#112C48]">
                  {formatINR(selected.lienAmount ?? 0, true)} ({selected.lienInterestRate ?? 18}%/mo)
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#EFECE4]">
                <span className="text-[#5C6B7C]">Lien Paid / Interest Paid</span>
                <span className="font-mono font-semibold text-[#166534]">
                  {formatINR(selected.lienPaidAmount ?? 0, true)} / {formatINR(selected.lienInterestPaid ?? 0, true)}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#EFECE4]">
                <span className="text-[#5C6B7C]">Remaining Lien</span>
                <span className="font-mono font-semibold text-[#991B1B]">
                  {formatINR(selected.lienRemaining ?? selected.lienAmount ?? 0, true)}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#EFECE4]">
                <span className="text-[#5C6B7C]">Available Balance</span>
                <span className="font-mono font-semibold text-[#166534]">
                  {formatINR(Math.max(0, selected.balance - (selected.lienRemaining ?? selected.lienAmount ?? 0)), true)}
                </span>
              </div>
            </>
          )}
          <div className="flex justify-between py-1.5 border-b border-[#EFECE4]">
            <span className="text-[#5C6B7C]">Interest Rate (Demo)</span>
            <span className="text-[#112C48]">{selected.interestRate}% p.a.</span>
          </div>
          <div className="flex justify-between py-1.5">
            <span className="text-[#5C6B7C]">Nominee</span>
            <span className="text-[#112C48]">
              {member.nominee.fullName} ({member.nominee.relationship})
            </span>
          </div>
        </div>
      </Modal>

      {/* More Actions Modal */}
      <Modal
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title="Account Options"
        size="sm"
      >
        <div className="space-y-2 text-xs">
          <button
            type="button"
            onClick={() => {
              setMoreOpen(false);
              setRegisterOpen(true);
            }}
            className="w-full flex items-center gap-2.5 px-4 py-3 bg-[#FAF6ED] border border-[#E5DCC7] rounded-xl font-medium text-[#112C48]"
          >
            <Calculator className="w-4 h-4 text-[#B58E3C]" />
            Monthly Register & Interest
          </button>
          <button
            type="button"
            onClick={() => {
              exportToCSV(
                `${selected.accountNumber}_statement.csv`,
                ['Date', 'Ref', 'Type', 'Direction', 'Amount', 'Balance'],
                accTxns.map((t) => [
                  formatDateTime(t.dateTime),
                  t.referenceNo,
                  t.type,
                  t.direction,
                  t.amount,
                  t.balanceAfter ?? '',
                ])
              );
              setMoreOpen(false);
            }}
            className="w-full flex items-center gap-2.5 px-4 py-3 bg-[#FAF6ED] border border-[#E5DCC7] rounded-xl font-medium text-[#112C48]"
          >
            <Download className="w-4 h-4 text-[#B58E3C]" />
            Download CSV Statement
          </button>
          <button
            type="button"
            onClick={() => {
              copyAcc();
              setMoreOpen(false);
            }}
            className="w-full flex items-center gap-2.5 px-4 py-3 bg-white border border-[#E5DCC7] rounded-xl font-medium text-[#112C48]"
          >
            <Copy className="w-4 h-4 text-[#B58E3C]" />
            Copy Account Number
          </button>
          {savings.length > 1 && (
            <div className="pt-2 border-t border-[#EFECE4]">
              <p className="text-[11px] font-medium text-[#5C6B7C] mb-2">Switch Savings Account</p>
              <div className="space-y-1.5">
                {savings.map((acc) => (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => {
                      setActiveId(acc.id);
                      setMoreOpen(false);
                    }}
                    className={`w-full px-3 py-2.5 rounded-xl border text-left font-mono ${
                      acc.id === selected.id
                        ? 'bg-[#112C48] text-white border-[#112C48]'
                        : 'bg-white text-[#112C48] border-[#E5DCC7]'
                    }`}
                  >
                    {acc.accountNumber} · {formatINR(acc.balance)}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </Modal>

      <SavingsRegisterModal
        account={registerOpen ? selected : null}
        onClose={() => setRegisterOpen(false)}
      />
    </div>
  );
};
