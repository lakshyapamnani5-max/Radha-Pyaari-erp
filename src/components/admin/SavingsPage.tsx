import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Plus,
  ArrowDownLeft,
  ArrowUpRight,
  BookOpen,
  Printer,
  Lock,
  Unlock,
  XCircle,
  CheckCircle2,
  Calculator,
  Shield,
  IndianRupee,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useScopedDb } from '../../hooks/useScopedDb';
import { SavingsRegisterModal } from '../common/SavingsRegisterModal';
import { AccountStatus, PaymentMode, SavingsAccount, UserRole } from '../../types';
import { PaymentModeSelector } from '../common/PaymentModeSelector';
import {
  exportToCSV,
  formatAddress,
  formatDate,
  formatDateTime,
  formatINR,
  maskAadhaar,
  maskPAN,
  todayISO,
} from '../../services/format';
import { nextAccountNumber } from '../../services/storage';
import { MemberAvatar, StatusText } from '../common/StatusText';
import { Modal } from '../common/Modal';
import { PrintModal, PrintPayload } from '../common/PrintModal';
import { EmptyState } from '../common/EmptyState';

interface SavingsPageProps {
  mode: 'all' | 'open';
  preselectedMemberId?: string;
  onModeChange: (mode: 'all' | 'open') => void;
}

export const SavingsPage: React.FC<SavingsPageProps> = ({
  mode,
  preselectedMemberId,
  onModeChange,
}) => {
  const {
    session,
    openSavingsAccount,
    savingsDeposit,
    savingsWithdraw,
    updateSavingsStatus,
    updateSavingsLien,
    recordSavingsLienPayment,
    notify,
  } = useApp();
  const db = useScopedDb();
  const isStaff = session?.role === UserRole.Staff;

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Open Account Form state
  const [selectedMemberId, setSelectedMemberId] = useState(
    preselectedMemberId || db.members[0]?.id || ''
  );

  useEffect(() => {
    if (preselectedMemberId) {
      setSelectedMemberId(preselectedMemberId);
    } else if (!selectedMemberId && db.members.length > 0) {
      setSelectedMemberId(db.members[0].id);
    } else if (selectedMemberId && !db.members.some((m) => m.id === selectedMemberId)) {
      setSelectedMemberId(db.members[0]?.id || '');
    }
  }, [preselectedMemberId, db.members, selectedMemberId]);
  const [openingDate, setOpeningDate] = useState(todayISO());
  const [initialDeposit, setInitialDeposit] = useState('5000');
  const [accountStatus, setAccountStatus] = useState<AccountStatus>(AccountStatus.Active);
  const [remarks, setRemarks] = useState('');
  const [reviewOpen, setReviewOpen] = useState(false);

  // Action modals
  const [txnModal, setTxnModal] = useState<{
    type: 'deposit' | 'withdraw';
    account: SavingsAccount;
  } | null>(null);
  const [txnAmount, setTxnAmount] = useState('');
  const [txnDate, setTxnDate] = useState(todayISO());
  const [txnRemarks, setTxnRemarks] = useState('');
  const [txnPaymentMode, setTxnPaymentMode] = useState<PaymentMode>('Cash');
  const [openPaymentMode, setOpenPaymentMode] = useState<PaymentMode>('Cash');
  const [lienPayMode, setLienPayMode] = useState<PaymentMode>('Cash');
  const [lienPayDate, setLienPayDate] = useState(todayISO());
  const [passbookAcc, setPassbookAcc] = useState<SavingsAccount | null>(null);
  const [registerAcc, setRegisterAcc] = useState<SavingsAccount | null>(null);
  const [lienAcc, setLienAcc] = useState<SavingsAccount | null>(null);
  const [lienAmountInput, setLienAmountInput] = useState('');
  const [lienRemarksInput, setLienRemarksInput] = useState('');
  const [lienPayAcc, setLienPayAcc] = useState<SavingsAccount | null>(null);
  const [lienPayPrincipal, setLienPayPrincipal] = useState('');
  const [lienPayInterest, setLienPayInterest] = useState('');
  const [lienPayRemarks, setLienPayRemarks] = useState('');
  const [printDoc, setPrintDoc] = useState<PrintPayload | null>(null);

  const openLienModal = (acc: SavingsAccount) => {
    setLienAcc(acc);
    setLienAmountInput(String(acc.lienRemaining ?? acc.lienAmount ?? 0));
    setLienRemarksInput(acc.lienRemarks ?? '');
  };

  const openLienPayModal = (acc: SavingsAccount) => {
    const remaining = acc.lienRemaining ?? acc.lienAmount ?? 0;
    const rate = acc.lienInterestRate ?? db.settings.savingsLienInterestRate ?? 18;
    const suggestedInterest = Math.round(((remaining * rate) / 100) * 100) / 100;
    setLienPayAcc(acc);
    setLienPayPrincipal(String(remaining));
    setLienPayInterest(String(suggestedInterest));
    setLienPayRemarks('');
    setLienPayMode('Cash');
    setLienPayDate(todayISO());
  };

  const handleLienPaySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lienPayAcc) return;
    const principalPaid = Number(lienPayPrincipal) || 0;
    const interestPaid = Number(lienPayInterest) || 0;
    const res = recordSavingsLienPayment({
      accountId: lienPayAcc.id,
      principalPaid,
      interestPaid,
      remarks: lienPayRemarks.trim(),
      paymentMode: lienPayMode,
      date: lienPayDate,
    });
    if (!res.ok) {
      notify(res.error || 'Could not record lien payment.', 'error');
      return;
    }
    if (res.txn) {
      setPrintDoc({
        title: 'Savings Lien Repayment Receipt',
        referenceNo: res.txn.referenceNo,
        amountHighlight: {
          label: 'Total Amount Received (Principal + Interest)',
          value: formatINR(res.txn.amount, true),
        },
        rows: [
          { label: 'Account Number', value: res.txn.accountNumber, mono: true, emphasis: true },
          { label: 'Member Name', value: res.txn.memberName },
          { label: 'Member ID', value: res.txn.memberId, mono: true },
          { label: 'Lien Principal Paid', value: formatINR(res.txn.lienPrincipalPaid ?? 0, true), mono: true },
          { label: 'Lien Interest Paid', value: formatINR(res.txn.lienInterestPaid ?? 0, true), mono: true },
          { label: 'Remaining Lien Balance', value: formatINR(res.txn.lienRemainingAfter ?? 0, true), mono: true, emphasis: true },
          { label: 'Payment Mode', value: res.txn.paymentMode ?? 'Cash' },
          { label: 'Processed By', value: res.txn.processedBy },
        ],
      });
    }
    setLienPayAcc(null);
  };

  const handleLienSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lienAcc) return;
    const res = updateSavingsLien(lienAcc.id, Number(lienAmountInput) || 0, lienRemarksInput);
    if (!res.ok) {
      notify(res.error || 'Could not update lien.', 'error');
      return;
    }
    setLienAcc(null);
  };

  const selectedMember = db.members.find((m) => m.id === selectedMemberId);
  const previewAccountNumber = nextAccountNumber(db, 'savings').accountNumber;

  const filteredAccounts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return db.savingsAccounts.filter((acc) => {
      if (statusFilter !== 'ALL' && acc.status !== statusFilter) return false;
      const m = db.members.find((mem) => mem.id === acc.memberId);
      if (!q) return true;
      return (
        acc.accountNumber.toLowerCase().includes(q) ||
        acc.memberId.toLowerCase().includes(q) ||
        (m?.fullName.toLowerCase().includes(q) ?? false)
      );
    });
  }, [db.savingsAccounts, db.members, query, statusFilter]);

  const handleConfirmOpen = () => {
    if (!selectedMember) return;
    const { account, transaction } = openSavingsAccount({
      memberId: selectedMember.id,
      openingDate,
      initialDeposit: Number(initialDeposit) || 0,
      status: accountStatus,
      remarks: remarks.trim() || undefined,
      paymentMode: openPaymentMode,
    });
    setReviewOpen(false);
    notify(`Savings Account ${account.accountNumber} opened.`);
    setPrintDoc({
      title: 'Savings Account Opening Receipt',
      referenceNo: account.accountNumber,
      amountHighlight: {
        label: 'Initial Deposit Received',
        value: formatINR(account.balance),
      },
      rows: [
        { label: 'Account Number', value: account.accountNumber, mono: true, emphasis: true },
        { label: 'Member ID', value: selectedMember.id, mono: true },
        { label: 'Account Holder', value: selectedMember.fullName, emphasis: true },
        { label: 'Mobile', value: selectedMember.mobile, mono: true },
        { label: 'Opening Date', value: formatDate(account.openingDate) },
        { label: 'Interest Rate (Illustrative)', value: `${account.interestRate}% p.a.` },
        { label: 'Nominee', value: `${selectedMember.nominee.fullName} (${selectedMember.nominee.relationship})` },
        { label: 'Transaction Ref', value: transaction?.referenceNo ?? 'No initial deposit', mono: true },
      ],
    });
    onModeChange('all');
  };

  const handleMoneyAction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!txnModal) return;
    const amt = Number(txnAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      notify('Enter a valid amount greater than zero.', 'error');
      return;
    }
    if (txnModal.type === 'deposit') {
      const txn = savingsDeposit(
        txnModal.account.id,
        amt,
        txnRemarks.trim(),
        txnPaymentMode,
        txnDate
      );
      if (txn) {
        notify(`Deposited ${formatINR(amt)} to ${txnModal.account.accountNumber}.`);
        setPrintDoc({
          title: 'Savings Deposit Receipt',
          referenceNo: txn.referenceNo,
          amountHighlight: { label: 'Amount Deposited', value: formatINR(txn.amount) },
          rows: [
            { label: 'Account Number', value: txn.accountNumber, mono: true, emphasis: true },
            { label: 'Member Name', value: txn.memberName },
            { label: 'Member ID', value: txn.memberId, mono: true },
            { label: 'Payment Mode', value: txn.paymentMode ?? 'Cash' },
            { label: 'Updated Balance', value: formatINR(txn.balanceAfter ?? 0), mono: true, emphasis: true },
            { label: 'Remarks', value: txn.remarks ?? '—' },
            { label: 'Processed By', value: txn.processedBy },
          ],
        });
      }
    } else {
      const res = savingsWithdraw(txnModal.account.id, amt, txnRemarks.trim(), txnDate);
      if (!res.ok) {
        notify(res.error || 'Withdrawal failed.', 'error');
        return;
      }
      if (res.txn) {
        notify(`Withdrew ${formatINR(amt)} from ${txnModal.account.accountNumber}.`);
        setPrintDoc({
          title: 'Savings Withdrawal Receipt',
          referenceNo: res.txn.referenceNo,
          amountHighlight: { label: 'Amount Withdrawn', value: formatINR(res.txn.amount) },
          rows: [
            { label: 'Account Number', value: res.txn.accountNumber, mono: true, emphasis: true },
            { label: 'Member Name', value: res.txn.memberName },
            { label: 'Member ID', value: res.txn.memberId, mono: true },
            { label: 'Updated Balance', value: formatINR(res.txn.balanceAfter ?? 0), mono: true, emphasis: true },
            { label: 'Remarks', value: res.txn.remarks ?? '—' },
            { label: 'Processed By', value: res.txn.processedBy },
          ],
        });
      }
    }
    setTxnModal(null);
    setTxnAmount('');
    setTxnRemarks('');
  };

  const openStatement = (acc: SavingsAccount) => {
    const member = db.members.find((m) => m.id === acc.memberId);
    const txns = db.transactions.filter((t) => t.accountNumber === acc.accountNumber);
    setPrintDoc({
      title: 'Savings Account Statement',
      referenceNo: acc.accountNumber,
      subtitle: `${member?.fullName ?? acc.memberId} (${acc.memberId}) · Status: ${acc.status}`,
      amountHighlight: { label: 'Available Balance', value: formatINR(acc.balance) },
      table: {
        headers: ['Date', 'Reference', 'Type', 'Remarks', 'Amount', 'Balance'],
        rows: txns.map((t) => ({
          cells: [
            formatDate(t.dateTime),
            t.referenceNo,
            t.type,
            t.remarks ?? '—',
            `${t.direction === 'credit' ? '+' : '-'}${formatINR(t.amount)}`,
            formatINR(t.balanceAfter ?? 0),
          ],
          rightAlign: [4, 5],
        })),
      },
      onExportCSV: () => {
        exportToCSV(
          `${acc.accountNumber}_statement.csv`,
          ['Date', 'Reference', 'Type', 'Direction', 'Amount', 'Balance After', 'Status', 'Remarks'],
          txns.map((t) => [
            formatDateTime(t.dateTime),
            t.referenceNo,
            t.type,
            t.direction,
            t.amount,
            t.balanceAfter ?? '',
            t.status,
            t.remarks ?? '',
          ])
        );
      },
    });
  };

  if (mode === 'open') {
    return (
      <div className="max-w-4xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif-heading text-xl font-semibold text-[#172E47]">
              Open Savings Account
            </h2>
            <p className="text-xs text-[#5C6B7C]">
              Select an existing member to auto-populate KYC & nominee details
            </p>
          </div>
          <button
            type="button"
            onClick={() => onModeChange('all')}
            className="px-4 py-2 text-xs font-medium text-[#172E47] bg-white border border-[#DED8C9] rounded hover:bg-[#F8F6EF]"
          >
            View All Accounts
          </button>
        </div>

        <div className="bg-white border border-[#E2DAC6] rounded-md p-5 space-y-5 text-xs">
          <div>
            <label className="block font-medium text-[#172E47] mb-1.5">
              Select Existing Member *
            </label>
            <select
              value={selectedMemberId}
              disabled={db.members.length === 0}
              onChange={(e) => setSelectedMemberId(e.target.value)}
              className="w-full px-3 py-2.5 text-sm bg-white border border-[#D8D1C0] rounded text-[#172E47] disabled:bg-[#F8F6EF] disabled:text-[#5C6B7C]"
            >
              {db.members.length === 0 ? (
                <option value="">No registered members yet — add a member first</option>
              ) : (
                db.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id} — {m.fullName} ({m.mobile})
                  </option>
                ))
              )}
            </select>
            {db.members.length === 0 && (
              <p className="text-[11px] text-[#991B1B] mt-1">
                Register a member in Members → Add Member before opening a savings account.
              </p>
            )}
          </div>

          {selectedMember && (
            <div className="p-4 bg-[#F8F6EF] border border-[#E2DAC6] rounded grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="sm:col-span-2 lg:col-span-3 flex items-center gap-3 pb-3 border-b border-[#E2DAC6]">
                <MemberAvatar
                  name={selectedMember.fullName}
                  color={selectedMember.avatarColor}
                  size="md"
                />
                <div>
                  <p className="font-serif-heading text-base font-semibold text-[#172E47]">
                    {selectedMember.fullName}
                  </p>
                  <p className="font-mono text-[#5C6B7C]">
                    {selectedMember.id} · {selectedMember.mobile}
                  </p>
                </div>
              </div>
              <div>
                <p className="text-[#5C6B7C]">Address</p>
                <p className="text-[#172E47] mt-0.5">{formatAddress(selectedMember)}</p>
              </div>
              <div>
                <p className="text-[#5C6B7C]">KYC References (Masked)</p>
                <p className="font-mono text-[#172E47] mt-0.5">
                  Aadhaar: {maskAadhaar(selectedMember.aadhaarNumber)}
                  <br />
                  PAN: {maskPAN(selectedMember.panNumber)}
                </p>
              </div>
              <div>
                <p className="text-[#5C6B7C]">Nominee</p>
                <p className="text-[#172E47] mt-0.5">
                  {selectedMember.nominee.fullName} ({selectedMember.nominee.relationship})
                  <br />
                  <span className="font-mono">{selectedMember.nominee.mobile}</span>
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#EFECE4]">
            <div>
              <label className="block font-medium text-[#172E47] mb-1">
                Account Number (Auto-generated)
              </label>
              <input
                type="text"
                readOnly
                value={previewAccountNumber}
                className="w-full px-3 py-2 bg-[#F8F6EF] border border-[#E2DAC6] rounded font-mono font-semibold text-[#8C6D2E]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Opening Date</label>
              <input
                type="date"
                value={openingDate}
                onChange={(e) => setOpeningDate(e.target.value)}
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">
                Initial Deposit Amount (INR)
              </label>
              <input
                type="number"
                min={0}
                value={initialDeposit}
                onChange={(e) => setInitialDeposit(e.target.value)}
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded font-mono text-[#172E47] tabular-nums"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Initial Account Status</label>
              <select
                value={accountStatus}
                onChange={(e) => setAccountStatus(e.target.value as AccountStatus)}
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47] bg-white"
              >
                <option value={AccountStatus.Active}>Active</option>
                <option value={AccountStatus.Frozen}>Frozen</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <PaymentModeSelector
                value={openPaymentMode}
                onChange={setOpenPaymentMode}
                label="Initial Deposit Payment Mode"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium text-[#172E47] mb-1">Remarks</label>
              <input
                type="text"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Optional account remarks"
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => onModeChange('all')}
              className="px-4 py-2 border border-[#DED8C9] rounded text-[#172E47]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!selectedMember}
              onClick={() => setReviewOpen(true)}
              className="px-5 py-2 bg-[#172E47] text-white font-medium rounded hover:bg-[#1E3A5A] disabled:opacity-50"
            >
              Review & Confirm Opening
            </button>
          </div>
        </div>

        {/* Review & Confirmation Modal */}
        <Modal
          open={reviewOpen}
          onClose={() => setReviewOpen(false)}
          title="Confirm Savings Account Opening"
          size="md"
          footer={
            <>
              <button
                type="button"
                onClick={() => setReviewOpen(false)}
                className="px-4 py-2 text-xs border border-[#DED8C9] rounded text-[#172E47]"
              >
                Edit Details
              </button>
              <button
                type="button"
                onClick={handleConfirmOpen}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-medium text-white bg-[#172E47] hover:bg-[#1E3A5A] rounded"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Open Account & Issue Receipt
              </button>
            </>
          }
        >
          {selectedMember && (
            <div className="space-y-3 text-xs">
              <p className="text-[#5C6B7C]">
                Please review the application summary before creating the savings account:
              </p>
              <div className="bg-[#F8F6EF] border border-[#E2DAC6] rounded p-4 space-y-2">
                <div className="flex justify-between">
                  <span className="text-[#5C6B7C]">Member</span>
                  <span className="font-medium text-[#172E47]">
                    {selectedMember.fullName} ({selectedMember.id})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5C6B7C]">Account Number</span>
                  <span className="font-mono font-semibold text-[#8C6D2E]">
                    {previewAccountNumber}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5C6B7C]">Opening Date</span>
                  <span>{formatDate(openingDate)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5C6B7C]">Initial Deposit</span>
                  <span className="font-mono font-semibold text-[#172E47]">
                    {formatINR(Number(initialDeposit) || 0)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5C6B7C]">Illustrative Interest Rate</span>
                  <span>{db.settings.savingsInterestRate}% p.a.</span>
                </div>
              </div>
            </div>
          )}
        </Modal>

        {/* Savings Lien Modal */}
      <Modal
        open={!!lienAcc}
        onClose={() => setLienAcc(null)}
        title={`Manage Savings Lien · ${lienAcc?.accountNumber ?? ''}`}
        subtitle={
          lienAcc
            ? `Balance: ${formatINR(lienAcc.balance)} · Lien Interest Rate: ${
                db.settings.savingsLienInterestRate ?? 18
              }% per month`
            : ''
        }
        size="sm"
      >
        {lienAcc && (
          <form onSubmit={handleLienSubmit} className="space-y-4 text-xs">
            <div>
              <label className="block font-medium text-[#172E47] mb-1">
                Custom Lien Amount (INR) *
              </label>
              <input
                type="number"
                required
                min={0}
                max={lienAcc.balance}
                step="0.01"
                value={lienAmountInput}
                onChange={(e) => setLienAmountInput(e.target.value)}
                placeholder="Enter lien amount (0 to release)"
                className="w-full px-3 py-2.5 text-sm font-mono border border-[#D8D1C0] rounded text-[#172E47] tabular-nums"
              />
              <p className="text-[11px] text-[#5C6B7C] mt-1">
                Available for withdrawal after lien:{' '}
                <strong className="font-mono text-[#172E47]">
                  {formatINR(Math.max(0, lienAcc.balance - (Number(lienAmountInput) || 0)), true)}
                </strong>
              </p>
            </div>

            <div className="p-3 bg-[#F8F6EF] border border-[#E2DAC6] rounded flex items-center justify-between">
              <span className="text-[#5C6B7C]">
                Monthly Lien Interest ({db.settings.savingsLienInterestRate ?? 18}% / mo)
              </span>
              <span className="font-mono font-semibold text-[#8C6D2E] tabular-nums">
                {formatINR(
                  ((Number(lienAmountInput) || 0) *
                    (db.settings.savingsLienInterestRate ?? 18)) /
                    100,
                  true
                )}
                /mo
              </span>
            </div>

            <div>
              <label className="block font-medium text-[#172E47] mb-1">Remarks</label>
              <input
                type="text"
                value={lienRemarksInput}
                onChange={(e) => setLienRemarksInput(e.target.value)}
                placeholder="e.g. Lien against advance / security hold"
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#EFECE4]">
              {(lienAcc.lienAmount ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    updateSavingsLien(lienAcc.id, 0);
                    setLienAcc(null);
                  }}
                  className="mr-auto px-3 py-2 text-[#991B1B] border border-[#DC2626]/40 hover:bg-[#FEF2F2] rounded"
                >
                  Release Lien
                </button>
              )}
              <button
                type="button"
                onClick={() => setLienAcc(null)}
                className="px-4 py-2 border border-[#DED8C9] rounded text-[#172E47]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-[#172E47] hover:bg-[#1E3A5A] text-white font-medium rounded"
              >
                Save Lien
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Collect Lien Payment Modal */}
      <Modal
        open={!!lienPayAcc}
        onClose={() => setLienPayAcc(null)}
        title={`Collect Lien Payment · ${lienPayAcc?.accountNumber ?? ''}`}
        subtitle={
          lienPayAcc
            ? `Lien Taken: ${formatINR(lienPayAcc.lienAmount ?? 0)} · Paid: ${formatINR(
                lienPayAcc.lienPaidAmount ?? 0
              )} · Remaining: ${formatINR(lienPayAcc.lienRemaining ?? lienPayAcc.lienAmount ?? 0)}`
            : ''
        }
        size="sm"
      >
        {lienPayAcc && (
          <form onSubmit={handleLienPaySubmit} className="space-y-4 text-xs">
            <div className="p-3 bg-[#F8F6EF] border border-[#E2DAC6] rounded grid grid-cols-3 gap-2 text-center">
              <div>
                <p className="text-[10.5px] text-[#5C6B7C]">Lien Taken</p>
                <p className="font-mono font-semibold text-[#172E47]">
                  {formatINR(lienPayAcc.lienAmount ?? 0)}
                </p>
              </div>
              <div>
                <p className="text-[10.5px] text-[#5C6B7C]">Paid So Far</p>
                <p className="font-mono font-semibold text-[#166534]">
                  {formatINR(lienPayAcc.lienPaidAmount ?? 0)}
                </p>
              </div>
              <div>
                <p className="text-[10.5px] text-[#5C6B7C]">Remaining</p>
                <p className="font-mono font-semibold text-[#991B1B]">
                  {formatINR(lienPayAcc.lienRemaining ?? lienPayAcc.lienAmount ?? 0)}
                </p>
              </div>
            </div>

            <div>
              <label className="block font-medium text-[#172E47] mb-1">
                Custom Principal Paid (INR) *
              </label>
              <input
                type="number"
                required
                min={0}
                max={lienPayAcc.lienRemaining ?? lienPayAcc.lienAmount ?? 0}
                step="0.01"
                value={lienPayPrincipal}
                onChange={(e) => setLienPayPrincipal(e.target.value)}
                placeholder="e.g. 3500"
                className="w-full px-3 py-2 text-sm font-mono border border-[#D8D1C0] rounded text-[#172E47] tabular-nums"
              />
            </div>

            <div>
              <label className="block font-medium text-[#172E47] mb-1">
                Interest Received (INR @ {lienPayAcc.lienInterestRate ?? db.settings.savingsLienInterestRate ?? 18}% / mo) *
              </label>
              <input
                type="number"
                required
                min={0}
                step="0.01"
                value={lienPayInterest}
                onChange={(e) => setLienPayInterest(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-[#D8D1C0] rounded text-[#172E47] tabular-nums"
              />
            </div>

            <div className="p-3 bg-[#F0FDF4] border border-[#BBF7D0] rounded space-y-1">
              <div className="flex justify-between font-semibold text-[#166534]">
                <span>Total Amount Received:</span>
                <span className="font-mono text-sm">
                  {formatINR(
                    (Number(lienPayPrincipal) || 0) + (Number(lienPayInterest) || 0),
                    true
                  )}
                </span>
              </div>
              <div className="flex justify-between text-[11px] text-[#5C6B7C]">
                <span>Remaining Lien After Payment:</span>
                <span className="font-mono font-semibold text-[#172E47]">
                  {formatINR(
                    Math.max(
                      0,
                      (lienPayAcc.lienRemaining ?? lienPayAcc.lienAmount ?? 0) -
                        (Number(lienPayPrincipal) || 0)
                    ),
                    true
                  )}
                </span>
              </div>
            </div>

            <PaymentModeSelector value={lienPayMode} onChange={setLienPayMode} />
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Collection Date</label>
              <input
                type="date"
                value={lienPayDate}
                onChange={(e) => setLienPayDate(e.target.value)}
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Remarks</label>
              <input
                type="text"
                value={lienPayRemarks}
                onChange={(e) => setLienPayRemarks(e.target.value)}
                placeholder="Optional payment note"
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#EFECE4]">
              <button
                type="button"
                onClick={() => setLienPayAcc(null)}
                className="px-4 py-2 border border-[#DED8C9] rounded text-[#172E47]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-[#166534] hover:bg-[#14532D] text-white font-medium rounded"
              >
                Record Lien Payment
              </button>
            </div>
          </form>
        )}
      </Modal>

      <SavingsRegisterModal
        account={registerAcc}
        onClose={() => setRegisterAcc(null)}
      />

      <PrintModal doc={printDoc} onClose={() => setPrintDoc(null)} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif-heading text-xl font-semibold text-[#172E47]">
            Savings Accounts
          </h2>
          <p className="text-xs text-[#5C6B7C] mt-0.5 tabular-nums">
            {isStaff ? (
              <>{db.savingsAccounts.length} assigned savings accounts</>
            ) : (
              <>
                Total corpus:{' '}
                <strong className="text-[#172E47]">
                  {formatINR(db.savingsAccounts.reduce((s, a) => s + a.balance, 0))}
                </strong>{' '}
                across {db.savingsAccounts.length} accounts · {db.settings.savingsInterestRate}% p.a.
                (illustrative)
              </>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onModeChange('open')}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#172E47] hover:bg-[#1E3A5A] rounded whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Open Savings Account
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#E2DAC6] rounded-md p-3.5 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#5C6B7C] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search account number, member ID, or name…"
            className="w-full pl-9 pr-3 py-2 text-xs bg-[#F8F6EF]/50 border border-[#D8D1C0] rounded text-[#172E47]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-xs bg-white border border-[#D8D1C0] rounded text-[#172E47]"
        >
          <option value="ALL">All Statuses</option>
          <option value={AccountStatus.Active}>Active</option>
          <option value={AccountStatus.Frozen}>Frozen</option>
          <option value={AccountStatus.ClosureRequested}>Closure Requested</option>
          <option value={AccountStatus.Closed}>Closed</option>
        </select>
      </div>

      {filteredAccounts.length === 0 ? (
        <EmptyState
          title="No savings accounts found"
          description="Open a savings account for any registered member."
          actionLabel="Open Savings Account"
          onAction={() => onModeChange('open')}
        />
      ) : (
        <div className="bg-white border border-[#E2DAC6] rounded-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8F6EF]/80 border-b border-[#E2DAC6] text-[11px] font-semibold text-[#5C6B7C]">
                  <th className="px-4 py-2.5">Account No.</th>
                  <th className="px-4 py-2.5">Member</th>
                  <th className="px-4 py-2.5">Opened</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Balance</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4] text-xs">
                {filteredAccounts.map((acc) => {
                  const member = db.members.find((m) => m.id === acc.memberId);
                  return (
                    <tr key={acc.id} className="hover:bg-[#F8F6EF]/50 transition-colors">
                      <td className="px-4 py-3 font-mono font-medium text-[#172E47] whitespace-nowrap">
                        {acc.accountNumber}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-medium text-[#172E47]">
                          {member?.fullName ?? acc.memberId}
                        </p>
                        <p className="text-[11px] font-mono text-[#5C6B7C]">{acc.memberId}</p>
                      </td>
                      <td className="px-4 py-3 text-[#5C6B7C] whitespace-nowrap">
                        {formatDate(acc.openingDate)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusText status={acc.status} />
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-[#172E47] tabular-nums whitespace-nowrap">
                        <div>{formatINR(acc.balance)}</div>
                        {(acc.lienRemaining ?? acc.lienAmount ?? 0) > 0 && (
                          <div className="text-[10.5px] font-normal text-[#991B1B]">
                            Lien: {formatINR(acc.lienRemaining ?? acc.lienAmount ?? 0)} left
                            {(acc.lienPaidAmount ?? 0) > 0
                              ? ` (of ${formatINR(acc.lienAmount ?? 0)})`
                              : ''}{' '}
                            · {acc.lienInterestRate ?? db.settings.savingsLienInterestRate ?? 18}%/mo
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={acc.status !== AccountStatus.Active}
                            onClick={() => setTxnModal({ type: 'deposit', account: acc })}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#166534] hover:bg-[#F8F6EF] rounded disabled:opacity-40"
                          >
                            <ArrowDownLeft className="w-3 h-3" />
                            Deposit
                          </button>
                          <button
                            type="button"
                            disabled={acc.status !== AccountStatus.Active}
                            onClick={() => setTxnModal({ type: 'withdraw', account: acc })}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#991B1B] hover:bg-[#F8F6EF] rounded disabled:opacity-40"
                          >
                            <ArrowUpRight className="w-3 h-3" />
                            Withdraw
                          </button>
                          <button
                            type="button"
                            onClick={() => openLienModal(acc)}
                            title="Manage Lien"
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#172E47] hover:bg-[#F8F6EF] rounded"
                          >
                            <Shield className="w-3 h-3 text-[#B99A55]" />
                            Lien
                          </button>
                          {(acc.lienRemaining ?? acc.lienAmount ?? 0) > 0 && (
                            <button
                              type="button"
                              onClick={() => openLienPayModal(acc)}
                              title="Collect Lien Payment (Custom Amount + Interest)"
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#166534] bg-[#F0FDF4] hover:bg-[#DCFCE7] rounded"
                            >
                              <IndianRupee className="w-3 h-3" />
                              Pay Lien
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setRegisterAcc(acc)}
                            title="Monthly Register & Interest"
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#8C6D2E] hover:bg-[#F8F6EF] rounded"
                          >
                            <Calculator className="w-3 h-3" />
                            Register
                          </button>
                          <button
                            type="button"
                            onClick={() => setPassbookAcc(acc)}
                            title="Passbook"
                            className="p-1.5 text-[#172E47] hover:bg-[#F8F6EF] rounded"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openStatement(acc)}
                            title="Statement / PDF"
                            className="p-1.5 text-[#8C6D2E] hover:bg-[#F8F6EF] rounded"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateSavingsStatus(
                                acc.id,
                                acc.status === AccountStatus.Frozen
                                  ? AccountStatus.Active
                                  : AccountStatus.Frozen
                              )
                            }
                            title={acc.status === AccountStatus.Frozen ? 'Unfreeze' : 'Freeze'}
                            className="p-1.5 text-[#5C6B7C] hover:text-[#172E47] hover:bg-[#F8F6EF] rounded"
                          >
                            {acc.status === AccountStatus.Frozen ? (
                              <Unlock className="w-3.5 h-3.5" />
                            ) : (
                              <Lock className="w-3.5 h-3.5" />
                            )}
                          </button>
                          {acc.status !== AccountStatus.ClosureRequested &&
                            acc.status !== AccountStatus.Closed && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateSavingsStatus(acc.id, AccountStatus.ClosureRequested)
                                }
                                title="Request Closure"
                                className="p-1.5 text-[#991B1B] hover:bg-[#F8F6EF] rounded"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                              </button>
                            )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Deposit / Withdraw Modal */}
      <Modal
        open={!!txnModal}
        onClose={() => setTxnModal(null)}
        title={txnModal?.type === 'deposit' ? 'Record Savings Deposit' : 'Record Savings Withdrawal'}
        subtitle={
          txnModal
            ? `${txnModal.account.accountNumber} · Current Balance: ${formatINR(
                txnModal.account.balance
              )}`
            : ''
        }
        size="sm"
      >
        <form onSubmit={handleMoneyAction} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium text-[#172E47] mb-1">Amount (INR) *</label>
            <input
              type="number"
              required
              min={1}
              value={txnAmount}
              onChange={(e) => setTxnAmount(e.target.value)}
              className="w-full px-3 py-2.5 text-sm font-mono border border-[#D8D1C0] rounded text-[#172E47] tabular-nums"
              placeholder="Enter amount"
            />
          </div>
          <div>
            <label className="block font-medium text-[#172E47] mb-1">Transaction Date *</label>
            <input
              type="date"
              required
              value={txnDate}
              onChange={(e) => setTxnDate(e.target.value)}
              className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
            />
          </div>
          {txnModal?.type === 'deposit' && (
            <PaymentModeSelector value={txnPaymentMode} onChange={setTxnPaymentMode} />
          )}
          <div>
            <label className="block font-medium text-[#172E47] mb-1">Remarks</label>
            <input
              type="text"
              value={txnRemarks}
              onChange={(e) => setTxnRemarks(e.target.value)}
              placeholder="e.g. Cash counter slip #21"
              className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setTxnModal(null)}
              className="px-4 py-2 border border-[#DED8C9] rounded text-[#172E47]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className={`px-4 py-2 text-white font-medium rounded ${
                txnModal?.type === 'withdraw'
                  ? 'bg-[#991B1B] hover:bg-[#7F1D1D]'
                  : 'bg-[#172E47] hover:bg-[#1E3A5A]'
              }`}
            >
              {txnModal?.type === 'deposit' ? 'Post Deposit' : 'Post Withdrawal'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Passbook Modal */}
      <Modal
        open={!!passbookAcc}
        onClose={() => setPassbookAcc(null)}
        title={`Passbook · ${passbookAcc?.accountNumber ?? ''}`}
        subtitle={
          passbookAcc
            ? `Available Balance: ${formatINR(passbookAcc.balance)} · Opened ${formatDate(
                passbookAcc.openingDate
              )}`
            : ''
        }
        size="lg"
        footer={
          passbookAcc && (
            <button
              type="button"
              onClick={() => openStatement(passbookAcc)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#172E47] rounded"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save PDF Statement
            </button>
          )
        }
      >
        {passbookAcc && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F8F6EF] border-b border-[#E2DAC6] text-[11px] font-semibold text-[#5C6B7C]">
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Ref</th>
                  <th className="px-3 py-2">Particulars</th>
                  <th className="px-3 py-2 text-right">Debit</th>
                  <th className="px-3 py-2 text-right">Credit</th>
                  <th className="px-3 py-2 text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4]">
                {db.transactions
                  .filter((t) => t.accountNumber === passbookAcc.accountNumber)
                  .map((t) => (
                    <tr key={t.id}>
                      <td className="px-3 py-2 text-[#5C6B7C] whitespace-nowrap">
                        {formatDate(t.dateTime)}
                      </td>
                      <td className="px-3 py-2 font-mono text-[#172E47] whitespace-nowrap">
                        {t.referenceNo}
                      </td>
                      <td className="px-3 py-2 text-[#172E47]">
                        {t.type}
                        {t.remarks ? ` · ${t.remarks}` : ''}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-[#991B1B] tabular-nums">
                        {t.direction === 'debit' ? formatINR(t.amount) : '—'}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-[#166534] tabular-nums">
                        {t.direction === 'credit' ? formatINR(t.amount) : '—'}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-semibold text-[#172E47] tabular-nums">
                        {formatINR(t.balanceAfter ?? 0)}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>

      {/* Savings Lien Modal */}
      <Modal
        open={!!lienAcc}
        onClose={() => setLienAcc(null)}
        title={`Manage Savings Lien · ${lienAcc?.accountNumber ?? ''}`}
        subtitle={
          lienAcc
            ? `Balance: ${formatINR(lienAcc.balance)} · Lien Interest Rate: ${
                db.settings.savingsLienInterestRate ?? 18
              }% per month`
            : ''
        }
        size="sm"
      >
        {lienAcc && (
          <form onSubmit={handleLienSubmit} className="space-y-4 text-xs">
            <div>
              <label className="block font-medium text-[#172E47] mb-1">
                Custom Lien Amount (INR) *
              </label>
              <input
                type="number"
                required
                min={0}
                max={lienAcc.balance}
                step="0.01"
                value={lienAmountInput}
                onChange={(e) => setLienAmountInput(e.target.value)}
                placeholder="Enter lien amount (0 to release)"
                className="w-full px-3 py-2.5 text-sm font-mono border border-[#D8D1C0] rounded text-[#172E47] tabular-nums"
              />
              <p className="text-[11px] text-[#5C6B7C] mt-1">
                Available for withdrawal after lien:{' '}
                <strong className="font-mono text-[#172E47]">
                  {formatINR(Math.max(0, lienAcc.balance - (Number(lienAmountInput) || 0)), true)}
                </strong>
              </p>
            </div>

            <div className="p-3 bg-[#F8F6EF] border border-[#E2DAC6] rounded flex items-center justify-between">
              <span className="text-[#5C6B7C]">
                Monthly Lien Interest ({db.settings.savingsLienInterestRate ?? 18}% / mo)
              </span>
              <span className="font-mono font-semibold text-[#8C6D2E] tabular-nums">
                {formatINR(
                  ((Number(lienAmountInput) || 0) *
                    (db.settings.savingsLienInterestRate ?? 18)) /
                    100,
                  true
                )}
                /mo
              </span>
            </div>

            <div>
              <label className="block font-medium text-[#172E47] mb-1">Remarks</label>
              <input
                type="text"
                value={lienRemarksInput}
                onChange={(e) => setLienRemarksInput(e.target.value)}
                placeholder="e.g. Lien against advance / security hold"
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#EFECE4]">
              {(lienAcc.lienAmount ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    updateSavingsLien(lienAcc.id, 0);
                    setLienAcc(null);
                  }}
                  className="mr-auto px-3 py-2 text-[#991B1B] border border-[#DC2626]/40 hover:bg-[#FEF2F2] rounded"
                >
                  Release Lien
                </button>
              )}
              <button
                type="button"
                onClick={() => setLienAcc(null)}
                className="px-4 py-2 border border-[#DED8C9] rounded text-[#172E47]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-[#172E47] hover:bg-[#1E3A5A] text-white font-medium rounded"
              >
                Save Lien
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Collect Lien Payment Modal */}
      <Modal
        open={!!lienPayAcc}
        onClose={() => setLienPayAcc(null)}
        title={`Collect Lien Payment · ${lienPayAcc?.accountNumber ?? ''}`}
        subtitle={
          lienPayAcc
            ? `Lien Taken: ${formatINR(lienPayAcc.lienAmount ?? 0)} · Paid: ${formatINR(
                lienPayAcc.lienPaidAmount ?? 0
              )} · Remaining: ${formatINR(lienPayAcc.lienRemaining ?? lienPayAcc.lienAmount ?? 0)}`
            : ''
        }
        size="sm"
      >
        {lienPayAcc && (
          <form onSubmit={handleLienPaySubmit} className="space-y-4 text-xs">
            <div className="p-3 bg-[#F8F6EF] border border-[#E2DAC6] rounded grid grid-cols-3 gap-2 text-center">
              <div>
                <p className="text-[10.5px] text-[#5C6B7C]">Lien Taken</p>
                <p className="font-mono font-semibold text-[#172E47]">
                  {formatINR(lienPayAcc.lienAmount ?? 0)}
                </p>
              </div>
              <div>
                <p className="text-[10.5px] text-[#5C6B7C]">Paid So Far</p>
                <p className="font-mono font-semibold text-[#166534]">
                  {formatINR(lienPayAcc.lienPaidAmount ?? 0)}
                </p>
              </div>
              <div>
                <p className="text-[10.5px] text-[#5C6B7C]">Remaining</p>
                <p className="font-mono font-semibold text-[#991B1B]">
                  {formatINR(lienPayAcc.lienRemaining ?? lienPayAcc.lienAmount ?? 0)}
                </p>
              </div>
            </div>

            <div>
              <label className="block font-medium text-[#172E47] mb-1">
                Custom Principal Paid (INR) *
              </label>
              <input
                type="number"
                required
                min={0}
                max={lienPayAcc.lienRemaining ?? lienPayAcc.lienAmount ?? 0}
                step="0.01"
                value={lienPayPrincipal}
                onChange={(e) => setLienPayPrincipal(e.target.value)}
                placeholder="e.g. 3500"
                className="w-full px-3 py-2 text-sm font-mono border border-[#D8D1C0] rounded text-[#172E47] tabular-nums"
              />
            </div>

            <div>
              <label className="block font-medium text-[#172E47] mb-1">
                Interest Received (INR @ {lienPayAcc.lienInterestRate ?? db.settings.savingsLienInterestRate ?? 18}% / mo) *
              </label>
              <input
                type="number"
                required
                min={0}
                step="0.01"
                value={lienPayInterest}
                onChange={(e) => setLienPayInterest(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-[#D8D1C0] rounded text-[#172E47] tabular-nums"
              />
            </div>

            <div className="p-3 bg-[#F0FDF4] border border-[#BBF7D0] rounded space-y-1">
              <div className="flex justify-between font-semibold text-[#166534]">
                <span>Total Amount Received:</span>
                <span className="font-mono text-sm">
                  {formatINR(
                    (Number(lienPayPrincipal) || 0) + (Number(lienPayInterest) || 0),
                    true
                  )}
                </span>
              </div>
              <div className="flex justify-between text-[11px] text-[#5C6B7C]">
                <span>Remaining Lien After Payment:</span>
                <span className="font-mono font-semibold text-[#172E47]">
                  {formatINR(
                    Math.max(
                      0,
                      (lienPayAcc.lienRemaining ?? lienPayAcc.lienAmount ?? 0) -
                        (Number(lienPayPrincipal) || 0)
                    ),
                    true
                  )}
                </span>
              </div>
            </div>

            <PaymentModeSelector value={lienPayMode} onChange={setLienPayMode} />
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Collection Date</label>
              <input
                type="date"
                value={lienPayDate}
                onChange={(e) => setLienPayDate(e.target.value)}
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Remarks</label>
              <input
                type="text"
                value={lienPayRemarks}
                onChange={(e) => setLienPayRemarks(e.target.value)}
                placeholder="Optional payment note"
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#EFECE4]">
              <button
                type="button"
                onClick={() => setLienPayAcc(null)}
                className="px-4 py-2 border border-[#DED8C9] rounded text-[#172E47]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-[#166534] hover:bg-[#14532D] text-white font-medium rounded"
              >
                Record Lien Payment
              </button>
            </div>
          </form>
        )}
      </Modal>

      <SavingsRegisterModal
        account={registerAcc}
        onClose={() => setRegisterAcc(null)}
      />

      <PrintModal doc={printDoc} onClose={() => setPrintDoc(null)} />
    </div>
  );
};
