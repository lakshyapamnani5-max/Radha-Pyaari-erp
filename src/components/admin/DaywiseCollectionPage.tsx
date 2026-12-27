import React, { useMemo, useState } from 'react';
import { Calendar, Printer } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { TransactionStatus } from '../../types';
import { exportToCSV, formatDate, formatINR, todayISO } from '../../services/format';
import { PrintModal, PrintPayload } from '../common/PrintModal';

export const DaywiseCollectionPage: React.FC = () => {
  const { db } = useApp();
  const [selectedDate, setSelectedDate] = useState(todayISO());
  const [agentFilter, setAgentFilter] = useState('ALL');
  const [printDoc, setPrintDoc] = useState<PrintPayload | null>(null);

  const memberById = useMemo(
    () => new Map(db.members.map((m) => [m.id, m])),
    [db.members]
  );

  const rows = useMemo(() => {
    return db.transactions
      .filter((t) => {
        if (t.status !== TransactionStatus.Completed || t.direction !== 'credit') return false;
        if (!(t.dateTime ?? '').startsWith(selectedDate)) return false;
        if (agentFilter === 'ALL') return true;
        if (agentFilter === 'ADMIN') return !t.processedById || t.processedById === 'ADMIN';
        return t.processedById === agentFilter || t.processedBy === agentFilter;
      })
      .map((t) => {
        const mem = memberById.get(t.memberId);
        const isUpi = t.paymentMode === 'GPay / UPI';
        return {
          txn: t,
          memberId: t.memberId,
          memberName: t.memberName,
          phone: mem?.mobile || '—',
          accountLabel: `${t.accountType} · ${t.accountNumber}`,
          processedBy: t.processedBy,
          cashAmount: isUpi ? 0 : t.amount,
          upiAmount: isUpi ? t.amount : 0,
        };
      });
  }, [db.transactions, selectedDate, agentFilter, memberById]);

  const totals = useMemo(() => {
    const cash = rows.reduce((s, r) => s + r.cashAmount, 0);
    const upi = rows.reduce((s, r) => s + r.upiAmount, 0);
    return {
      cash,
      upi,
      total: cash + upi,
      count: rows.length,
    };
  }, [rows]);

  const isToday = selectedDate === todayISO();

  const handlePrint = () => {
    const agentLabel =
      agentFilter === 'ALL'
        ? 'All Agents & Branch'
        : agentFilter === 'ADMIN'
        ? 'Admin Branch Counter'
        : db.staff.find((s) => s.id === agentFilter)?.fullName ?? agentFilter;

    setPrintDoc({
      title: 'Daywise Collection Report',
      subtitle: `${agentLabel} · ${formatDate(selectedDate)}`,
      fileName: `daywise_collection_${selectedDate}.pdf`,
      amountHighlight: {
        label: 'Total Collection',
        value: formatINR(totals.total, true),
      },
      rows: [
        { label: 'Collection Date', value: formatDate(selectedDate), emphasis: true },
        { label: 'Filter', value: agentLabel },
        { label: 'Total Cash', value: formatINR(totals.cash, true), mono: true },
        { label: 'Total GPay / UPI', value: formatINR(totals.upi, true), mono: true },
        { label: 'Total Entries', value: String(totals.count), mono: true },
      ],
      table: {
        headers: ['Member ID', 'Account / Type', 'Member Name', 'Phone', 'Cash', 'GPay / UPI', 'By'],
        rows: [
          ...rows.map((r) => ({
            cells: [
              r.memberId,
              r.accountLabel,
              r.memberName,
              r.phone,
              r.cashAmount > 0 ? formatINR(r.cashAmount, true) : '—',
              r.upiAmount > 0 ? formatINR(r.upiAmount, true) : '—',
              r.processedBy,
            ],
            rightAlign: [4, 5],
          })),
          {
            cells: [
              'TOTAL',
              '',
              `${totals.count} collections`,
              '',
              formatINR(totals.cash, true),
              formatINR(totals.upi, true),
              '',
            ],
            rightAlign: [4, 5],
          },
        ],
      },
      onExportCSV: () =>
        exportToCSV(
          `daywise_collection_${selectedDate}.csv`,
          ['Date', 'Ref', 'Member ID', 'Account', 'Member Name', 'Phone', 'Cash', 'GPay/UPI', 'By'],
          rows.map((r) => [
            selectedDate,
            r.txn.referenceNo,
            r.memberId,
            r.accountLabel,
            r.memberName,
            r.phone,
            r.cashAmount,
            r.upiAmount,
            r.processedBy,
          ])
        ),
    });
  };

  return (
    <div className="space-y-5">
      {/* Header + Date Selector Above */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif-heading text-xl font-semibold text-[#172E47]">
            Daywise Collection
          </h2>
          <p className="text-xs text-[#5C6B7C] mt-0.5">
            Select any date to view total Cash & GPay / UPI collections across all accounts
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 bg-white border border-[#D8D1C0] rounded px-2.5 py-1.5">
            <Calendar className="w-3.5 h-3.5 text-[#B99A55]" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="text-xs text-[#172E47] focus:outline-none"
            />
          </div>
          <select
            value={agentFilter}
            onChange={(e) => setAgentFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-white border border-[#D8D1C0] rounded text-[#172E47]"
          >
            <option value="ALL">All Agents & Branch</option>
            <option value="ADMIN">Admin Branch Counter</option>
            {db.staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.fullName} ({s.id})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#172E47] hover:bg-[#1E3A5A] rounded"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / PDF
          </button>
        </div>
      </div>

      {/* Collection Summary Card */}
      <div className="rounded-xl bg-gradient-to-br from-[#204569] via-[#133252] to-[#0D233A] p-5 text-white shadow-[0_8px_20px_rgba(17,44,72,0.16)]">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-medium text-white/85">
            {isToday ? "Today's Collection" : 'Collection'} · {formatDate(selectedDate)}
          </p>
          <span className="text-xs font-mono text-[#E0C178]">{totals.count} entries</span>
        </div>
        <p className="font-serif-heading text-3xl font-bold tracking-tight tabular-nums mt-2">
          {formatINR(totals.total, true)}
        </p>
        <div className="mt-3 pt-3 border-t border-white/15 flex flex-wrap items-center gap-6 text-xs text-[#D3DCE6] font-mono">
          <span>Cash: {formatINR(totals.cash, true)}</span>
          <span>GPay / UPI: {formatINR(totals.upi, true)}</span>
        </div>
      </div>

      {/* Collection Table */}
      <div className="bg-white border border-[#E2DAC6] rounded-md overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F8F6EF]/80 border-b border-[#E2DAC6] text-[11px] font-semibold text-[#5C6B7C]">
                <th className="px-4 py-2.5">Ref No.</th>
                <th className="px-4 py-2.5">Member</th>
                <th className="px-4 py-2.5">Phone</th>
                <th className="px-4 py-2.5">Account / Type</th>
                <th className="px-4 py-2.5">Collected By</th>
                <th className="px-4 py-2.5 text-right">Cash</th>
                <th className="px-4 py-2.5 text-right">GPay / UPI</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE4]">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[#5C6B7C]">
                    No collections recorded on {formatDate(selectedDate)}.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.txn.id} className="hover:bg-[#F8F6EF]/50">
                    <td className="px-4 py-2.5 font-mono text-[#172E47] whitespace-nowrap">
                      {r.txn.referenceNo}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <p className="font-medium text-[#172E47]">{r.memberName}</p>
                      <p className="text-[11px] font-mono text-[#5C6B7C]">{r.memberId}</p>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[#5C6B7C] whitespace-nowrap">
                      {r.phone}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[#8C6D2E] whitespace-nowrap">
                      {r.accountLabel}
                    </td>
                    <td className="px-4 py-2.5 text-[#5C6B7C] whitespace-nowrap">
                      {r.processedBy}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-[#172E47] tabular-nums whitespace-nowrap">
                      {r.cashAmount > 0 ? formatINR(r.cashAmount, true) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-[#166534] tabular-nums whitespace-nowrap">
                      {r.upiAmount > 0 ? formatINR(r.upiAmount, true) : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <PrintModal doc={printDoc} onClose={() => setPrintDoc(null)} />
    </div>
  );
};
