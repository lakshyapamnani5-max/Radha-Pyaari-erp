import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Coins, Printer, History, Search, Trash2, Shield, IndianRupee } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useScopedDb } from '../../hooks/useScopedDb';
import { AccountStatus, DepositFrequency, MDAccount, PaymentMode, UserRole } from '../../types';
import { PaymentModeSelector } from '../common/PaymentModeSelector';
import { CollectLienPaymentModal, ManageLienModal } from '../common/LienModals';
import {
  exportToCSV,
  formatDate,
  formatDateTime,
  formatINR,
  todayISO,
} from '../../services/format';
import { calculateMDMaturityEstimate, nextAccountNumber } from '../../services/storage';
import { StatusText } from '../common/StatusText';
import { Modal, PasswordConfirmDialog } from '../common/Modal';
import { PrintModal, PrintPayload } from '../common/PrintModal';
import { EmptyState } from '../common/EmptyState';

interface MiniDepositsPageProps {
  mode: 'create' | 'all';
  onModeChange: (mode: 'create' | 'all') => void;
}

export const MiniDepositsPage: React.FC<MiniDepositsPageProps> = ({ mode, onModeChange }) => {
  const { session, openMDAccount, recordMDCollection, updateMDStatus, updateMDLien, recordMDLienPayment, deleteMDAccount, notify } = useApp();
  const db = useScopedDb();

  const [query, setQuery] = useState('');
  const [memberId, setMemberId] = useState(db.members[0]?.id ?? '');

  useEffect(() => {
    if (!memberId && db.members.length > 0) {
      setMemberId(db.members[0].id);
    } else if (memberId && !db.members.some((m) => m.id === memberId)) {
      setMemberId(db.members[0]?.id ?? '');
    }
  }, [db.members, memberId]);
  const [depositAmount, setDepositAmount] = useState('500');
  const [frequency, setFrequency] = useState<DepositFrequency>(DepositFrequency.Daily);
  const [openingDate, setOpeningDate] = useState(todayISO());
  const [tenureMonths, setTenureMonths] = useState('12');
  const [remarks, setRemarks] = useState('');

  const [collectModal, setCollectModal] = useState<MDAccount | null>(null);
  const [collectAmount, setCollectAmount] = useState('');
  const [collectDate, setCollectDate] = useState(todayISO());
  const [collectRemarks, setCollectRemarks] = useState('');
  const [collectPaymentMode, setCollectPaymentMode] = useState<PaymentMode>('Cash');
  const [historyMD, setHistoryMD] = useState<MDAccount | null>(null);
  const [lienMD, setLienMD] = useState<MDAccount | null>(null);
  const [lienPayMD, setLienPayMD] = useState<MDAccount | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<MDAccount | null>(null);
  const [printDoc, setPrintDoc] = useState<PrintPayload | null>(null);

  const previewAcc = nextAccountNumber(db, 'md').accountNumber;
  const estimate = calculateMDMaturityEstimate(
    Number(depositAmount) || 0,
    frequency,
    db.settings.mdInterestRate,
    Number(tenureMonths) || 12
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return db.mdAccounts.filter((a) => {
      if (!q) return true;
      const m = db.members.find((mem) => mem.id === a.memberId);
      return (
        a.accountNumber.toLowerCase().includes(q) ||
        a.memberId.toLowerCase().includes(q) ||
        (m?.fullName.toLowerCase().includes(q) ?? false)
      );
    });
  }, [db.mdAccounts, db.members, query]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(depositAmount);
    if (!memberId || amt <= 0) {
      notify('Select a member and enter a valid deposit amount.', 'error');
      return;
    }
    const md = openMDAccount({
      memberId,
      depositAmount: amt,
      frequency,
      openingDate,
      tenureMonths: Number(tenureMonths) || 12,
      remarks: remarks.trim() || undefined,
    });
    notify(`Daily Savings / Mini Deposit account ${md.accountNumber} created.`);
    onModeChange('all');
  };

  const handleCollect = (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectModal) return;
    const amt = Number(collectAmount);
    if (amt <= 0) {
      notify('Enter a valid collection amount.', 'error');
      return;
    }
    const txn = recordMDCollection(
      collectModal.id,
      amt,
      collectRemarks.trim(),
      collectPaymentMode,
      collectDate
    );
    if (txn) {
      notify(`Recorded MD collection of ${formatINR(amt)}.`);
      setPrintDoc({
        title: 'Daily Savings / Mini Deposit Receipt',
        referenceNo: txn.referenceNo,
        amountHighlight: { label: 'Collection Received', value: formatINR(txn.amount) },
        rows: [
          { label: 'MD Account No.', value: collectModal.accountNumber, mono: true, emphasis: true },
          { label: 'Member Name', value: txn.memberName },
          { label: 'Member ID', value: txn.memberId, mono: true },
          { label: 'Payment Mode', value: txn.paymentMode ?? 'Cash' },
          { label: 'Frequency', value: collectModal.frequency },
          { label: 'Cumulative Deposited', value: formatINR(txn.balanceAfter ?? 0), mono: true, emphasis: true },
          { label: 'Maturity Date', value: formatDate(collectModal.maturityDate) },
        ],
      });
    }
    setCollectModal(null);
    setCollectAmount('');
    setCollectRemarks('');
    setCollectPaymentMode('Cash');
  };

  const openMDStatement = (md: MDAccount) => {
    const m = db.members.find((x) => x.id === md.memberId);
    const txns = db.transactions.filter((t) => t.accountNumber === md.accountNumber);
    setPrintDoc({
      title: 'Daily Savings / Mini Deposit (MD) Statement',
      referenceNo: md.accountNumber,
      subtitle: `${m?.fullName ?? md.memberId} · ${md.frequency} ${formatINR(md.depositAmount)} · ${md.interestRate}% p.a. (illustrative)`,
      amountHighlight: { label: 'Total Collected', value: formatINR(md.totalCollected) },
      table: {
        headers: ['Date', 'Reference', 'Particulars', 'Amount', 'Cumulative'],
        rows: txns.map((t) => ({
          cells: [
            formatDate(t.dateTime),
            t.referenceNo,
            t.remarks ?? t.type,
            formatINR(t.amount),
            formatINR(t.balanceAfter ?? 0),
          ],
          rightAlign: [3, 4],
        })),
      },
      onExportCSV: () => {
        exportToCSV(
          `${md.accountNumber}_statement.csv`,
          ['Date', 'Reference', 'Amount', 'Cumulative', 'Remarks'],
          txns.map((t) => [
            formatDateTime(t.dateTime),
            t.referenceNo,
            t.amount,
            t.balanceAfter ?? '',
            t.remarks ?? '',
          ])
        );
      },
    });
  };

  if (mode === 'create') {
    return (
      <div className="max-w-3xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif-heading text-xl font-semibold text-[#172E47]">
              Daily Savings / Mini Deposits (MD)
            </h2>
            <p className="text-xs text-[#5C6B7C]">
              Create a new daily, weekly, or monthly mini deposit plan · Rate:{' '}
              {db.settings.mdInterestRate}% p.a. (illustrative example)
            </p>
          </div>
          <button
            type="button"
            onClick={() => onModeChange('all')}
            className="px-4 py-2 text-xs font-medium text-[#172E47] bg-white border border-[#DED8C9] rounded hover:bg-[#F8F6EF]"
          >
            All MD Accounts
          </button>
        </div>

        <form
          onSubmit={handleCreate}
          className="bg-white border border-[#E2DAC6] rounded-md p-5 space-y-4 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block font-medium text-[#172E47] mb-1">Select Member *</label>
              <select
                value={memberId}
                disabled={db.members.length === 0}
                onChange={(e) => setMemberId(e.target.value)}
                className="w-full px-3 py-2.5 text-sm bg-white border border-[#D8D1C0] rounded text-[#172E47] disabled:bg-[#F8F6EF] disabled:text-[#5C6B7C]"
              >
                {db.members.length === 0 ? (
                  <option value="">No registered members yet — add a member first</option>
                ) : (
                  db.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.id} — {m.fullName}
                    </option>
                  ))
                )}
              </select>
              {db.members.length === 0 && (
                <p className="text-[11px] text-[#991B1B] mt-1">
                  Register a member before creating a Mini Deposit account.
                </p>
              )}
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Account Number</label>
              <input
                type="text"
                readOnly
                value={previewAcc}
                className="w-full px-3 py-2 bg-[#F8F6EF] border border-[#E2DAC6] rounded font-mono font-semibold text-[#8C6D2E]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Deposit Frequency</label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as DepositFrequency)}
                className="w-full px-3 py-2 bg-white border border-[#D8D1C0] rounded text-[#172E47]"
              >
                <option value={DepositFrequency.Daily}>Daily</option>
                <option value={DepositFrequency.Weekly}>Weekly</option>
                <option value={DepositFrequency.Monthly}>Monthly</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">
                Deposit Amount per Collection (INR) *
              </label>
              <input
                type="number"
                min={50}
                required
                value={depositAmount}
                onChange={(e) => setDepositAmount(e.target.value)}
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded font-mono text-[#172E47] tabular-nums"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Tenure (Months)</label>
              <select
                value={tenureMonths}
                onChange={(e) => setTenureMonths(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-[#D8D1C0] rounded text-[#172E47]"
              >
                <option value="6">6 Months</option>
                <option value="12">12 Months</option>
                <option value="18">18 Months</option>
                <option value="24">24 Months</option>
              </select>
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
              <label className="block font-medium text-[#172E47] mb-1">Remarks</label>
              <input
                type="text"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Collection route or notes"
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>
          </div>

          <div className="p-4 bg-[#F8F6EF] border border-[#E2DAC6] rounded grid grid-cols-3 gap-4">
            <div>
              <p className="text-[11px] text-[#5C6B7C]">Projected Collections</p>
              <p className="font-mono font-semibold text-[#172E47] mt-0.5 tabular-nums">
                {estimate.installments}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#5C6B7C]">Target Principal</p>
              <p className="font-mono font-semibold text-[#172E47] mt-0.5 tabular-nums">
                {formatINR(estimate.totalPrincipal)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#5C6B7C]">Est. Maturity (Demo)</p>
              <p className="font-mono font-semibold text-[#8C6D2E] mt-0.5 tabular-nums">
                {formatINR(estimate.estimatedMaturity)}
              </p>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => onModeChange('all')}
              className="px-4 py-2 border border-[#DED8C9] rounded text-[#172E47]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!memberId || db.members.length === 0}
              className="px-5 py-2 bg-[#172E47] text-white font-medium rounded hover:bg-[#1E3A5A] disabled:opacity-50"
            >
              Create MD Account
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif-heading text-xl font-semibold text-[#172E47]">
            Daily Savings / Mini Deposits (MD)
          </h2>
          <p className="text-xs text-[#5C6B7C] mt-0.5 tabular-nums">
            {session?.role === UserRole.Staff ? (
              <>{db.mdAccounts.length} assigned MD accounts</>
            ) : (
              <>
                Total collected:{' '}
                <strong className="text-[#172E47]">
                  {formatINR(db.mdAccounts.reduce((s, a) => s + a.totalCollected, 0))}
                </strong>{' '}
                · {db.mdAccounts.length} accounts · {db.settings.mdInterestRate}% p.a. (illustrative)
              </>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onModeChange('create')}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#172E47] hover:bg-[#1E3A5A] rounded whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          New MD Account
        </button>
      </div>

      <div className="bg-white border border-[#E2DAC6] rounded-md p-3.5">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-[#5C6B7C] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search MD account or member…"
            className="w-full pl-9 pr-3 py-2 text-xs bg-[#F8F6EF]/50 border border-[#D8D1C0] rounded text-[#172E47]"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No MD accounts found"
          description="Create a Daily Savings / Mini Deposit account for a member."
          actionLabel="Create MD Account"
          onAction={() => onModeChange('create')}
        />
      ) : (
        <div className="bg-white border border-[#E2DAC6] rounded-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8F6EF]/80 border-b border-[#E2DAC6] text-[11px] font-semibold text-[#5C6B7C]">
                  <th className="px-4 py-2.5">Account No.</th>
                  <th className="px-4 py-2.5">Member</th>
                  <th className="px-4 py-2.5">Plan</th>
                  <th className="px-4 py-2.5">Collections</th>
                  <th className="px-4 py-2.5">Maturity</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Total Collected</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4] text-xs">
                {filtered.map((md) => {
                  const member = db.members.find((m) => m.id === md.memberId);
                  return (
                    <tr key={md.id} className="hover:bg-[#F8F6EF]/50 transition-colors">
                      <td className="px-4 py-3 font-mono text-[#172E47] whitespace-nowrap">
                        {md.accountNumber}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-medium text-[#172E47]">{member?.fullName ?? md.memberId}</p>
                        <p className="font-mono text-[11px] text-[#5C6B7C]">{md.memberId}</p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-[#172E47]">
                        {formatINR(md.depositAmount)} / {md.frequency}
                      </td>
                      <td className="px-4 py-3 text-[#5C6B7C] tabular-nums whitespace-nowrap">
                        {md.installmentsPaid} paid
                      </td>
                      <td className="px-4 py-3 text-[#5C6B7C] whitespace-nowrap">
                        {formatDate(md.maturityDate)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusText status={md.status} />
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-[#172E47] tabular-nums">
                        <div>{formatINR(md.totalCollected)}</div>
                        {(md.lienRemaining ?? md.lienAmount ?? 0) > 0 && (
                          <div className="text-[10.5px] font-normal text-[#991B1B]">
                            Lien: {formatINR(md.lienRemaining ?? md.lienAmount ?? 0)} left
                            {(md.lienPaidAmount ?? 0) > 0 ? ` (of ${formatINR(md.lienAmount ?? 0)})` : ''} ·{' '}
                            {md.lienInterestRate ?? db.settings.savingsLienInterestRate ?? 18}%/mo
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={md.status !== AccountStatus.Active}
                            onClick={() => {
                              setCollectModal(md);
                              setCollectAmount('');
                              setCollectDate(todayISO());
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-white bg-[#172E47] rounded hover:bg-[#1E3A5A] disabled:opacity-40"
                          >
                            <Coins className="w-3 h-3" />
                            Collect
                          </button>
                          <button
                            type="button"
                            onClick={() => setLienMD(md)}
                            title="Manage MD Lien"
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#172E47] hover:bg-[#F8F6EF] rounded"
                          >
                            <Shield className="w-3 h-3 text-[#B99A55]" />
                            Lien
                          </button>
                          {(md.lienRemaining ?? md.lienAmount ?? 0) > 0 && (
                            <button
                              type="button"
                              onClick={() => setLienPayMD(md)}
                              title="Pay MD Lien"
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#166534] bg-[#F0FDF4] hover:bg-[#DCFCE7] rounded"
                            >
                              <IndianRupee className="w-3 h-3" />
                              Pay Lien
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setHistoryMD(md)}
                            title="Collection History"
                            className="p-1.5 text-[#172E47] hover:bg-[#F8F6EF] rounded"
                          >
                            <History className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openMDStatement(md)}
                            title="Print Statement"
                            className="p-1.5 text-[#8C6D2E] hover:bg-[#F8F6EF] rounded"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateMDStatus(
                                md.id,
                                md.status === AccountStatus.Active
                                  ? AccountStatus.Frozen
                                  : AccountStatus.Active
                              )
                            }
                            className="px-2 py-1 text-[11px] text-[#5C6B7C] hover:text-[#172E47]"
                          >
                            {md.status === AccountStatus.Active ? 'Freeze' : 'Activate'}
                          </button>
                          {session?.role === UserRole.Admin && (
                            <button
                              type="button"
                              onClick={() => setConfirmDelete(md)}
                              title="Delete MD account"
                              className="p-1.5 text-[#991B1B] hover:bg-[#FEF2F2] rounded"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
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

      {/* Collect Modal */}
      <Modal
        open={!!collectModal}
        onClose={() => setCollectModal(null)}
        title="Record MD Collection"
        subtitle={
          collectModal
            ? `${collectModal.accountNumber} · Standard: ${formatINR(
                collectModal.depositAmount
              )} (${collectModal.frequency})`
            : ''
        }
        size="sm"
      >
        <form onSubmit={handleCollect} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium text-[#172E47] mb-1">Amount Collected (INR) *</label>
            <input
              type="number"
              required
              min={1}
              value={collectAmount}
              onChange={(e) => setCollectAmount(e.target.value)}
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
          <PaymentModeSelector value={collectPaymentMode} onChange={setCollectPaymentMode} />
          <div>
            <label className="block font-medium text-[#172E47] mb-1">Remarks</label>
            <input
              type="text"
              value={collectRemarks}
              onChange={(e) => setCollectRemarks(e.target.value)}
              placeholder="Collection slip / route note"
              className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCollectModal(null)}
              className="px-4 py-2 border border-[#DED8C9] rounded text-[#172E47]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-[#172E47] text-white font-medium rounded"
            >
              Save & Generate Receipt
            </button>
          </div>
        </form>
      </Modal>

      {/* Collection History Modal */}
      <Modal
        open={!!historyMD}
        onClose={() => setHistoryMD(null)}
        title={`Collection History · ${historyMD?.accountNumber ?? ''}`}
        size="md"
      >
        {historyMD && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F8F6EF] border-b border-[#E2DAC6] text-[11px] font-semibold text-[#5C6B7C]">
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Ref</th>
                  <th className="px-3 py-2">Remarks</th>
                  <th className="px-3 py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4]">
                {db.transactions
                  .filter((t) => t.accountNumber === historyMD.accountNumber)
                  .map((t) => (
                    <tr key={t.id}>
                      <td className="px-3 py-2 text-[#5C6B7C] whitespace-nowrap">
                        {formatDate(t.dateTime)}
                      </td>
                      <td className="px-3 py-2 font-mono">{t.referenceNo}</td>
                      <td className="px-3 py-2">{t.remarks ?? t.type}</td>
                      <td className="px-3 py-2 text-right font-mono font-semibold text-[#166534] tabular-nums">
                        {formatINR(t.amount)}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>

      <PasswordConfirmDialog
        open={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        onConfirm={async (password) => {
          if (!confirmDelete) return { ok: false, error: 'No MD account selected.' };
          return deleteMDAccount(confirmDelete.id, password);
        }}
        title="Delete MD Account?"
        description={`This will permanently delete MD Account ${confirmDelete?.accountNumber ?? ''}. Enter your Admin password to confirm.`}
        confirmLabel="Delete MD Account"
      />

      <ManageLienModal
        account={
          lienMD
            ? {
                id: lienMD.id,
                accountNumber: lienMD.accountNumber,
                balance: lienMD.totalCollected,
                lienAmount: lienMD.lienAmount,
                lienRemaining: lienMD.lienRemaining,
                lienPaidAmount: lienMD.lienPaidAmount,
                lienInterestRate: lienMD.lienInterestRate,
                lienTenureValue: lienMD.lienTenureValue,
                lienTenureUnit: lienMD.lienTenureUnit,
                lienEndDate: lienMD.lienEndDate,
                lienRemarks: lienMD.lienRemarks,
              }
            : null
        }
        onClose={() => setLienMD(null)}
        onSave={updateMDLien}
        label="MD"
      />

      <CollectLienPaymentModal
        account={
          lienPayMD
            ? {
                id: lienPayMD.id,
                accountNumber: lienPayMD.accountNumber,
                balance: lienPayMD.totalCollected,
                lienAmount: lienPayMD.lienAmount,
                lienRemaining: lienPayMD.lienRemaining,
                lienPaidAmount: lienPayMD.lienPaidAmount,
                lienInterestRate: lienPayMD.lienInterestRate,
                lienTenureValue: lienPayMD.lienTenureValue,
                lienTenureUnit: lienPayMD.lienTenureUnit,
                lienEndDate: lienPayMD.lienEndDate,
                lienRemarks: lienPayMD.lienRemarks,
              }
            : null
        }
        onClose={() => setLienPayMD(null)}
        onCollect={({ accountId, principalPaid, interestPaid, remarks: r, paymentMode: pm, date: d }) =>
          recordMDLienPayment({ mdId: accountId, principalPaid, interestPaid, remarks: r, paymentMode: pm, date: d })
        }
        label="MD"
      />

      <PrintModal doc={printDoc} onClose={() => setPrintDoc(null)} />
    </div>
  );
};
