import React, { useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, Legend } from 'recharts';
import { useApp } from '../../context/AppContext';
import { useScopedDb } from '../../hooks/useScopedDb';
import { AccountStatus, MemberStatus, TransactionStatus, UserRole } from '../../types';
import { exportToCSV, formatDate, formatINR } from '../../services/format';
import { PrintModal, PrintPayload } from '../common/PrintModal';

const CHART_COLORS = ['#172E47', '#B99A55', '#2D594A', '#6E3B3B'];

export const ReportsPage: React.FC = () => {
  const { session } = useApp();
  const db = useScopedDb();
  const isAdmin = session?.role === UserRole.Admin;
  const [printDoc, setPrintDoc] = useState<PrintPayload | null>(null);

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
    .filter((t) => t.status === TransactionStatus.Completed && t.direction === 'credit')
    .reduce((s, t) => s + t.amount, 0);
  const totalDebits = db.transactions
    .filter((t) => t.status === TransactionStatus.Completed && t.direction === 'debit')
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
                ['Ref', 'Date', 'Member', 'Account', 'Type', 'Direction', 'Amount', 'Status'],
                db.transactions.map((t) => [
                  t.referenceNo,
                  t.dateTime,
                  t.memberName,
                  t.accountNumber,
                  t.type,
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
