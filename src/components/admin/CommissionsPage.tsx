import React, { useMemo, useState } from 'react';
import { Calendar, Download, Printer, Search } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { StaffMember, TransactionStatus, TransactionType } from '../../types';
import { exportToCSV, formatDate, formatINR, todayISO } from '../../services/format';
import { MemberAvatar, StatusText } from '../common/StatusText';
import { PrintModal, PrintPayload } from '../common/PrintModal';

type DateFilterMode = 'all' | 'single' | 'range';

interface StaffCommissionRow {
  staff: StaffMember;
  entries: number;
  cash: number;
  upi: number;
  totalCollection: number;
  commission: number;
}

export const CommissionsPage: React.FC = () => {
  const { db } = useApp();
  const today = todayISO();

  const [dateMode, setDateMode] = useState<DateFilterMode>('all');
  const [singleDate, setSingleDate] = useState(today);
  const [fromDate, setFromDate] = useState(`${today.slice(0, 7)}-01`);
  const [toDate, setToDate] = useState(today);
  const [query, setQuery] = useState('');
  const [printDoc, setPrintDoc] = useState<PrintPayload | null>(null);

  const dateMatches = (dateTime?: string): boolean => {
    const d = (dateTime ?? '').slice(0, 10);
    if (!d) return false;
    if (dateMode === 'all') return true;
    if (dateMode === 'single') return d === singleDate;
    if (fromDate && d < fromDate) return false;
    if (toDate && d > toDate) return false;
    return true;
  };

  const rows = useMemo<StaffCommissionRow[]>(() => {
    const q = query.trim().toLowerCase();
    const creditTxns = db.transactions.filter(
      (t) =>
        t.status === TransactionStatus.Completed &&
        t.type !== TransactionType.Reversal &&
        t.direction === 'credit' &&
        dateMatches(t.dateTime)
    );

    return db.staff
      .filter((s) => {
        if (!q) return true;
        return (
          s.fullName.toLowerCase().includes(q) ||
          s.id.toLowerCase().includes(q) ||
          (s.assignedArea ?? '').toLowerCase().includes(q)
        );
      })
      .map((s) => {
        const staffTxns = creditTxns.filter(
          (t) =>
            t.processedById === s.id || (!t.processedById && t.processedBy === s.fullName)
        );
        let cash = 0;
        let upi = 0;
        let commission = 0;

        for (const t of staffTxns) {
          const amt = Number(t.amount) || 0;
          if (t.paymentMode === 'GPay / UPI') {
            upi += amt;
          } else {
            cash += amt;
          }
          const c =
            t.commissionEarned !== undefined
              ? t.commissionEarned
              : t.accountType === 'LN' || t.type === TransactionType.LoanEMICollection
              ? 0
              : Math.round(((amt * (s.commissionRate || 0)) / 100) * 100) / 100;
          commission += c;
        }

        return {
          staff: s,
          entries: staffTxns.length,
          cash: Math.round(cash * 100) / 100,
          upi: Math.round(upi * 100) / 100,
          totalCollection: Math.round((cash + upi) * 100) / 100,
          commission: Math.round(commission * 100) / 100,
        };
      })
      .sort((a, b) => b.totalCollection - a.totalCollection);
  }, [db.staff, db.transactions, dateMode, singleDate, fromDate, toDate, query]);

  const totals = useMemo(() => {
    return rows.reduce(
      (acc, r) => ({
        entries: acc.entries + r.entries,
        cash: acc.cash + r.cash,
        upi: acc.upi + r.upi,
        totalCollection: acc.totalCollection + r.totalCollection,
        commission: acc.commission + r.commission,
      }),
      { entries: 0, cash: 0, upi: 0, totalCollection: 0, commission: 0 }
    );
  }, [rows]);

  const periodLabel =
    dateMode === 'all'
      ? 'All Dates'
      : dateMode === 'single'
      ? formatDate(singleDate)
      : `${fromDate ? formatDate(fromDate) : 'Start'} to ${toDate ? formatDate(toDate) : 'Today'}`;

  const handleExportCSV = () => {
    exportToCSV(
      `staff_commissions_${today}.csv`,
      [
        'Period',
        'Staff ID',
        'Staff Name',
        'Role',
        'Commission Rate (%)',
        'Entries',
        'Cash Collection',
        'GPay / UPI Collection',
        'Total Collection',
        'Commission Earned',
      ],
      rows.map((r) => [
        periodLabel,
        r.staff.id,
        r.staff.fullName,
        r.staff.staffRole ?? 'Staff',
        r.staff.commissionRate,
        r.entries,
        r.cash,
        r.upi,
        r.totalCollection,
        r.commission,
      ])
    );
  };

  const handlePrint = () => {
    setPrintDoc({
      title: 'Staff Collection & Commission Report',
      subtitle: `Period: ${periodLabel}`,
      fileName: `staff_commissions_${today}.pdf`,
      amountHighlight: {
        label: 'Total Commission',
        value: formatINR(totals.commission, true),
      },
      rows: [
        { label: 'Period', value: periodLabel, emphasis: true },
        { label: 'Cash Collection', value: formatINR(totals.cash, true), mono: true },
        { label: 'GPay / UPI Collection', value: formatINR(totals.upi, true), mono: true },
        { label: 'Total Collection', value: formatINR(totals.totalCollection, true), mono: true, emphasis: true },
        { label: 'Total Commission', value: formatINR(totals.commission, true), mono: true, emphasis: true },
      ],
      table: {
        headers: ['Staff ID', 'Name', 'Rate', 'Entries', 'Cash', 'GPay/UPI', 'Total', 'Commission'],
        rows: [
          ...rows.map((r) => ({
            cells: [
              r.staff.id,
              r.staff.fullName,
              `${r.staff.commissionRate}%`,
              String(r.entries),
              formatINR(r.cash, true),
              formatINR(r.upi, true),
              formatINR(r.totalCollection, true),
              formatINR(r.commission, true),
            ],
            rightAlign: [2, 3, 4, 5, 6, 7],
          })),
          {
            cells: [
              'TOTAL',
              '',
              '',
              String(totals.entries),
              formatINR(totals.cash, true),
              formatINR(totals.upi, true),
              formatINR(totals.totalCollection, true),
              formatINR(totals.commission, true),
            ],
            rightAlign: [3, 4, 5, 6, 7],
          },
        ],
      },
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif-heading text-xl font-semibold text-[#172E47]">
            Staff Collections &amp; Commissions
          </h2>
          <p className="text-xs text-[#5C6B7C] mt-0.5">
            Track each staff/agent&apos;s Cash, GPay / UPI, Total Collection, and Commission earned
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#172E47] bg-[#F8F6EF] border border-[#E2DAC6] hover:border-[#B99A55] rounded whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#172E47] hover:bg-[#1E3A5A] rounded whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Print Report
          </button>
        </div>
      </div>

      {/* Date-wise Filter Bar */}
      <div className="bg-white border border-[#E2DAC6] rounded-md p-3.5 flex flex-wrap items-end gap-3 text-xs">
        <div>
          <label className="block font-medium text-[#5C6B7C] mb-1">Date Filter</label>
          <div className="inline-flex rounded border border-[#D8D1C0] overflow-hidden">
            {(
              [
                ['all', 'All Dates'],
                ['single', 'Single Date'],
                ['range', 'Date Range'],
              ] as [DateFilterMode, string][]
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setDateMode(mode)}
                className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                  dateMode === mode
                    ? 'bg-[#172E47] text-white'
                    : 'bg-white text-[#172E47] hover:bg-[#F8F6EF]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {dateMode === 'single' && (
          <div>
            <label className="block font-medium text-[#5C6B7C] mb-1">Select Date</label>
            <div className="relative">
              <Calendar className="w-3.5 h-3.5 text-[#5C6B7C] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="date"
                value={singleDate}
                onChange={(e) => setSingleDate(e.target.value)}
                className="pl-8 pr-2.5 py-1.5 border border-[#D8D1C0] rounded text-[#172E47] bg-white"
              />
            </div>
          </div>
        )}

        {dateMode === 'range' && (
          <>
            <div>
              <label className="block font-medium text-[#5C6B7C] mb-1">From Date</label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="px-2.5 py-1.5 border border-[#D8D1C0] rounded text-[#172E47] bg-white"
              />
            </div>
            <div>
              <label className="block font-medium text-[#5C6B7C] mb-1">To Date</label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="px-2.5 py-1.5 border border-[#D8D1C0] rounded text-[#172E47] bg-white"
              />
            </div>
          </>
        )}

        <div className="flex-1 min-w-[200px]">
          <label className="block font-medium text-[#5C6B7C] mb-1">Search Staff / Agent</label>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#5C6B7C] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, ID, or area…"
              className="w-full pl-8 pr-3 py-1.5 border border-[#D8D1C0] rounded text-[#172E47] bg-[#F8F6EF]/40"
            />
          </div>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-[#E2DAC6] rounded-md p-4">
          <p className="text-xs font-medium text-[#5C6B7C]">Total Collection</p>
          <p className="font-serif-heading text-xl font-semibold text-[#172E47] tabular-nums mt-1">
            {formatINR(totals.totalCollection, true)}
          </p>
          <p className="text-[11px] text-[#8C6D2E] mt-1">{totals.entries} entries · {periodLabel}</p>
        </div>
        <div className="bg-white border border-[#E2DAC6] rounded-md p-4">
          <p className="text-xs font-medium text-[#5C6B7C]">Cash Collection</p>
          <p className="font-serif-heading text-xl font-semibold text-[#166534] tabular-nums mt-1">
            {formatINR(totals.cash, true)}
          </p>
          <p className="text-[11px] text-[#5C6B7C] mt-1">Cash receipts</p>
        </div>
        <div className="bg-white border border-[#E2DAC6] rounded-md p-4">
          <p className="text-xs font-medium text-[#5C6B7C]">GPay / UPI Collection</p>
          <p className="font-serif-heading text-xl font-semibold text-[#172E47] tabular-nums mt-1">
            {formatINR(totals.upi, true)}
          </p>
          <p className="text-[11px] text-[#5C6B7C] mt-1">Digital receipts</p>
        </div>
        <div className="bg-white border border-[#E2DAC6] rounded-md p-4">
          <p className="text-xs font-medium text-[#5C6B7C]">Total Commission</p>
          <p className="font-serif-heading text-xl font-semibold text-[#8C6D2E] tabular-nums mt-1">
            {formatINR(totals.commission, true)}
          </p>
          <p className="text-[11px] text-[#5C6B7C] mt-1">Across {rows.length} staff/agents</p>
        </div>
      </div>

      {/* Staff Breakdown Table */}
      <div className="bg-white border border-[#E2DAC6] rounded-md overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F8F6EF]/80 border-b border-[#E2DAC6] text-[11px] font-semibold text-[#5C6B7C]">
                <th className="px-4 py-2.5">Staff / Agent</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Rate</th>
                <th className="px-4 py-2.5 text-right">Entries</th>
                <th className="px-4 py-2.5 text-right">Cash</th>
                <th className="px-4 py-2.5 text-right">GPay / UPI</th>
                <th className="px-4 py-2.5 text-right">Total Collection</th>
                <th className="px-4 py-2.5 text-right">Commission</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE4]">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-xs text-[#5C6B7C]">
                    No staff or agents found.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.staff.id} className="hover:bg-[#F8F6EF]/50">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="flex items-center gap-2.5">
                        <MemberAvatar
                          name={r.staff.fullName}
                          color={r.staff.avatarColor}
                          size="sm"
                        />
                        <div>
                          <p className="font-medium text-[#172E47]">{r.staff.fullName}</p>
                          <p className="text-[11px] font-mono text-[#5C6B7C]">
                            {r.staff.id} · {r.staff.staffRole ?? 'Staff'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusText status={r.staff.status} />
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[#5C6B7C] tabular-nums">
                      {r.staff.commissionRate}%
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[#172E47] tabular-nums">
                      {r.entries}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[#166534] tabular-nums whitespace-nowrap">
                      {formatINR(r.cash, true)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[#172E47] tabular-nums whitespace-nowrap">
                      {formatINR(r.upi, true)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-[#172E47] tabular-nums whitespace-nowrap">
                      {formatINR(r.totalCollection, true)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-[#8C6D2E] tabular-nums whitespace-nowrap">
                      {formatINR(r.commission, true)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {rows.length > 0 && (
              <tfoot>
                <tr className="bg-[#F8F6EF] border-t-2 border-[#E2DAC6] font-semibold text-[#172E47]">
                  <td colSpan={3} className="px-4 py-2.5">
                    Total ({rows.length} staff/agents)
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                    {totals.entries}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-[#166534] tabular-nums whitespace-nowrap">
                    {formatINR(totals.cash, true)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                    {formatINR(totals.upi, true)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                    {formatINR(totals.totalCollection, true)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-[#8C6D2E] tabular-nums whitespace-nowrap">
                    {formatINR(totals.commission, true)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      <PrintModal doc={printDoc} onClose={() => setPrintDoc(null)} />
    </div>
  );
};
