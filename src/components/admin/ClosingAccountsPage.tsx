import React, { useEffect, useMemo, useState } from 'react';
import { ArchiveX, RotateCcw, Search } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { AccountStatus } from '../../types';
import { formatDate, formatINR } from '../../services/format';
import { StatusText } from '../common/StatusText';
import { EmptyState } from '../common/EmptyState';
import { PrintModal, PrintPayload } from '../common/PrintModal';

type AccountKind = 'SB' | 'MD' | 'FD' | 'RD';

interface UnifiedAccountRow {
  key: string; // e.g. 'SB:id'
  id: string;
  kind: AccountKind;
  accountNumber: string;
  memberId: string;
  memberName: string;
  balance: number;
  status: AccountStatus;
  closedDate?: string;
  closureAmount?: number;
  closureRemarks?: string;
}

interface ClosingAccountsPageProps {
  mode: 'closing' | 'restore';
}

export const ClosingAccountsPage: React.FC<ClosingAccountsPageProps> = ({ mode }) => {
  const { db, closeAccount, restoreAccount, notify } = useApp();

  const [query, setQuery] = useState('');
  const [selectedKey, setSelectedKey] = useState('');
  const [closedAmountInput, setClosedAmountInput] = useState('');
  const [remarksInput, setRemarksInput] = useState('');
  const [printDoc, setPrintDoc] = useState<PrintPayload | null>(null);

  const memberName = (id: string) =>
    db.members.find((m) => m.id === id)?.fullName ?? id;

  const allAccounts: UnifiedAccountRow[] = useMemo(
    () => [
      ...db.savingsAccounts.map((a) => ({
        key: `SB:${a.id}`,
        id: a.id,
        kind: 'SB' as const,
        accountNumber: a.accountNumber,
        memberId: a.memberId,
        memberName: memberName(a.memberId),
        balance: a.balance,
        status: a.status,
        closedDate: a.closedDate,
        closureAmount: a.closureAmount,
        closureRemarks: a.closureRemarks,
      })),
      ...db.mdAccounts.map((a) => ({
        key: `MD:${a.id}`,
        id: a.id,
        kind: 'MD' as const,
        accountNumber: a.accountNumber,
        memberId: a.memberId,
        memberName: memberName(a.memberId),
        balance: a.totalCollected,
        status: a.status,
        closedDate: a.closedDate,
        closureAmount: a.closureAmount,
        closureRemarks: a.closureRemarks,
      })),
      ...db.fdAccounts.map((a) => ({
        key: `FD:${a.id}`,
        id: a.id,
        kind: 'FD' as const,
        accountNumber: a.accountNumber,
        memberId: a.memberId,
        memberName: memberName(a.memberId),
        balance: a.principalAmount,
        status: a.status,
        closedDate: a.closedDate,
        closureAmount: a.closureAmount,
        closureRemarks: a.closureRemarks,
      })),
      ...db.rdAccounts.map((a) => ({
        key: `RD:${a.id}`,
        id: a.id,
        kind: 'RD' as const,
        accountNumber: a.accountNumber,
        memberId: a.memberId,
        memberName: memberName(a.memberId),
        balance: a.totalDeposited,
        status: a.status,
        closedDate: a.closedDate,
        closureAmount: a.closureAmount,
        closureRemarks: a.closureRemarks,
      })),
    ],
    [db]
  );

  const openAccounts = useMemo(
    () => allAccounts.filter((a) => a.status !== AccountStatus.Closed),
    [allAccounts]
  );

  const closedAccounts = useMemo(
    () => allAccounts.filter((a) => a.status === AccountStatus.Closed),
    [allAccounts]
  );

  const targetList = mode === 'closing' ? openAccounts : closedAccounts;

  const filteredList = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return targetList;
    return targetList.filter(
      (a) =>
        a.accountNumber.toLowerCase().includes(q) ||
        a.memberId.toLowerCase().includes(q) ||
        a.memberName.toLowerCase().includes(q) ||
        a.kind.toLowerCase().includes(q)
    );
  }, [targetList, query]);

  useEffect(() => {
    if (targetList.length === 0) {
      setSelectedKey('');
      return;
    }
    if (!selectedKey || !targetList.some((a) => a.key === selectedKey)) {
      setSelectedKey(targetList[0].key);
    }
  }, [mode, targetList, selectedKey]);

  const selectedAccount = useMemo(
    () => targetList.find((a) => a.key === selectedKey) ?? null,
    [targetList, selectedKey]
  );

  useEffect(() => {
    if (mode === 'closing' && selectedAccount) {
      setClosedAmountInput(String(selectedAccount.balance));
      setRemarksInput('');
    }
  }, [mode, selectedAccount?.key]);

  const handleCloseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAccount) return;
    const amt = Number(closedAmountInput);
    if (!Number.isFinite(amt) || amt < 0) {
      notify('Enter a valid closure amount (0 or greater).', 'error');
      return;
    }
    const res = closeAccount({
      kind: selectedAccount.kind,
      accountId: selectedAccount.id,
      closureAmount: amt,
      remarks: remarksInput.trim(),
    });
    if (!res.ok) {
      notify(res.error || 'Could not close account.', 'error');
      return;
    }
    if (res.txn) {
      setPrintDoc({
        title: `${selectedAccount.kind} Account Closure Receipt`,
        referenceNo: res.txn.referenceNo,
        amountHighlight: {
          label: 'Closed At (Settlement Amount)',
          value: formatINR(res.txn.amount, true),
        },
        rows: [
          { label: 'Account Number', value: selectedAccount.accountNumber, mono: true, emphasis: true },
          { label: 'Account Type', value: selectedAccount.kind },
          { label: 'Member ID', value: selectedAccount.memberId, mono: true },
          { label: 'Member Name', value: selectedAccount.memberName, emphasis: true },
          { label: 'Account Balance', value: formatINR(selectedAccount.balance, true), mono: true },
          { label: 'Closed At Amount', value: formatINR(amt, true), mono: true, emphasis: true },
          { label: 'Remarks', value: remarksInput.trim() || '—' },
        ],
      });
    }
    setRemarksInput('');
  };

  const handleRestoreSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAccount) return;
    restoreAccount(selectedAccount.kind, selectedAccount.id);
  };

  return (
    <div className="space-y-5 max-w-5xl">
      <div>
        <h2 className="font-serif-heading text-xl font-semibold text-[#172E47]">
          {mode === 'closing' ? 'Close Accounts' : 'Restore Closed Accounts'}
        </h2>
        <p className="text-xs text-[#5C6B7C] mt-0.5">
          {mode === 'closing'
            ? 'Select any active SB, MD, FD, or RD account, review its balance, and close at a custom settlement amount'
            : 'Select any closed account by Account No., Member ID, or Member Name to restore it to Active'}
        </p>
      </div>

      {/* Form Card */}
      <div className="bg-white border border-[#E2DAC6] rounded-md p-5 space-y-4 text-xs">
        <div>
          <label className="block font-medium text-[#172E47] mb-1.5">
            {mode === 'closing' ? 'Select Active Account *' : 'Select Closed Account *'}
          </label>
          <select
            value={selectedKey}
            disabled={targetList.length === 0}
            onChange={(e) => setSelectedKey(e.target.value)}
            className="w-full px-3 py-2.5 text-sm bg-white border border-[#D8D1C0] rounded text-[#172E47] disabled:bg-[#F8F6EF] disabled:text-[#5C6B7C]"
          >
            {targetList.length === 0 ? (
              <option value="">
                {mode === 'closing' ? 'No active accounts available' : 'No closed accounts to restore'}
              </option>
            ) : (
              targetList.map((a) => (
                <option key={a.key} value={a.key}>
                  {a.accountNumber} ({a.kind}) — {a.memberId} · {a.memberName} (
                  {formatINR(a.balance)})
                </option>
              ))
            )}
          </select>
        </div>

        {selectedAccount && mode === 'closing' && (
          <form onSubmit={handleCloseSubmit} className="space-y-4 pt-2 border-t border-[#EFECE4]">
            <div className="p-4 bg-[#F8F6EF] border border-[#E2DAC6] rounded grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <p className="text-[11px] text-[#5C6B7C]">Member ID</p>
                <p className="font-mono font-semibold text-[#172E47] mt-0.5">
                  {selectedAccount.memberId}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#5C6B7C]">Member Name</p>
                <p className="font-semibold text-[#172E47] mt-0.5">
                  {selectedAccount.memberName}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#5C6B7C]">Account</p>
                <p className="font-mono font-semibold text-[#8C6D2E] mt-0.5">
                  {selectedAccount.accountNumber} ({selectedAccount.kind})
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#5C6B7C]">Account Balance</p>
                <p className="font-mono font-bold text-[#172E47] text-sm mt-0.5 tabular-nums">
                  {formatINR(selectedAccount.balance, true)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-medium text-[#172E47] mb-1">
                  Closed At (Custom Amount in INR) *
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  step="0.01"
                  value={closedAmountInput}
                  onChange={(e) => setClosedAmountInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-[#D8D1C0] rounded text-[#172E47] tabular-nums"
                />
              </div>
              <div>
                <label className="block font-medium text-[#172E47] mb-1">Closure Remarks</label>
                <input
                  type="text"
                  value={remarksInput}
                  onChange={(e) => setRemarksInput(e.target.value)}
                  placeholder="Optional reason or settlement note"
                  className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-5 py-2 bg-[#991B1B] hover:bg-[#7F1D1D] text-white font-medium rounded"
              >
                <ArchiveX className="w-3.5 h-3.5" />
                Close Account
              </button>
            </div>
          </form>
        )}

        {selectedAccount && mode === 'restore' && (
          <form onSubmit={handleRestoreSubmit} className="space-y-4 pt-2 border-t border-[#EFECE4]">
            <div className="p-4 bg-[#F8F6EF] border border-[#E2DAC6] rounded grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div>
                <p className="text-[11px] text-[#5C6B7C]">Member ID</p>
                <p className="font-mono font-semibold text-[#172E47] mt-0.5">
                  {selectedAccount.memberId}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#5C6B7C]">Member Name</p>
                <p className="font-semibold text-[#172E47] mt-0.5">
                  {selectedAccount.memberName}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#5C6B7C]">Account</p>
                <p className="font-mono font-semibold text-[#8C6D2E] mt-0.5">
                  {selectedAccount.accountNumber} ({selectedAccount.kind})
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#5C6B7C]">Closed At Amount</p>
                <p className="font-mono font-semibold text-[#172E47] mt-0.5 tabular-nums">
                  {selectedAccount.closureAmount !== undefined
                    ? formatINR(selectedAccount.closureAmount, true)
                    : formatINR(selectedAccount.balance, true)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#5C6B7C]">Closed Date</p>
                <p className="text-[#172E47] mt-0.5">
                  {formatDate(selectedAccount.closedDate)}
                </p>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-5 py-2 bg-[#166534] hover:bg-[#14532D] text-white font-medium rounded"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restore Account to Active
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Directory List */}
      <div className="space-y-3">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-[#5C6B7C] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search account no., member ID, or name…"
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-[#D8D1C0] rounded text-[#172E47]"
          />
        </div>

        {filteredList.length === 0 ? (
          <EmptyState
            title={mode === 'closing' ? 'No open accounts found' : 'No closed accounts found'}
            description={
              mode === 'closing'
                ? 'Active accounts available for closure will appear here.'
                : 'Closed accounts will appear here when you close an account.'
            }
          />
        ) : (
          <div className="bg-white border border-[#E2DAC6] rounded-md overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F8F6EF]/80 border-b border-[#E2DAC6] text-[11px] font-semibold text-[#5C6B7C]">
                    <th className="px-4 py-2.5">Account No.</th>
                    <th className="px-4 py-2.5">Type</th>
                    <th className="px-4 py-2.5">Member</th>
                    <th className="px-4 py-2.5 text-right">
                      {mode === 'closing' ? 'Balance' : 'Closed At'}
                    </th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE4]">
                  {filteredList.map((a) => (
                    <tr key={a.key} className="hover:bg-[#F8F6EF]/50">
                      <td className="px-4 py-2.5 font-mono font-medium text-[#172E47] whitespace-nowrap">
                        {a.accountNumber}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[#8C6D2E]">{a.kind}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <p className="font-medium text-[#172E47]">{a.memberName}</p>
                        <p className="text-[11px] font-mono text-[#5C6B7C]">{a.memberId}</p>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold text-[#172E47] tabular-nums">
                        {mode === 'closing'
                          ? formatINR(a.balance, true)
                          : formatINR(a.closureAmount ?? a.balance, true)}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusText status={a.status} />
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        {mode === 'closing' ? (
                          <button
                            type="button"
                            onClick={() => setSelectedKey(a.key)}
                            className="px-2.5 py-1 text-[11px] font-medium text-[#991B1B] hover:bg-[#FEF2F2] rounded"
                          >
                            Select to Close
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => restoreAccount(a.kind, a.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#166534] bg-[#F0FDF4] hover:bg-[#DCFCE7] rounded"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Restore
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <PrintModal doc={printDoc} onClose={() => setPrintDoc(null)} />
    </div>
  );
};
