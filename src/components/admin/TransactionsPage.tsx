import React, { useMemo, useState } from 'react';
import {
  Search,
  Printer,
  RotateCcw,
  Download,
  ArrowDownLeft,
  ArrowUpRight,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useScopedDb } from '../../hooks/useScopedDb';
import { TransactionRecord, TransactionStatus, TransactionType } from '../../types';
import {
  exportToCSV,
  formatDateTime,
  formatINR,
} from '../../services/format';
import { StatusText } from '../common/StatusText';
import { Pagination } from '../common/Pagination';
import { Modal } from '../common/Modal';
import { PrintModal, PrintPayload } from '../common/PrintModal';
import { EmptyState } from '../common/EmptyState';

export const TransactionsPage: React.FC = () => {
  const { reverseTransaction, notify } = useApp();
  const db = useScopedDb();

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [byFilter, setByFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const pageSize = 12;

  const [printDoc, setPrintDoc] = useState<PrintPayload | null>(null);
  const [reversalTarget, setReversalTarget] = useState<TransactionRecord | null>(null);
  const [reversalReason, setReversalReason] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return db.transactions.filter((t) => {
      if (typeFilter !== 'ALL' && t.type !== typeFilter) return false;
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (byFilter !== 'ALL') {
        if (byFilter === 'ADMIN') {
          if (t.processedById && t.processedById !== 'ADMIN') return false;
        } else if (t.processedById !== byFilter && t.processedBy !== byFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        t.referenceNo.toLowerCase().includes(q) ||
        t.memberName.toLowerCase().includes(q) ||
        t.memberId.toLowerCase().includes(q) ||
        t.accountNumber.toLowerCase().includes(q) ||
        t.processedBy.toLowerCase().includes(q)
      );
    });
  }, [db.transactions, query, typeFilter, statusFilter, byFilter]);

  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const printReceipt = (t: TransactionRecord) => {
    setPrintDoc({
      title: 'Transaction Receipt',
      referenceNo: t.referenceNo,
      issuedAt: t.dateTime,
      amountHighlight: {
        label: `${t.type} (${t.direction === 'credit' ? 'Credit' : 'Debit'})`,
        value: formatINR(t.amount),
      },
      rows: [
        { label: 'Reference Number', value: t.referenceNo, mono: true, emphasis: true },
        { label: 'Transaction Status', value: t.status },
        { label: 'Member ID', value: t.memberId, mono: true },
        { label: 'Member Name', value: t.memberName, emphasis: true },
        { label: 'Account Number', value: t.accountNumber, mono: true },
        { label: 'Account Category', value: t.accountType },
        { label: 'Payment Mode', value: t.paymentMode ?? 'Cash' },
        ...(t.lienPrincipalPaid !== undefined
          ? [
              {
                label: 'Lien Principal Paid',
                value: formatINR(t.lienPrincipalPaid, true),
                mono: true,
              },
              {
                label: 'Lien Interest Paid',
                value: formatINR(t.lienInterestPaid ?? 0, true),
                mono: true,
              },
              {
                label: 'Remaining Lien',
                value: formatINR(t.lienRemainingAfter ?? 0, true),
                mono: true,
                emphasis: true,
              },
            ]
          : []),
        { label: 'Balance After', value: t.balanceAfter !== undefined ? formatINR(t.balanceAfter) : '—', mono: true },
        { label: 'Processed By', value: t.processedBy },
        { label: 'Remarks', value: t.remarks ?? '—' },
      ],
    });
  };

  const handleReverse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reversalTarget) return;
    const res = reverseTransaction(reversalTarget.id, reversalReason.trim());
    if (!res.ok) {
      notify(res.error || 'Could not reverse transaction.', 'error');
    } else {
      notify(`Reversal entry ${res.reversal?.referenceNo} posted.`);
    }
    setReversalTarget(null);
    setReversalReason('');
  };

  const handleExport = () => {
    exportToCSV(
      'radha_pyaari_transactions.csv',
      ['Reference', 'Member ID', 'Member Name', 'Account', 'Type', 'Direction', 'Amount', 'Date/Time', 'Status', 'Processed By', 'Remarks'],
      filtered.map((t) => [
        t.referenceNo,
        t.memberId,
        t.memberName,
        t.accountNumber,
        t.type,
        t.direction,
        t.amount,
        formatDateTime(t.dateTime),
        t.status,
        t.processedBy,
        t.remarks ?? '',
      ])
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif-heading text-xl font-semibold text-[#172E47]">
            Central Transaction Ledger
          </h2>
          <p className="text-xs text-[#5C6B7C] mt-0.5">
            Completed transactions are immutable — corrections are recorded as reversal entries.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#172E47] bg-white border border-[#DED8C9] hover:border-[#B99A55] rounded whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          Export CSV
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#E2DAC6] rounded-md p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#5C6B7C] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search ref, member, account, staff…"
            className="w-full pl-9 pr-3 py-2 text-xs bg-[#F8F6EF]/50 border border-[#D8D1C0] rounded text-[#172E47]"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-xs bg-white border border-[#D8D1C0] rounded text-[#172E47]"
        >
          <option value="ALL">All Transaction Types</option>
          {Object.values(TransactionType).map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </select>
        <select
          value={byFilter}
          onChange={(e) => {
            setByFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-xs bg-white border border-[#D8D1C0] rounded text-[#172E47]"
        >
          <option value="ALL">All Collectors (Admin & Staff)</option>
          <option value="ADMIN">Admin Branch Counter</option>
          {db.staff.map((s) => (
            <option key={s.id} value={s.id}>
              {s.fullName} ({s.id})
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-xs bg-white border border-[#D8D1C0] rounded text-[#172E47]"
        >
          <option value="ALL">All Statuses</option>
          <option value={TransactionStatus.Completed}>Completed</option>
          <option value={TransactionStatus.Reversed}>Reversed</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No transactions found"
          description="Try adjusting your search or category filter."
        />
      ) : (
        <div className="bg-white border border-[#E2DAC6] rounded-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8F6EF]/80 border-b border-[#E2DAC6] text-[11px] font-semibold text-[#5C6B7C]">
                  <th className="px-4 py-2.5">Ref ID</th>
                  <th className="px-4 py-2.5">Member</th>
                  <th className="px-4 py-2.5">Account</th>
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5">Date & Time</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">By</th>
                  <th className="px-4 py-2.5 text-right">Amount</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4] text-xs">
                {paginated.map((t) => (
                  <tr key={t.id} className="hover:bg-[#F8F6EF]/50 transition-colors">
                    <td className="px-4 py-2.5 font-mono text-[#172E47] whitespace-nowrap">
                      {t.referenceNo}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <p className="font-medium text-[#172E47]">{t.memberName}</p>
                      <p className="font-mono text-[11px] text-[#5C6B7C]">{t.memberId}</p>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[#5C6B7C] whitespace-nowrap">
                      {t.accountNumber}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 text-[#172E47]">
                        {t.direction === 'credit' ? (
                          <ArrowDownLeft className="w-3.5 h-3.5 text-[#166534]" />
                        ) : (
                          <ArrowUpRight className="w-3.5 h-3.5 text-[#991B1B]" />
                        )}
                        {t.type}
                        {t.paymentMode && (
                          <span className="ml-1 px-1.5 py-0.5 text-[10px] font-medium rounded bg-[#F4EBD7] text-[#8C6D2E]">
                            {t.paymentMode}
                          </span>
                        )}
                      </span>
                      {t.lienPrincipalPaid !== undefined && (
                        <p className="text-[10.5px] font-mono text-[#8C6D2E] mt-0.5">
                          Principal: {formatINR(t.lienPrincipalPaid)} + Int: {formatINR(t.lienInterestPaid ?? 0)} · Left: {formatINR(t.lienRemainingAfter ?? 0)}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-[#5C6B7C] whitespace-nowrap tabular-nums">
                      {formatDateTime(t.dateTime)}
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusText status={t.status} />
                    </td>
                    <td className="px-4 py-2.5 text-[#5C6B7C] whitespace-nowrap">
                      <p className="text-[#172E47]">{t.processedBy}</p>
                      {(t.commissionEarned ?? 0) > 0 && (
                        <p className="text-[10.5px] font-mono text-[#8C6D2E]">
                          Comm: {formatINR(t.commissionEarned ?? 0)}
                        </p>
                      )}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                        t.direction === 'credit' ? 'text-[#166534]' : 'text-[#991B1B]'
                      }`}
                    >
                      {t.direction === 'credit' ? '+' : '−'}
                      {formatINR(t.amount)}
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => printReceipt(t)}
                          title="Print Receipt"
                          className="p-1.5 text-[#8C6D2E] hover:bg-[#F8F6EF] rounded"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        {t.status === TransactionStatus.Completed &&
                          t.type !== TransactionType.Reversal && (
                            <button
                              type="button"
                              onClick={() => setReversalTarget(t)}
                              title="Post Reversal Record"
                              className="p-1.5 text-[#991B1B] hover:bg-[#FEF2F2] rounded"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={page}
            pageSize={pageSize}
            total={filtered.length}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* Reversal Modal */}
      <Modal
        open={!!reversalTarget}
        onClose={() => setReversalTarget(null)}
        title="Post Reversal Record"
        subtitle={
          reversalTarget
            ? `Reversing ${reversalTarget.referenceNo} · ${formatINR(reversalTarget.amount)}`
            : ''
        }
        size="sm"
      >
        <form onSubmit={handleReverse} className="space-y-4 text-xs">
          <p className="text-[#5C6B7C] leading-relaxed">
            The original entry will be preserved and marked <strong>Reversed</strong>. A new
            offsetting transaction will be appended to the ledger to adjust the balance.
          </p>
          <div>
            <label className="block font-medium text-[#172E47] mb-1">Reason for Reversal *</label>
            <input
              type="text"
              required
              value={reversalReason}
              onChange={(e) => setReversalReason(e.target.value)}
              placeholder="e.g. Duplicate counter entry"
              className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReversalTarget(null)}
              className="px-4 py-2 border border-[#DED8C9] rounded text-[#172E47]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-[#991B1B] text-white font-medium rounded hover:bg-[#7F1D1D]"
            >
              Post Reversal
            </button>
          </div>
        </form>
      </Modal>

      <PrintModal doc={printDoc} onClose={() => setPrintDoc(null)} />
    </div>
  );
};
