import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Search, BookOpen, Printer, IndianRupee, Trash2, AlertTriangle, ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useScopedDb } from '../../hooks/useScopedDb';
import { LoanFrequency, LoanTenureUnit, PaymentMode, PersonalLoan, TransactionRecord, UserRole } from '../../types';
import { formatDate, formatDateTime, formatINR, todayISO } from '../../services/format';
import { StatusText } from '../common/StatusText';
import { Modal, PasswordConfirmDialog } from '../common/Modal';
import { EmptyState } from '../common/EmptyState';
import { PrintModal, PrintPayload } from '../common/PrintModal';
import { PaymentModeSelector } from '../common/PaymentModeSelector';

export const LoansPage: React.FC = () => {
  const { session, issuePersonalLoan, collectLoanEMI, addLoanPenalty, deletePersonalLoan, notify } = useApp();
  const db = useScopedDb();
  const loans = db.loans ?? [];

  const [query, setQuery] = useState('');
  const [openModal, setOpenModal] = useState(false);
  const [memberId, setMemberId] = useState(db.members[0]?.id ?? '');

  useEffect(() => {
    if (!memberId && db.members.length > 0) {
      setMemberId(db.members[0].id);
    } else if (memberId && !db.members.some((m) => m.id === memberId)) {
      setMemberId(db.members[0]?.id ?? '');
    }
  }, [db.members, memberId]);

  const [principalAmount, setPrincipalAmount] = useState('25000');
  const [issuedDate, setIssuedDate] = useState(todayISO());
  const [tenureValue, setTenureValue] = useState('12');
  const [tenureUnit, setTenureUnit] = useState<LoanTenureUnit>('Months');
  const [repaymentFrequency, setRepaymentFrequency] = useState<LoanFrequency>('Monthly');
  const [interestRate, setInterestRate] = useState('14');
  const [disbursalMode, setDisbursalMode] = useState<PaymentMode>('Cash');
  const [remarks, setRemarks] = useState('');

  const [selectedLoanId, setSelectedLoanId] = useState<string | null>(null);
  const [emiInput, setEmiInput] = useState('');
  const [emiDate, setEmiDate] = useState(todayISO());
  const [emiMode, setEmiMode] = useState<PaymentMode>('Cash');
  const [emiRemarks, setEmiRemarks] = useState('');
  const [confirmDeleteLoan, setConfirmDeleteLoan] = useState<PersonalLoan | null>(null);
  const [penaltyLoan, setPenaltyLoan] = useState<PersonalLoan | null>(null);
  const [penaltyInput, setPenaltyInput] = useState('');
  const [penaltyDate, setPenaltyDate] = useState(todayISO());
  const [penaltyRemarks, setPenaltyRemarks] = useState('');
  const [printDoc, setPrintDoc] = useState<PrintPayload | null>(null);

  const activeLoan = useMemo(
    () => (selectedLoanId ? loans.find((l) => l.id === selectedLoanId) ?? null : null),
    [loans, selectedLoanId]
  );

  const openLedgerModal = (loan: PersonalLoan) => {
    setSelectedLoanId(loan.id);
    const defaultEmi = Math.min(loan.emiAmount, loan.remainingBalance);
    setEmiInput(String(defaultEmi > 0 ? defaultEmi : ''));
    setEmiDate(todayISO());
    setEmiMode('Cash');
    setEmiRemarks('');
  };

  const openPenaltyModal = (loan: PersonalLoan) => {
    setPenaltyLoan(loan);
    const defaultPenalty = db.settings.loanPenaltyAmount ?? 0;
    setPenaltyInput(defaultPenalty > 0 ? String(defaultPenalty) : '');
    setPenaltyDate(todayISO());
    setPenaltyRemarks('');
  };

  const handleAddPenalty = (e: React.FormEvent) => {
    e.preventDefault();
    if (!penaltyLoan) return;
    const res = addLoanPenalty({
      loanId: penaltyLoan.id,
      amount: Number(penaltyInput) || 0,
      date: penaltyDate,
      remarks: penaltyRemarks,
    });
    if (!res.ok) {
      notify(res.error || 'Could not add penalty.', 'error');
      return;
    }
    setPenaltyLoan(null);
  };

  const calcPrincipal = Number(principalAmount) || 0;
  const calcRate = Number(interestRate) || 0;
  const calcTenureVal = Math.max(1, Number(tenureValue) || 1);
  const calcYears =
    tenureUnit === 'Days'
      ? calcTenureVal / 365
      : tenureUnit === 'Weeks'
      ? calcTenureVal / 52
      : tenureUnit === 'Years'
      ? calcTenureVal
      : calcTenureVal / 12;
  const calcTenureMonths =
    tenureUnit === 'Days'
      ? Math.max(1, Math.round(calcTenureVal / 30))
      : tenureUnit === 'Weeks'
      ? Math.max(1, Math.round(calcTenureVal / 4))
      : tenureUnit === 'Years'
      ? calcTenureVal * 12
      : calcTenureVal;
  const calcInstallments =
    repaymentFrequency === 'Daily'
      ? tenureUnit === 'Days'
        ? calcTenureVal
        : tenureUnit === 'Weeks'
        ? calcTenureVal * 7
        : tenureUnit === 'Years'
        ? calcTenureVal * 365
        : calcTenureVal * 30
      : repaymentFrequency === 'Weekly'
      ? tenureUnit === 'Days'
        ? Math.max(1, Math.round(calcTenureVal / 7))
        : tenureUnit === 'Weeks'
        ? calcTenureVal
        : tenureUnit === 'Years'
        ? calcTenureVal * 52
        : calcTenureVal * 4
      : calcTenureMonths;
  const calcInterest = Math.round(calcPrincipal * (calcRate / 100) * calcYears * 100) / 100;
  const calcPayable = Math.round((calcPrincipal + calcInterest) * 100) / 100;
  const calcEmi = Math.round((calcPayable / Math.max(1, calcInstallments)) * 100) / 100;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return loans;
    return loans.filter((l) => {
      const m = db.members.find((mem) => mem.id === l.memberId);
      return (
        l.loanNumber.toLowerCase().includes(q) ||
        l.memberId.toLowerCase().includes(q) ||
        (m?.fullName.toLowerCase().includes(q) ?? false)
      );
    });
  }, [loans, db.members, query]);

  const loanTransactions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return db.transactions.filter((t) => {
      if (t.accountType !== 'LN') return false;
      if (!q) return true;
      return (
        t.referenceNo.toLowerCase().includes(q) ||
        t.accountNumber.toLowerCase().includes(q) ||
        t.memberId.toLowerCase().includes(q) ||
        t.memberName.toLowerCase().includes(q)
      );
    });
  }, [db.transactions, query]);

  const printLoanTransaction = (t: TransactionRecord) => {
    setPrintDoc({
      title: 'Loan Transaction Receipt',
      referenceNo: t.referenceNo,
      issuedAt: t.dateTime,
      amountHighlight: {
        label: `${t.type} (${t.direction === 'credit' ? 'Credit' : 'Debit'})`,
        value: formatINR(t.amount, true),
      },
      rows: [
        { label: 'Reference No.', value: t.referenceNo, mono: true, emphasis: true },
        { label: 'Loan Number', value: t.accountNumber, mono: true, emphasis: true },
        { label: 'Member Name', value: t.memberName, emphasis: true },
        { label: 'Member ID', value: t.memberId, mono: true },
        { label: 'Payment Mode', value: t.paymentMode ?? 'Cash' },
        {
          label: 'Balance After',
          value: t.balanceAfter !== undefined ? formatINR(t.balanceAfter, true) : '—',
          mono: true,
        },
        { label: 'Processed By', value: t.processedBy },
        { label: 'Remarks', value: t.remarks ?? '—' },
      ],
    });
  };

  const handleIssueLoan = (e: React.FormEvent) => {
    e.preventDefault();
    const res = issuePersonalLoan({
      memberId,
      principalAmount: calcPrincipal,
      interestRate: calcRate,
      tenureMonths: calcTenureMonths,
      tenureValue: calcTenureVal,
      tenureUnit,
      repaymentFrequency,
      issuedDate,
      paymentMode: disbursalMode,
      remarks,
    });
    if (!res.ok || !res.loan) {
      notify(res.error || 'Could not issue loan.', 'error');
      return;
    }
    setOpenModal(false);
    setRemarks('');
    const loan = res.loan;
    const m = db.members.find((x) => x.id === loan.memberId);
    setPrintDoc({
      title: 'Personal Loan Disbursal Receipt',
      referenceNo: res.txn?.referenceNo ?? loan.loanNumber,
      amountHighlight: { label: 'Loan Issued Amount', value: formatINR(loan.principalAmount, true) },
      rows: [
        { label: 'Loan Number', value: loan.loanNumber, mono: true, emphasis: true },
        { label: 'Member Name', value: m?.fullName ?? loan.memberId, emphasis: true },
        { label: 'Member ID', value: loan.memberId, mono: true },
        { label: 'Loan Issued On', value: formatDate(loan.issuedDate) },
        { label: 'Tenure', value: `${loan.tenureValue ?? loan.tenureMonths} ${loan.tenureUnit ?? 'Months'}` },
        { label: 'Repayment', value: loan.repaymentFrequency ?? 'Monthly' },
        { label: 'Interest Rate', value: `${loan.interestRate}% p.a.` },
        { label: `${loan.repaymentFrequency ?? 'Monthly'} EMI`, value: formatINR(loan.emiAmount, true), mono: true },
        { label: 'Total Payable', value: formatINR(loan.totalPayable, true), mono: true, emphasis: true },
      ],
    });
  };

  const handleCollectEMI = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLoan) return;
    const amt = Number(emiInput);
    const res = collectLoanEMI({
      loanId: activeLoan.id,
      amount: amt,
      paymentMode: emiMode,
      date: emiDate,
      remarks: emiRemarks,
    });
    if (!res.ok || !res.txn) {
      notify(res.error || 'Could not collect EMI.', 'error');
      return;
    }
    setEmiRemarks('');
    const nextRem = res.txn.balanceAfter ?? 0;
    const nextDefault = Math.min(activeLoan.emiAmount, nextRem);
    setEmiInput(nextDefault > 0 ? String(nextDefault) : '');
    setPrintDoc({
      title: 'Personal Loan EMI Receipt',
      referenceNo: res.txn.referenceNo,
      amountHighlight: { label: 'EMI Collected', value: formatINR(res.txn.amount, true) },
      rows: [
        { label: 'Loan Number', value: activeLoan.loanNumber, mono: true, emphasis: true },
        { label: 'Member Name', value: res.txn.memberName, emphasis: true },
        { label: 'Payment Mode', value: res.txn.paymentMode ?? 'Cash' },
        { label: 'Remaining Balance', value: formatINR(nextRem, true), mono: true, emphasis: true },
        { label: 'Collected By', value: res.txn.processedBy },
      ],
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif-heading text-xl font-semibold text-[#172E47]">
            Personal Loans
          </h2>
          <p className="text-xs text-[#5C6B7C] mt-0.5">
            Issue personal loans with tenure & percentage, view loan ledger, and collect custom EMI
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpenModal(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#172E47] hover:bg-[#1E3A5A] rounded"
        >
          <Plus className="w-3.5 h-3.5" />
          Issue Personal Loan
        </button>
      </div>

      <div className="bg-white border border-[#E2DAC6] rounded-md p-3.5">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-[#5C6B7C] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search loan number, member ID, or name…"
            className="w-full pl-9 pr-3 py-2 text-xs bg-[#F8F6EF]/50 border border-[#D8D1C0] rounded text-[#172E47]"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No personal loans issued yet"
          description="Issue a personal loan for any registered member to track tenure, interest, ledger, and EMI collections."
          actionLabel="Issue Personal Loan"
          onAction={() => setOpenModal(true)}
        />
      ) : (
        <div className="bg-white border border-[#E2DAC6] rounded-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F8F6EF]/80 border-b border-[#E2DAC6] text-[11px] font-semibold text-[#5C6B7C]">
                  <th className="px-4 py-2.5">Loan No.</th>
                  <th className="px-4 py-2.5">Member</th>
                  <th className="px-4 py-2.5">Issued On</th>
                  <th className="px-4 py-2.5">Tenure & Rate</th>
                  <th className="px-4 py-2.5 text-right">Principal</th>
                  <th className="px-4 py-2.5 text-right">EMI</th>
                  <th className="px-4 py-2.5 text-right">Remaining</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4]">
                {filtered.map((loan) => {
                  const member = db.members.find((m) => m.id === loan.memberId);
                  return (
                    <tr key={loan.id} className="hover:bg-[#F8F6EF]/50">
                      <td className="px-4 py-3 font-mono font-medium text-[#172E47] whitespace-nowrap">
                        {loan.loanNumber}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-medium text-[#172E47]">{member?.fullName ?? loan.memberId}</p>
                        <p className="font-mono text-[11px] text-[#5C6B7C]">{loan.memberId}</p>
                      </td>
                      <td className="px-4 py-3 text-[#5C6B7C] whitespace-nowrap">
                        {formatDate(loan.issuedDate)}
                      </td>
                      <td className="px-4 py-3 text-[#172E47] whitespace-nowrap">
                        {loan.tenureValue ?? loan.tenureMonths} {loan.tenureUnit ?? 'Months'} ({loan.repaymentFrequency ?? 'Monthly'}) @ {loan.interestRate}% p.a.
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {formatINR(loan.principalAmount, true)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[#8C6D2E] tabular-nums whitespace-nowrap">
                        {formatINR(loan.emiAmount, true)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-[#172E47] tabular-nums whitespace-nowrap">
                        <div>{formatINR(loan.remainingBalance, true)}</div>
                        {(loan.penaltyAmount ?? 0) > 0 && (
                          <div className="text-[10px] font-normal text-[#991B1B]">
                            Penalty: {formatINR(loan.penaltyAmount ?? 0, true)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <StatusText status={loan.status} />
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openLedgerModal(loan)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-white bg-[#172E47] hover:bg-[#1E3A5A] rounded"
                          >
                            <BookOpen className="w-3 h-3" />
                            Ledger & Collect EMI
                          </button>
                          {session?.role === UserRole.Admin && (
                            <button
                              type="button"
                              onClick={() => openPenaltyModal(loan)}
                              title="Add Penalty"
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#991B1B] border border-[#DC2626]/40 hover:bg-[#FEF2F2] rounded"
                            >
                              <AlertTriangle className="w-3 h-3" />
                              Penalty
                            </button>
                          )}
                          {session?.role === UserRole.Admin && (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteLoan(loan)}
                              title="Delete loan"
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

      {/* Loan Transactions Section */}
      <div className="bg-white border border-[#E2DAC6] rounded-md overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E2DAC6] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-serif-heading text-base font-semibold text-[#172E47]">
              Loan Transactions
            </h3>
            <p className="text-[11px] text-[#5C6B7C]">
              All personal loan disbursals, EMI collections, penalties, and reversals ({loanTransactions.length})
            </p>
          </div>
        </div>
        {loanTransactions.length === 0 ? (
          <p className="px-5 py-8 text-center text-xs text-[#5C6B7C]">
            No loan transactions recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F8F6EF]/80 border-b border-[#E2DAC6] text-[11px] font-semibold text-[#5C6B7C]">
                  <th className="px-4 py-2.5">Reference</th>
                  <th className="px-4 py-2.5">Date & Time</th>
                  <th className="px-4 py-2.5">Member</th>
                  <th className="px-4 py-2.5">Loan No.</th>
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5">Mode</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Amount</th>
                  <th className="px-4 py-2.5 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4]">
                {loanTransactions.map((t) => (
                  <tr key={t.id} className="hover:bg-[#F8F6EF]/50">
                    <td className="px-4 py-2.5 font-mono text-[#172E47] whitespace-nowrap">
                      {t.referenceNo}
                    </td>
                    <td className="px-4 py-2.5 text-[#5C6B7C] whitespace-nowrap">
                      {formatDateTime(t.dateTime)}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <p className="font-medium text-[#172E47]">{t.memberName}</p>
                      <p className="font-mono text-[11px] text-[#5C6B7C]">{t.memberId}</p>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[#172E47] whitespace-nowrap">
                      {t.accountNumber}
                    </td>
                    <td className="px-4 py-2.5 text-[#172E47] whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        {t.direction === 'credit' ? (
                          <ArrowDownLeft className="w-3.5 h-3.5 text-[#166534]" />
                        ) : (
                          <ArrowUpRight className="w-3.5 h-3.5 text-[#991B1B]" />
                        )}
                        {t.type}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-[#5C6B7C] whitespace-nowrap">
                      {t.paymentMode ?? 'Cash'}
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusText status={t.status} />
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                        t.direction === 'credit' ? 'text-[#166534]' : 'text-[#991B1B]'
                      }`}
                    >
                      {t.direction === 'credit' ? '+' : '−'}
                      {formatINR(t.amount, true)}
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => printLoanTransaction(t)}
                        title="Print Receipt"
                        className="p-1.5 text-[#5C6B7C] hover:text-[#172E47] hover:bg-[#F8F6EF] rounded"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Issue Personal Loan Modal */}
      <Modal
        open={openModal}
        onClose={() => setOpenModal(false)}
        title="Issue Personal Loan"
        subtitle="Set loan issued date, tenure, and interest percentage"
        size="md"
      >
        <form onSubmit={handleIssueLoan} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium text-[#172E47] mb-1">Select Member *</label>
            <select
              value={memberId}
              disabled={db.members.length === 0}
              onChange={(e) => setMemberId(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-[#D8D1C0] rounded text-[#172E47] disabled:bg-[#F8F6EF]"
            >
              {db.members.length === 0 ? (
                <option value="">No registered members yet</option>
              ) : (
                db.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id} — {m.fullName}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Loan Amount (INR) *</label>
              <input
                type="number"
                required
                min={100}
                value={principalAmount}
                onChange={(e) => setPrincipalAmount(e.target.value)}
                className="w-full px-3 py-2 font-mono border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Loan Issued On *</label>
              <input
                type="date"
                required
                value={issuedDate}
                onChange={(e) => setIssuedDate(e.target.value)}
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Repayment Frequency *</label>
              <select
                value={repaymentFrequency}
                onChange={(e) => setRepaymentFrequency(e.target.value as LoanFrequency)}
                className="w-full px-3 py-2 bg-white border border-[#D8D1C0] rounded text-[#172E47]"
              >
                <option value="Daily">Daily</option>
                <option value="Weekly">Weekly</option>
                <option value="Monthly">Monthly</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Tenure *</label>
              <div className="flex gap-2">
                <input
                  type="number"
                  required
                  min={1}
                  max={500}
                  value={tenureValue}
                  onChange={(e) => setTenureValue(e.target.value)}
                  className="w-24 px-3 py-2 font-mono border border-[#D8D1C0] rounded text-[#172E47]"
                />
                <select
                  value={tenureUnit}
                  onChange={(e) => setTenureUnit(e.target.value as LoanTenureUnit)}
                  className="flex-1 px-3 py-2 bg-white border border-[#D8D1C0] rounded text-[#172E47]"
                >
                  <option value="Days">Days</option>
                  <option value="Weeks">Weeks</option>
                  <option value="Months">Months</option>
                  <option value="Years">Years</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">
                Interest Percentage (% p.a.) *
              </label>
              <input
                type="number"
                required
                min={0}
                step="0.1"
                value={interestRate}
                onChange={(e) => setInterestRate(e.target.value)}
                className="w-full px-3 py-2 font-mono border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>
            <div className="sm:col-span-2">
              <PaymentModeSelector
                value={disbursalMode}
                onChange={setDisbursalMode}
                label="Disbursal Mode"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium text-[#172E47] mb-1">Remarks</label>
              <input
                type="text"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Optional loan purpose or note"
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>
          </div>

          <div className="p-3.5 bg-[#F8F6EF] border border-[#E2DAC6] rounded grid grid-cols-3 gap-3 text-center">
            <div>
              <p className="text-[11px] text-[#5C6B7C]">Total Interest</p>
              <p className="font-mono font-semibold text-[#172E47] mt-0.5">
                {formatINR(calcInterest, true)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#5C6B7C]">Total Payable</p>
              <p className="font-mono font-semibold text-[#172E47] mt-0.5">
                {formatINR(calcPayable, true)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#5C6B7C]">{repaymentFrequency} EMI</p>
              <p className="font-mono font-bold text-[#8C6D2E] mt-0.5">
                {formatINR(calcEmi, true)}
              </p>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#EFECE4]">
            <button
              type="button"
              onClick={() => setOpenModal(false)}
              className="px-4 py-2 border border-[#DED8C9] rounded text-[#172E47]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!memberId || db.members.length === 0}
              className="px-5 py-2 bg-[#172E47] text-white font-medium rounded hover:bg-[#1E3A5A] disabled:opacity-50"
            >
              Issue Personal Loan
            </button>
          </div>
        </form>
      </Modal>

      {/* Loan Ledger & Collect EMI Modal */}
      <Modal
        open={!!activeLoan}
        onClose={() => setSelectedLoanId(null)}
        title={`Personal Loan Ledger · ${activeLoan?.loanNumber ?? ''}`}
        subtitle={
          activeLoan
            ? `Issued On: ${formatDate(activeLoan.issuedDate)} · ${activeLoan.tenureMonths}m @ ${
                activeLoan.interestRate
              }% p.a.`
            : ''
        }
        size="xl"
        footer={
          activeLoan && (
            <button
              type="button"
              onClick={() =>
                setPrintDoc({
                  title: 'Personal Loan Ledger Statement',
                  referenceNo: activeLoan.loanNumber,
                  amountHighlight: {
                    label: 'Remaining Balance',
                    value: formatINR(activeLoan.remainingBalance, true),
                  },
                  rows: [
                    { label: 'Loan Number', value: activeLoan.loanNumber, mono: true, emphasis: true },
                    { label: 'Issued On', value: formatDate(activeLoan.issuedDate) },
                    { label: 'Principal', value: formatINR(activeLoan.principalAmount, true), mono: true },
                    { label: 'Rate & Tenure', value: `${activeLoan.interestRate}% p.a. · ${activeLoan.tenureMonths}m` },
                    { label: 'Total Paid', value: formatINR(activeLoan.totalPaid, true), mono: true },
                    { label: 'Remaining', value: formatINR(activeLoan.remainingBalance, true), mono: true, emphasis: true },
                  ],
                  table: {
                    headers: ['Date', 'Ref No', 'Mode', 'Amount Paid', 'Balance After', 'Remarks'],
                    rows: activeLoan.payments.map((p) => ({
                      cells: [
                        formatDate(p.dateTime),
                        p.referenceNo,
                        p.paymentMode ?? 'Cash',
                        formatINR(p.amount, true),
                        formatINR(p.balanceAfter, true),
                        p.remarks ?? '—',
                      ],
                      rightAlign: [3, 4],
                    })),
                  },
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#172E47] rounded"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Download PDF Ledger
            </button>
          )
        }
      >
        {activeLoan && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 bg-[#F8F6EF] border border-[#E2DAC6] rounded">
                <p className="text-[11px] text-[#5C6B7C]">Principal</p>
                <p className="font-mono font-semibold text-[#172E47] mt-0.5">
                  {formatINR(activeLoan.principalAmount, true)}
                </p>
              </div>
              <div className="p-3 bg-[#F8F6EF] border border-[#E2DAC6] rounded">
                <p className="text-[11px] text-[#5C6B7C]">Total Payable</p>
                <p className="font-mono font-semibold text-[#172E47] mt-0.5">
                  {formatINR(activeLoan.totalPayable, true)}
                </p>
                {(activeLoan.penaltyAmount ?? 0) > 0 && (
                  <p className="text-[10px] text-[#991B1B] mt-0.5">
                    Incl. Penalty: {formatINR(activeLoan.penaltyAmount ?? 0, true)}
                  </p>
                )}
              </div>
              <div className="p-3 bg-[#F0FDF4] border border-[#BBF7D0] rounded">
                <p className="text-[11px] text-[#5C6B7C]">Total Paid</p>
                <p className="font-mono font-semibold text-[#166534] mt-0.5">
                  {formatINR(activeLoan.totalPaid, true)}
                </p>
              </div>
              <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded">
                <p className="text-[11px] text-[#5C6B7C]">Remaining Balance</p>
                <p className="font-mono font-bold text-[#991B1B] mt-0.5">
                  {formatINR(activeLoan.remainingBalance, true)}
                </p>
              </div>
            </div>

            {/* Collect EMI Form with Editable Amount Text Box */}
            {activeLoan.remainingBalance > 0 && (
              <form
                onSubmit={handleCollectEMI}
                className="p-4 bg-[#FAF6ED] border border-[#E2DAC6] rounded space-y-3"
              >
                <h4 className="font-semibold text-[#172E47] flex items-center gap-1.5">
                  <IndianRupee className="w-3.5 h-3.5 text-[#8C6D2E]" />
                  Collect EMI (Editable Amount)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block font-medium text-[#172E47] mb-1">
                      EMI Amount (INR) *
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      required
                      value={emiInput}
                      onChange={(e) => setEmiInput(e.target.value)}
                      placeholder="Enter custom EMI amount"
                      className="w-full px-3 py-2 font-mono bg-white border border-[#D8D1C0] rounded text-[#172E47]"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-[#172E47] mb-1">Collection Date</label>
                    <input
                      type="date"
                      value={emiDate}
                      onChange={(e) => setEmiDate(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-[#D8D1C0] rounded text-[#172E47]"
                    />
                  </div>
                  <div>
                    <PaymentModeSelector value={emiMode} onChange={setEmiMode} />
                  </div>
                  <div>
                    <label className="block font-medium text-[#172E47] mb-1">Remarks</label>
                    <input
                      type="text"
                      value={emiRemarks}
                      onChange={(e) => setEmiRemarks(e.target.value)}
                      placeholder="Optional note"
                      className="w-full px-3 py-2 bg-white border border-[#D8D1C0] rounded text-[#172E47]"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-4 py-2 bg-[#166534] hover:bg-[#14532D] text-white font-medium rounded"
                  >
                    Collect EMI
                  </button>
                </div>
              </form>
            )}

            {/* Loan Ledger Table */}
            <div className="overflow-x-auto border border-[#E2DAC6] rounded">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8F6EF] border-b border-[#E2DAC6] text-[11px] font-semibold text-[#5C6B7C]">
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Ref No.</th>
                    <th className="px-3 py-2">Mode</th>
                    <th className="px-3 py-2 text-right">Amount Paid</th>
                    <th className="px-3 py-2 text-right">Balance After</th>
                    <th className="px-3 py-2">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE4]">
                  {activeLoan.payments.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-6 text-center text-[#5C6B7C]">
                        No EMI payments collected yet.
                      </td>
                    </tr>
                  ) : (
                    activeLoan.payments.map((p) => (
                      <tr key={p.id}>
                        <td className="px-3 py-2 text-[#5C6B7C] whitespace-nowrap">
                          {formatDate(p.dateTime)}
                        </td>
                        <td className="px-3 py-2 font-mono text-[#172E47] whitespace-nowrap">
                          {p.referenceNo}
                        </td>
                        <td className="px-3 py-2 text-[#8C6D2E] whitespace-nowrap">
                          {p.entryType === 'penalty' ? (
                            <span className="text-[#991B1B] font-medium">Penalty</span>
                          ) : (
                            p.paymentMode ?? 'Cash'
                          )}
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-mono font-semibold tabular-nums ${
                            p.entryType === 'penalty' ? 'text-[#991B1B]' : 'text-[#166534]'
                          }`}
                        >
                          {p.entryType === 'penalty' ? `+${formatINR(p.amount, true)}` : formatINR(p.amount, true)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-[#172E47] tabular-nums">
                          {formatINR(p.balanceAfter, true)}
                        </td>
                        <td className="px-3 py-2 text-[#5C6B7C]">{p.remarks ?? '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={!!penaltyLoan}
        onClose={() => setPenaltyLoan(null)}
        title={`Add Loan Penalty · ${penaltyLoan?.loanNumber ?? ''}`}
        subtitle={
          penaltyLoan
            ? `Current Remaining: ${formatINR(penaltyLoan.remainingBalance, true)}`
            : ''
        }
        size="sm"
      >
        {penaltyLoan && (
          <form onSubmit={handleAddPenalty} className="space-y-4 text-xs">
            <div>
              <label className="block font-medium text-[#172E47] mb-1">
                Penalty Amount (INR) *
              </label>
              <input
                type="number"
                required
                min={1}
                step="0.01"
                value={penaltyInput}
                onChange={(e) => setPenaltyInput(e.target.value)}
                placeholder="Enter penalty amount"
                className="w-full px-3 py-2 text-sm font-mono border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Date</label>
              <input
                type="date"
                value={penaltyDate}
                onChange={(e) => setPenaltyDate(e.target.value)}
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Remarks</label>
              <input
                type="text"
                value={penaltyRemarks}
                onChange={(e) => setPenaltyRemarks(e.target.value)}
                placeholder="e.g. Late EMI penalty"
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>
            <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded flex justify-between font-semibold text-[#991B1B]">
              <span>New Remaining Balance:</span>
              <span className="font-mono">
                {formatINR(penaltyLoan.remainingBalance + (Number(penaltyInput) || 0), true)}
              </span>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#EFECE4]">
              <button
                type="button"
                onClick={() => setPenaltyLoan(null)}
                className="px-4 py-2 border border-[#DED8C9] rounded text-[#172E47]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-[#991B1B] hover:bg-[#7F1D1D] text-white font-medium rounded"
              >
                Add Penalty
              </button>
            </div>
          </form>
        )}
      </Modal>

      <PasswordConfirmDialog
        open={!!confirmDeleteLoan}
        onClose={() => setConfirmDeleteLoan(null)}
        onConfirm={async (password) => {
          if (!confirmDeleteLoan) return { ok: false, error: 'No loan selected.' };
          return deletePersonalLoan(confirmDeleteLoan.id, password);
        }}
        title="Delete Personal Loan?"
        description={`This will permanently delete Personal Loan ${confirmDeleteLoan?.loanNumber ?? ''}. Enter your Admin password to confirm.`}
        confirmLabel="Delete Loan"
      />

      <PrintModal doc={printDoc} onClose={() => setPrintDoc(null)} />
    </div>
  );
};
