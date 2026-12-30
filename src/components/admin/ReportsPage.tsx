import React, { useMemo, useState } from 'react';
import { Download, Printer, FileSpreadsheet } from 'lucide-react';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, Legend } from 'recharts';
import { useApp } from '../../context/AppContext';
import { useScopedDb } from '../../hooks/useScopedDb';
import { AccountStatus, MemberStatus, TransactionStatus, TransactionType, UserRole } from '../../types';
import { exportToCSV, formatDate, formatINR, todayISO } from '../../services/format';
import { PrintModal, PrintPayload } from '../common/PrintModal';

const CHART_COLORS = ['#172E47', '#B99A55', '#2D594A', '#6E3B3B'];

export const ReportsPage: React.FC = () => {
  const { db: fullDb, session } = useApp();
  const db = useScopedDb();
  const isAdmin = session?.role === UserRole.Admin;
  const [printDoc, setPrintDoc] = useState<PrintPayload | null>(null);

  // Agent-Wise Daily Sheet state
  const [sheetDate, setSheetDate] = useState(todayISO());
  const [selectedAgentId, setSelectedAgentId] = useState<string>(
    isAdmin ? fullDb.staff[0]?.id ?? 'ALL' : session?.userId ?? 'ALL'
  );

  const activeAgentLabel = useMemo(() => {
    if (!isAdmin) return `${session?.name ?? 'Agent'} (${session?.userId ?? 'STAFF'})`;
    if (selectedAgentId === 'ALL') return 'All Agents & Branch Counter';
    if (selectedAgentId === 'ADMIN') return 'Admin Branch Counter (ADMIN)';
    const st = fullDb.staff.find((s) => s.id === selectedAgentId);
    return st ? `${st.fullName} (${st.id})` : selectedAgentId;
  }, [isAdmin, selectedAgentId, fullDb.staff, session]);

  const dailySheetRows = useMemo(() => {
    const memberById = new Map(fullDb.members.map((m) => [m.id, m]));
    return db.transactions
      .filter((t) => {
        if (t.status !== TransactionStatus.Completed || t.direction !== 'credit') return false;
        if (!t.dateTime.startsWith(sheetDate)) return false;
        if (!isAdmin) {
          return t.processedById === session?.userId || (!t.processedById && t.processedBy === session?.name);
        }
        if (selectedAgentId === 'ALL') return true;
        if (selectedAgentId === 'ADMIN') {
          return !t.processedById || t.processedById === 'ADMIN';
        }
        return t.processedById === selectedAgentId;
      })
      .map((t) => {
        const mem = memberById.get(t.memberId);
        const isUpi = t.paymentMode === 'GPay / UPI';
        return {
          txn: t,
          memberId: t.memberId,
          accountLabel: `${t.accountType} · ${t.accountNumber}`,
          memberName: t.memberName,
          phone: mem?.mobile || '—',
          cashAmount: isUpi ? 0 : t.amount,
          upiAmount: isUpi ? t.amount : 0,
        };
      });
  }, [db.transactions, fullDb.members, sheetDate, isAdmin, selectedAgentId, session]);

  const sheetTotals = useMemo(() => {
    const totalCash = dailySheetRows.reduce((s, r) => s + r.cashAmount, 0);
    const totalUpi = dailySheetRows.reduce((s, r) => s + r.upiAmount, 0);
    return {
      totalCash,
      totalUpi,
      grandTotal: totalCash + totalUpi,
    };
  }, [dailySheetRows]);

  const printAgentDailySheet = () => {
    setPrintDoc({
      title: 'Agent-Wise Daily Collection Sheet',
      subtitle: `${activeAgentLabel} · ${formatDate(sheetDate)}`,
      amountHighlight: {
        label: 'Total Daily Collection',
        value: formatINR(sheetTotals.grandTotal, true),
      },
      rows: [
        { label: 'Agent Name', value: activeAgentLabel, emphasis: true },
        { label: 'Collection Date', value: formatDate(sheetDate), emphasis: true },
        { label: 'Total Cash Collected', value: formatINR(sheetTotals.totalCash, true), mono: true },
        { label: 'Total GPay / UPI Collected', value: formatINR(sheetTotals.totalUpi, true), mono: true },
        { label: 'Total Receipts', value: String(dailySheetRows.length), mono: true },
      ],
      table: {
        headers: ['Member ID', 'Account / Type', 'Member Name', 'Phone', 'Cash Amount', 'UPI / GPay'],
        rows: [
          ...dailySheetRows.map((r) => ({
            cells: [
              r.memberId,
              r.accountLabel,
              r.memberName,
              r.phone,
              r.cashAmount > 0 ? formatINR(r.cashAmount, true) : '—',
              r.upiAmount > 0 ? formatINR(r.upiAmount, true) : '—',
            ],
            rightAlign: [4, 5],
          })),
          {
            cells: [
              'TOTAL',
              '',
              `${dailySheetRows.length} collections`,
              '',
              formatINR(sheetTotals.totalCash, true),
              formatINR(sheetTotals.totalUpi, true),
            ],
            rightAlign: [4, 5],
          },
        ],
      },
      onExportCSV: () =>
        exportToCSV(
          `daily_sheet_${selectedAgentId}_${sheetDate}.csv`,
          ['Agent', 'Date', 'Member ID', 'Account / Type', 'Member Name', 'Phone', 'Cash Amount', 'UPI / GPay'],
          dailySheetRows.map((r) => [
            activeAgentLabel,
            sheetDate,
            r.memberId,
            r.accountLabel,
            r.memberName,
            r.phone,
            r.cashAmount,
            r.upiAmount,
          ])
        ),
    });
  };

  const totalSB = db.savingsAccounts
    .filter((a) => a.status !== AccountStatus.Closed)
    .reduce((s, a) => s + a.balance, 0);
  const totalMD = db.mdAccounts
    .filter((a) => a.status !== AccountStatus.Closed)
    .reduce((s, a) => s + a.totalCollected, 0);
  const totalFD = db.fdAccounts
    .filter((a) => a.status === AccountStatus.Active)
    .reduce((s, a) => s + a.principalAmount, 0);
  const totalRD = db.rdAccounts
    .filter((a) => a.status === AccountStatus.Active)
    .reduce((s, a) => s + a.totalDeposited, 0);
  const grandTotal = totalSB + totalMD + totalFD + totalRD;

  const pieData = [
    { name: 'Savings', value: totalSB },
    { name: 'Mini Deposits (MD)', value: totalMD },
    { name: 'Fixed Deposits (FD)', value: totalFD },
    { name: 'Recurring (RD)', value: totalRD },
  ].filter((d) => d.value > 0);

  const totalCredits = db.transactions
    .filter(
      (t) =>
        t.status === TransactionStatus.Completed &&
        t.type !== TransactionType.Reversal &&
        t.direction === 'credit'
    )
    .reduce((s, t) => s + t.amount, 0);
  const totalDebits = db.transactions
    .filter(
      (t) =>
        t.status === TransactionStatus.Completed &&
        t.type !== TransactionType.Reversal &&
        t.direction === 'debit'
    )
    .reduce((s, t) => s + t.amount, 0);

  const printSocietySummary = () => {
    setPrintDoc({
      title: 'Society Financial Summary Report',
      subtitle: 'Consolidated deposits & membership overview',
      amountHighlight: { label: 'Total Deposit Portfolio', value: formatINR(grandTotal) },
      rows: [
        { label: 'Total Registered Members', value: String(db.members.length), mono: true },
        {
          label: 'Active Members',
          value: String(db.members.filter((m) => m.status === MemberStatus.Active).length),
          mono: true,
        },
        { label: 'Savings Balance', value: formatINR(totalSB), mono: true },
        { label: 'MD Total Collected', value: formatINR(totalMD), mono: true },
        { label: 'Active FD Principal', value: formatINR(totalFD), mono: true },
        { label: 'Active RD Deposited', value: formatINR(totalRD), mono: true },
        { label: 'Cumulative Credits (Ledger)', value: formatINR(totalCredits), mono: true },
        { label: 'Cumulative Debits (Ledger)', value: formatINR(totalDebits), mono: true },
      ],
      table: {
        headers: ['Product', 'Accounts', 'Corpus (INR)'],
        rows: [
          { cells: ['Savings Accounts', String(db.savingsAccounts.length), formatINR(totalSB)], rightAlign: [1, 2] },
          { cells: ['Daily Savings / Mini Deposits (MD)', String(db.mdAccounts.length), formatINR(totalMD)], rightAlign: [1, 2] },
          { cells: ['Fixed Deposits (FD)', String(db.fdAccounts.length), formatINR(totalFD)], rightAlign: [1, 2] },
          { cells: ['Recurring Deposits (RD)', String(db.rdAccounts.length), formatINR(totalRD)], rightAlign: [1, 2] },
        ],
      },
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif-heading text-xl font-semibold text-[#172E47]">
            Reports & Exports
          </h2>
          <p className="text-xs text-[#5C6B7C] mt-0.5">
            Download CSV registers or print formal PDF summaries
          </p>
        </div>
        <button
          type="button"
          onClick={printSocietySummary}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#172E47] hover:bg-[#1E3A5A] rounded"
        >
          <Printer className="w-3.5 h-3.5" />
          Print Summary Report
        </button>
      </div>

      {/* Portfolio Mix + Key Totals */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white border border-[#E2DAC6] rounded-md p-5">
          <h3 className="font-serif-heading text-base font-semibold text-[#172E47] mb-1">
            Deposit Portfolio Mix
          </h3>
          <p className="text-xs text-[#5C6B7C] mb-4 tabular-nums">
            Total combined corpus: <strong className="text-[#172E47]">{formatINR(grandTotal)}</strong>
          </p>
          <div className="h-64 w-full flex items-center justify-center">
            {pieData.length === 0 ? (
              <p className="text-xs text-[#5C6B7C]">
                No active deposit balances yet. Deposit mix will appear once accounts are funded.
              </p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={92}
                    paddingAngle={2}
                  >
                    {pieData.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val) => formatINR(Number(val))} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-white border border-[#E2DAC6] rounded-md p-5 space-y-3">
          <h3 className="font-serif-heading text-base font-semibold text-[#172E47]">
            Ledger Flow Summary
          </h3>
          <div className="divide-y divide-[#EFECE4] text-xs">
            <div className="py-2.5 flex justify-between">
              <span className="text-[#5C6B7C]">Total Members</span>
              <span className="font-mono font-semibold text-[#172E47]">{db.members.length}</span>
            </div>
            <div className="py-2.5 flex justify-between">
              <span className="text-[#5C6B7C]">Total Savings</span>
              <span className="font-mono font-semibold text-[#172E47]">{formatINR(totalSB)}</span>
            </div>
            <div className="py-2.5 flex justify-between">
              <span className="text-[#5C6B7C]">Total MD</span>
              <span className="font-mono font-semibold text-[#172E47]">{formatINR(totalMD)}</span>
            </div>
            <div className="py-2.5 flex justify-between">
              <span className="text-[#5C6B7C]">Active FD</span>
              <span className="font-mono font-semibold text-[#172E47]">{formatINR(totalFD)}</span>
            </div>
            <div className="py-2.5 flex justify-between">
              <span className="text-[#5C6B7C]">Active RD</span>
              <span className="font-mono font-semibold text-[#172E47]">{formatINR(totalRD)}</span>
            </div>
            <div className="py-2.5 flex justify-between">
              <span className="text-[#5C6B7C]">Completed Credits</span>
              <span className="font-mono font-semibold text-[#166534]">{formatINR(totalCredits)}</span>
            </div>
            <div className="py-2.5 flex justify-between">
              <span className="text-[#5C6B7C]">Completed Debits</span>
              <span className="font-mono font-semibold text-[#991B1B]">{formatINR(totalDebits)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Agent-Wise Daily Collection Sheet */}
      <div className="bg-white border border-[#E2DAC6] rounded-md p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#EFECE4]">
          <div>
            <h3 className="font-serif-heading text-base font-semibold text-[#172E47] flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-[#B99A55]" />
              Agent-Wise Daily Collection Sheet
            </h3>
            <p className="text-xs text-[#5C6B7C] mt-0.5">
              Cash & GPay / UPI breakdown by agent and date with printable PDF sheet
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (
              <select
                value={selectedAgentId}
                onChange={(e) => setSelectedAgentId(e.target.value)}
                className="px-3 py-2 text-xs bg-white border border-[#D8D1C0] rounded text-[#172E47]"
              >
                <option value="ALL">All Agents & Branch</option>
                <option value="ADMIN">Admin Branch Counter</option>
                {fullDb.staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.id})
                  </option>
                ))}
              </select>
            )}
            <input
              type="date"
              value={sheetDate}
              onChange={(e) => setSheetDate(e.target.value)}
              className="px-3 py-2 text-xs bg-white border border-[#D8D1C0] rounded text-[#172E47]"
            />
            <button
              type="button"
              onClick={printAgentDailySheet}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#172E47] hover:bg-[#1E3A5A] rounded"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save PDF Sheet
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3 bg-[#F8F6EF] border border-[#E2DAC6] rounded">
            <p className="text-[#5C6B7C]">Total Cash</p>
            <p className="font-mono text-base font-semibold text-[#172E47] mt-0.5 tabular-nums">
              {formatINR(sheetTotals.totalCash, true)}
            </p>
          </div>
          <div className="p-3 bg-[#F8F6EF] border border-[#E2DAC6] rounded">
            <p className="text-[#5C6B7C]">Total GPay / UPI</p>
            <p className="font-mono text-base font-semibold text-[#166534] mt-0.5 tabular-nums">
              {formatINR(sheetTotals.totalUpi, true)}
            </p>
          </div>
          <div className="p-3 bg-[#F4EBD7]/60 border border-[#D8C7A0] rounded">
            <p className="text-[#5C6B7C]">Grand Total ({dailySheetRows.length} entries)</p>
            <p className="font-mono text-base font-bold text-[#8C6D2E] mt-0.5 tabular-nums">
              {formatINR(sheetTotals.grandTotal, true)}
            </p>
          </div>
        </div>

        {dailySheetRows.length === 0 ? (
          <p className="py-6 text-center text-xs text-[#5C6B7C]">
            No collections recorded for {activeAgentLabel} on {formatDate(sheetDate)}.
          </p>
        ) : (
          <div className="overflow-x-auto border border-[#E2DAC6] rounded">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F8F6EF] border-b border-[#E2DAC6] text-[11px] font-semibold text-[#5C6B7C]">
                  <th className="px-3 py-2">Member ID</th>
                  <th className="px-3 py-2">Type / Account</th>
                  <th className="px-3 py-2">Member Name</th>
                  <th className="px-3 py-2">Phone</th>
                  <th className="px-3 py-2 text-right">Cash Amount</th>
                  <th className="px-3 py-2 text-right">UPI / GPay</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4]">
                {dailySheetRows.map((r) => (
                  <tr key={r.txn.id} className="hover:bg-[#F8F6EF]/50">
                    <td className="px-3 py-2 font-mono text-[#172E47] whitespace-nowrap">
                      {r.memberId}
                    </td>
                    <td className="px-3 py-2 font-mono text-[#5C6B7C] whitespace-nowrap">
                      {r.accountLabel}
                    </td>
                    <td className="px-3 py-2 font-medium text-[#172E47] whitespace-nowrap">
                      {r.memberName}
                    </td>
                    <td className="px-3 py-2 font-mono text-[#5C6B7C] whitespace-nowrap">
                      {r.phone}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-[#172E47] tabular-nums whitespace-nowrap">
                      {r.cashAmount > 0 ? formatINR(r.cashAmount, true) : '—'}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-[#166534] tabular-nums whitespace-nowrap">
                      {r.upiAmount > 0 ? formatINR(r.upiAmount, true) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-[#F4EBD7]/70 border-t-2 border-[#D8C7A0] font-semibold text-[#172E47]">
                  <td colSpan={4} className="px-3 py-2 text-right">
                    Total:
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">
                    {formatINR(sheetTotals.totalCash, true)}
                  </td>
                  <td className="px-3 py-2 text-right font-mono text-[#166534] tabular-nums">
                    {formatINR(sheetTotals.totalUpi, true)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* Downloadable Registers */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            title: 'Member Register',
            desc: isAdmin
              ? `${db.members.length} members with number, login ID & password.`
              : `${db.members.length} members with KYC & nominee references.`,
            onExport: () => {
              if (isAdmin) {
                const credByMember = new Map(
                  db.credentials.map((c) => [c.memberId, c])
                );
                exportToCSV(
                  'member_register.csv',
                  [
                    'Member ID',
                    'Name',
                    'Number',
                    'Login ID',
                    'Password',
                    'City',
                    'Type',
                    'Joining Date',
                    'KYC',
                    'Status',
                  ],
                  db.members.map((m) => {
                    const cred = credByMember.get(m.id);
                    return [
                      m.id,
                      m.fullName,
                      m.mobile,
                      m.email || cred?.email || '',
                      cred?.password ?? '',
                      m.city,
                      m.membershipType,
                      formatDate(m.joiningDate),
                      m.kycStatus,
                      m.status,
                    ];
                  })
                );
                return;
              }
              exportToCSV(
                'member_register.csv',
                ['Member ID', 'Name', 'Mobile', 'City', 'Type', 'Joining Date', 'KYC', 'Status'],
                db.members.map((m) => [
                  m.id,
                  m.fullName,
                  m.mobile,
                  m.city,
                  m.membershipType,
                  formatDate(m.joiningDate),
                  m.kycStatus,
                  m.status,
                ])
              );
            },
          },
          {
            title: 'Savings Balances',
            desc: `${db.savingsAccounts.length} savings accounts and balances.`,
            onExport: () =>
              exportToCSV(
                'savings_balances.csv',
                ['Account No', 'Member ID', 'Opened', 'Rate', 'Balance', 'Status'],
                db.savingsAccounts.map((a) => [
                  a.accountNumber,
                  a.memberId,
                  a.openingDate,
                  a.interestRate,
                  a.balance,
                  a.status,
                ])
              ),
          },
          {
            title: 'FD & RD Register',
            desc: `${db.fdAccounts.length} FDs and ${db.rdAccounts.length} RDs.`,
            onExport: () =>
              exportToCSV(
                'fd_rd_register.csv',
                ['Type', 'Account No', 'Member ID', 'Amount', 'Rate', 'Maturity Date', 'Maturity Amt', 'Status'],
                [
                  ...db.fdAccounts.map((f) => [
                    'FD',
                    f.accountNumber,
                    f.memberId,
                    f.principalAmount,
                    f.interestRate,
                    f.maturityDate,
                    f.maturityAmount,
                    f.status,
                  ]),
                  ...db.rdAccounts.map((r) => [
                    'RD',
                    r.accountNumber,
                    r.memberId,
                    r.totalDeposited,
                    r.interestRate,
                    r.maturityDate,
                    r.maturityAmount,
                    r.status,
                  ]),
                ]
              ),
          },
          {
            title: 'Full Transaction Ledger',
            desc: `${db.transactions.length} recorded financial entries.`,
            onExport: () =>
              exportToCSV(
                'full_ledger.csv',
                ['Ref', 'Date', 'Member', 'Account', 'Type', 'Payment Mode', 'Direction', 'Amount', 'Status'],
                db.transactions.map((t) => [
                  t.referenceNo,
                  t.dateTime,
                  t.memberName,
                  t.accountNumber,
                  t.type,
                  t.paymentMode ?? 'Cash',
                  t.direction,
                  t.amount,
                  t.status,
                ])
              ),
          },
        ].map((item) => (
          <div
            key={item.title}
            className="bg-white border border-[#E2DAC6] rounded-md p-4 flex flex-col justify-between gap-4"
          >
            <div>
              <h4 className="font-serif-heading text-sm font-semibold text-[#172E47]">
                {item.title}
              </h4>
              <p className="text-xs text-[#5C6B7C] mt-1">{item.desc}</p>
            </div>
            <button
              type="button"
              onClick={item.onExport}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#172E47] bg-[#F8F6EF] border border-[#E2DAC6] hover:border-[#B99A55] rounded"
            >
              <Download className="w-3.5 h-3.5" />
              Download CSV
            </button>
          </div>
        ))}
      </div>

      <PrintModal doc={printDoc} onClose={() => setPrintDoc(null)} />
    </div>
  );
};
