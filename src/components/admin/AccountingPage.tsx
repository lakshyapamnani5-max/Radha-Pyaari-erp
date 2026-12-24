import React, { useMemo, useState } from 'react';
import {
  Plus,
  Printer,
  Trash2,
  BookOpen,
  Scale,
  Landmark,
  Wallet,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  FileText,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  AccountingGroup,
  AccountingLedger,
  PaymentMode,
  TransactionStatus,
  VoucherType,
} from '../../types';
import { createDefaultLedgers } from '../../services/storage';
import { exportToCSV, formatDate, formatINR, todayISO } from '../../services/format';
import { Modal } from '../common/Modal';
import { PrintModal, PrintPayload } from '../common/PrintModal';
import { PaymentModeSelector } from '../common/PaymentModeSelector';

export type AccountingTab =
  | 'cashbook'
  | 'journal'
  | 'receipt'
  | 'payment'
  | 'contra'
  | 'daybook'
  | 'trial-balance'
  | 'balance-sheet';

interface AccountingPageProps {
  tab: AccountingTab;
}

export const AccountingPage: React.FC<AccountingPageProps> = ({ tab }) => {
  const {
    db,
    addAccountingLedger,
    updateLedgerOpeningBalance,
    addAccountingVoucher,
    deleteAccountingVoucher,
    notify,
  } = useApp();

  const ledgers = useMemo(
    () =>
      db.accountingLedgers && db.accountingLedgers.length > 0
        ? db.accountingLedgers
        : createDefaultLedgers(),
    [db.accountingLedgers]
  );

  const vouchers = useMemo(() => db.accountingVouchers ?? [], [db.accountingVouchers]);

  const ledgerMap = useMemo(
    () => new Map(ledgers.map((l) => [l.id, l])),
    [ledgers]
  );

  const ledgerName = (id: string) => ledgerMap.get(id)?.name ?? id;

  // Date filters for Cashbook & Daybook
  const [fromDate, setFromDate] = useState(todayISO().slice(0, 8) + '01');
  const [toDate, setToDate] = useState(todayISO());
  const [daybookDate, setDaybookDate] = useState(todayISO());
  const [includeSocietyTxns, setIncludeSocietyTxns] = useState(true);
  const [printDoc, setPrintDoc] = useState<PrintPayload | null>(null);

  // Add / Edit Ledger Modal
  const [ledgerModalOpen, setLedgerModalOpen] = useState(false);
  const [newLedgerName, setNewLedgerName] = useState('');
  const [newLedgerGroup, setNewLedgerGroup] = useState<AccountingGroup>('Expense');
  const [newLedgerOpening, setNewLedgerOpening] = useState('0');
  const [newLedgerType, setNewLedgerType] = useState<'Dr' | 'Cr'>('Dr');

  const [editOpeningTarget, setEditOpeningTarget] = useState<AccountingLedger | null>(null);
  const [editOpeningAmt, setEditOpeningAmt] = useState('0');
  const [editOpeningType, setEditOpeningType] = useState<'Dr' | 'Cr'>('Dr');

  // Voucher Form State
  const [vDate, setVDate] = useState(todayISO());
  const [vAmount, setVAmount] = useState('');
  const [vNarration, setVNarration] = useState('');
  const [vPaymentMode, setVPaymentMode] = useState<PaymentMode>('Cash');
  const [vAccountLedgerId, setVAccountLedgerId] = useState(
    ledgers.find((l) => l.group === 'Expense' || l.group === 'Income')?.id ?? ledgers[0]?.id ?? ''
  );
  const [vDebitId, setVDebitId] = useState(ledgers[0]?.id ?? '');
  const [vCreditId, setVCreditId] = useState(ledgers[1]?.id ?? ledgers[0]?.id ?? '');
  const [contraDirection, setContraDirection] = useState<'cash-to-bank' | 'bank-to-cash'>(
    'cash-to-bank'
  );

  const cashLedger = ledgers.find((l) => l.id === 'ldg-cash') ?? ledgers[0];
  const bankLedger = ledgers.find((l) => l.id === 'ldg-bank') ?? ledgers[1] ?? ledgers[0];

  const handleCreateLedger = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addAccountingLedger({
      name: newLedgerName,
      group: newLedgerGroup,
      openingBalance: Number(newLedgerOpening) || 0,
      openingType: newLedgerType,
    });
    if (!res.ok) {
      notify(res.error || 'Could not add ledger.', 'error');
      return;
    }
    setLedgerModalOpen(false);
    setNewLedgerName('');
    setNewLedgerOpening('0');
  };

  const handleVoucherSubmit = (e: React.FormEvent, type: VoucherType) => {
    e.preventDefault();
    const amt = Number(vAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      notify('Enter a valid amount greater than zero.', 'error');
      return;
    }

    let debitLedgerId = vDebitId;
    let creditLedgerId = vCreditId;
    const cashOrBankId =
      vPaymentMode === 'GPay / UPI'
        ? bankLedger?.id ?? cashLedger?.id ?? ''
        : cashLedger?.id ?? '';

    if (type === 'Receipt') {
      debitLedgerId = cashOrBankId;
      creditLedgerId = vAccountLedgerId;
    } else if (type === 'Payment') {
      debitLedgerId = vAccountLedgerId;
      creditLedgerId = cashOrBankId;
    } else if (type === 'Contra') {
      if (contraDirection === 'cash-to-bank') {
        debitLedgerId = bankLedger?.id ?? '';
        creditLedgerId = cashLedger?.id ?? '';
      } else {
        debitLedgerId = cashLedger?.id ?? '';
        creditLedgerId = bankLedger?.id ?? '';
      }
    }

    const res = addAccountingVoucher({
      voucherType: type,
      date: vDate,
      debitLedgerId,
      creditLedgerId,
      amount: amt,
      paymentMode: type === 'Journal' ? undefined : vPaymentMode,
      narration: vNarration,
    });
    if (!res.ok) {
      notify(res.error || 'Could not save voucher.', 'error');
      return;
    }
    setVAmount('');
    setVNarration('');
  };

  // Compute Cashbook rows & balances
  const cashbookData = useMemo(() => {
    const cashId = cashLedger?.id ?? 'ldg-cash';
    const baseOpening =
      (cashLedger?.openingType === 'Cr' ? -1 : 1) * (cashLedger?.openingBalance ?? 0);

    type CashRow = {
      id: string;
      date: string;
      ref: string;
      particulars: string;
      receipt: number;
      payment: number;
      source: 'Voucher' | 'Society';
    };

    const allCashEntries: CashRow[] = [];

    for (const v of vouchers) {
      if (v.debitLedgerId === cashId) {
        allCashEntries.push({
          id: v.id,
          date: v.date,
          ref: v.voucherNo,
          particulars: `${ledgerName(v.creditLedgerId)} — ${v.narration}`,
          receipt: v.amount,
          payment: 0,
          source: 'Voucher',
        });
      } else if (v.creditLedgerId === cashId) {
        allCashEntries.push({
          id: v.id,
          date: v.date,
          ref: v.voucherNo,
          particulars: `${ledgerName(v.debitLedgerId)} — ${v.narration}`,
          receipt: 0,
          payment: v.amount,
          source: 'Voucher',
        });
      }
    }

    if (includeSocietyTxns) {
      for (const t of db.transactions) {
        if (t.status !== TransactionStatus.Completed) continue;
        if (t.paymentMode === 'GPay / UPI') continue; // Cash only
        const d = t.dateTime.slice(0, 10);
        allCashEntries.push({
          id: t.id,
          date: d,
          ref: t.referenceNo,
          particulars: `${t.type} · ${t.memberName} (${t.accountNumber})`,
          receipt: t.direction === 'credit' ? t.amount : 0,
          payment: t.direction === 'debit' ? t.amount : 0,
          source: 'Society',
        });
      }
    }

    allCashEntries.sort((a, b) => a.date.localeCompare(b.date));

    let openingAsOfFrom = baseOpening;
    const rowsInRange: (CashRow & { balance: number })[] = [];

    for (const e of allCashEntries) {
      if (e.date < fromDate) {
        openingAsOfFrom += e.receipt - e.payment;
      } else if (e.date <= toDate) {
        const prevBal =
          rowsInRange.length > 0
            ? rowsInRange[rowsInRange.length - 1].balance
            : openingAsOfFrom;
        rowsInRange.push({
          ...e,
          balance: Math.round((prevBal + e.receipt - e.payment) * 100) / 100,
        });
      }
    }

    const totalReceipts = rowsInRange.reduce((s, r) => s + r.receipt, 0);
    const totalPayments = rowsInRange.reduce((s, r) => s + r.payment, 0);
    const closingBalance = Math.round((openingAsOfFrom + totalReceipts - totalPayments) * 100) / 100;

    return {
      openingBalance: Math.round(openingAsOfFrom * 100) / 100,
      rows: rowsInRange,
      totalReceipts,
      totalPayments,
      closingBalance,
    };
  }, [cashLedger, vouchers, db.transactions, includeSocietyTxns, fromDate, toDate, ledgerMap]);

  // Daybook rows for selected date
  const daybookRows = useMemo(() => {
    const rows: {
      id: string;
      ref: string;
      type: string;
      particulars: string;
      dr: number;
      cr: number;
    }[] = [];

    for (const v of vouchers) {
      if (v.date !== daybookDate) continue;
      rows.push({
        id: v.id,
        ref: v.voucherNo,
        type: v.voucherType,
        particulars: `Dr: ${ledgerName(v.debitLedgerId)} / Cr: ${ledgerName(v.creditLedgerId)} · ${v.narration}`,
        dr: v.amount,
        cr: v.amount,
      });
    }

    for (const t of db.transactions) {
      if (t.status !== TransactionStatus.Completed) continue;
      if (!t.dateTime.startsWith(daybookDate)) continue;
      rows.push({
        id: t.id,
        ref: t.referenceNo,
        type: `${t.accountType} (${t.paymentMode ?? 'Cash'})`,
        particulars: `${t.type} · ${t.memberName} (${t.accountNumber})`,
        dr: t.direction === 'credit' ? t.amount : 0,
        cr: t.direction === 'debit' ? t.amount : 0,
      });
    }

    return rows;
  }, [vouchers, db.transactions, daybookDate, ledgerMap]);

  // Trial Balance & Balance Sheet computation
  const trialBalance = useMemo(() => {
    const societyCashNet = db.transactions
      .filter((t) => t.status === TransactionStatus.Completed && t.paymentMode !== 'GPay / UPI')
      .reduce((s, t) => s + (t.direction === 'credit' ? t.amount : -t.amount), 0);
    const societyBankNet = db.transactions
      .filter((t) => t.status === TransactionStatus.Completed && t.paymentMode === 'GPay / UPI')
      .reduce((s, t) => s + (t.direction === 'credit' ? t.amount : -t.amount), 0);
    const societyDepositLiability = db.transactions
      .filter((t) => t.status === TransactionStatus.Completed)
      .reduce((s, t) => s + (t.direction === 'credit' ? t.amount : -t.amount), 0);

    const rows = ledgers.map((l) => {
      let dr = l.openingType === 'Dr' ? l.openingBalance : 0;
      let cr = l.openingType === 'Cr' ? l.openingBalance : 0;

      for (const v of vouchers) {
        if (v.debitLedgerId === l.id) dr += v.amount;
        if (v.creditLedgerId === l.id) cr += v.amount;
      }

      if (l.id === 'ldg-cash') {
        if (societyCashNet >= 0) dr += societyCashNet;
        else cr += Math.abs(societyCashNet);
      } else if (l.id === 'ldg-bank') {
        if (societyBankNet >= 0) dr += societyBankNet;
        else cr += Math.abs(societyBankNet);
      } else if (l.id === 'ldg-deposits') {
        if (societyDepositLiability >= 0) cr += societyDepositLiability;
        else dr += Math.abs(societyDepositLiability);
      }

      const net = Math.round((dr - cr) * 100) / 100;
      return {
        ledger: l,
        totalDr: Math.round(dr * 100) / 100,
        totalCr: Math.round(cr * 100) / 100,
        closingDr: net > 0 ? net : 0,
        closingCr: net < 0 ? Math.abs(net) : 0,
      };
    });

    const sumDr = Math.round(rows.reduce((s, r) => s + r.closingDr, 0) * 100) / 100;
    const sumCr = Math.round(rows.reduce((s, r) => s + r.closingCr, 0) * 100) / 100;
    return { rows, sumDr, sumCr };
  }, [ledgers, vouchers, db.transactions]);

  const balanceSheet = useMemo(() => {
    const assets = trialBalance.rows
      .filter((r) => r.ledger.group === 'Asset')
      .map((r) => ({
        name: r.ledger.name,
        amount: Math.round((r.closingDr - r.closingCr) * 100) / 100,
      }));

    const liabilities = trialBalance.rows
      .filter((r) => r.ledger.group === 'Liability' || r.ledger.group === 'Equity')
      .map((r) => ({
        name: r.ledger.name,
        amount: Math.round((r.closingCr - r.closingDr) * 100) / 100,
      }));

    const totalIncome = trialBalance.rows
      .filter((r) => r.ledger.group === 'Income')
      .reduce((s, r) => s + (r.closingCr - r.closingDr), 0);
    const totalExpense = trialBalance.rows
      .filter((r) => r.ledger.group === 'Expense')
      .reduce((s, r) => s + (r.closingDr - r.closingCr), 0);
    const netProfit = Math.round((totalIncome - totalExpense) * 100) / 100;

    if (netProfit !== 0) {
      liabilities.push({
        name: netProfit >= 0 ? 'Net Surplus (Profit)' : 'Net Deficit (Loss)',
        amount: netProfit,
      });
    }

    const totalAssets = Math.round(assets.reduce((s, a) => s + a.amount, 0) * 100) / 100;
    const totalLiabilities = Math.round(liabilities.reduce((s, l) => s + l.amount, 0) * 100) / 100;

    return { assets, liabilities, totalIncome, totalExpense, netProfit, totalAssets, totalLiabilities };
  }, [trialBalance]);

  const renderLedgerModal = () => (
    <>
      <Modal
        open={ledgerModalOpen}
        onClose={() => setLedgerModalOpen(false)}
        title="Add Accounting Ledger"
        size="sm"
      >
        <form onSubmit={handleCreateLedger} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-medium text-[#172E47] mb-1">Ledger Name *</label>
            <input
              type="text"
              required
              value={newLedgerName}
              onChange={(e) => setNewLedgerName(e.target.value)}
              placeholder="e.g. Electricity Expense / Office Rent"
              className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
            />
          </div>
          <div>
            <label className="block font-medium text-[#172E47] mb-1">Account Group</label>
            <select
              value={newLedgerGroup}
              onChange={(e) => {
                const g = e.target.value as AccountingGroup;
                setNewLedgerGroup(g);
                setNewLedgerType(g === 'Asset' || g === 'Expense' ? 'Dr' : 'Cr');
              }}
              className="w-full px-3 py-2 bg-white border border-[#D8D1C0] rounded text-[#172E47]"
            >
              <option value="Asset">Asset</option>
              <option value="Liability">Liability</option>
              <option value="Equity">Equity / Capital</option>
              <option value="Income">Income</option>
              <option value="Expense">Expense</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Opening Balance</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={newLedgerOpening}
                onChange={(e) => setNewLedgerOpening(e.target.value)}
                className="w-full px-3 py-2 font-mono border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Dr / Cr</label>
              <select
                value={newLedgerType}
                onChange={(e) => setNewLedgerType(e.target.value as 'Dr' | 'Cr')}
                className="w-full px-3 py-2 bg-white border border-[#D8D1C0] rounded text-[#172E47]"
              >
                <option value="Dr">Dr (Debit)</option>
                <option value="Cr">Cr (Credit)</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#EFECE4]">
            <button
              type="button"
              onClick={() => setLedgerModalOpen(false)}
              className="px-4 py-2 border border-[#DED8C9] rounded text-[#172E47]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-[#172E47] text-white font-medium rounded"
            >
              Create Ledger
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={!!editOpeningTarget}
        onClose={() => setEditOpeningTarget(null)}
        title={`Set Opening Balance · ${editOpeningTarget?.name ?? ''}`}
        size="sm"
      >
        {editOpeningTarget && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateLedgerOpeningBalance(
                editOpeningTarget.id,
                Number(editOpeningAmt) || 0,
                editOpeningType
              );
              setEditOpeningTarget(null);
            }}
            className="space-y-3.5 text-xs"
          >
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-[#172E47] mb-1">Opening Balance</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={editOpeningAmt}
                  onChange={(e) => setEditOpeningAmt(e.target.value)}
                  className="w-full px-3 py-2 font-mono border border-[#D8D1C0] rounded text-[#172E47]"
                />
              </div>
              <div>
                <label className="block font-medium text-[#172E47] mb-1">Dr / Cr</label>
                <select
                  value={editOpeningType}
                  onChange={(e) => setEditOpeningType(e.target.value as 'Dr' | 'Cr')}
                  className="w-full px-3 py-2 bg-white border border-[#D8D1C0] rounded text-[#172E47]"
                >
                  <option value="Dr">Dr</option>
                  <option value="Cr">Cr</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#EFECE4]">
              <button
                type="button"
                onClick={() => setEditOpeningTarget(null)}
                className="px-4 py-2 border border-[#DED8C9] rounded text-[#172E47]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-[#172E47] text-white font-medium rounded"
              >
                Save Opening Balance
              </button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );

  // 1. CASHBOOK
  if (tab === 'cashbook') {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif-heading text-xl font-semibold text-[#172E47] flex items-center gap-2">
              <Wallet className="w-5 h-5 text-[#B99A55]" />
              Cashbook
            </h2>
            <p className="text-xs text-[#5C6B7C] mt-0.5">
              Opening cash balance, receipts, payments, and closing cash balance
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (cashLedger) {
                  setEditOpeningTarget(cashLedger);
                  setEditOpeningAmt(String(cashLedger.openingBalance));
                  setEditOpeningType(cashLedger.openingType);
                }
              }}
              className="px-3 py-2 text-xs font-medium text-[#172E47] bg-white border border-[#DED8C9] hover:border-[#B99A55] rounded"
            >
              Set Cash Opening Balance
            </button>
            <button
              type="button"
              onClick={() =>
                setPrintDoc({
                  title: 'Cashbook Statement',
                  subtitle: `${formatDate(fromDate)} to ${formatDate(toDate)}`,
                  amountHighlight: {
                    label: 'Closing Cash Balance',
                    value: formatINR(cashbookData.closingBalance, true),
                  },
                  rows: [
                    { label: 'Opening Balance', value: formatINR(cashbookData.openingBalance, true), mono: true },
                    { label: 'Total Receipts (Dr)', value: formatINR(cashbookData.totalReceipts, true), mono: true },
                    { label: 'Total Payments (Cr)', value: formatINR(cashbookData.totalPayments, true), mono: true },
                    { label: 'Closing Balance', value: formatINR(cashbookData.closingBalance, true), mono: true, emphasis: true },
                  ],
                  table: {
                    headers: ['Date', 'Ref / Voucher', 'Particulars', 'Receipt (Dr)', 'Payment (Cr)', 'Balance'],
                    rows: cashbookData.rows.map((r) => ({
                      cells: [
                        formatDate(r.date),
                        r.ref,
                        r.particulars,
                        r.receipt > 0 ? formatINR(r.receipt, true) : '—',
                        r.payment > 0 ? formatINR(r.payment, true) : '—',
                        formatINR(r.balance, true),
                      ],
                      rightAlign: [3, 4, 5],
                    })),
                  },
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#172E47] rounded"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / PDF
            </button>
          </div>
        </div>

        {/* Date Filter */}
        <div className="bg-white border border-[#E2DAC6] rounded-md p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[#5C6B7C]">From:</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="px-2.5 py-1.5 border border-[#D8D1C0] rounded text-[#172E47]"
            />
            <span className="text-[#5C6B7C]">To:</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="px-2.5 py-1.5 border border-[#D8D1C0] rounded text-[#172E47]"
            />
          </div>
          <label className="flex items-center gap-2 text-[#172E47]">
            <input
              type="checkbox"
              checked={includeSocietyTxns}
              onChange={(e) => setIncludeSocietyTxns(e.target.checked)}
              className="rounded border-[#D8D1C0]"
            />
            <span>Include Society Deposit / Withdrawal Cash Transactions</span>
          </label>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-white border border-[#E2DAC6] rounded-md p-4">
            <p className="text-xs text-[#5C6B7C]">Opening Cash Balance</p>
            <p className="font-serif-heading text-xl font-semibold text-[#172E47] mt-1 font-mono tabular-nums">
              {formatINR(cashbookData.openingBalance, true)}
            </p>
          </div>
          <div className="bg-white border border-[#E2DAC6] rounded-md p-4">
            <p className="text-xs text-[#5C6B7C]">Total Cash Receipts</p>
            <p className="font-serif-heading text-xl font-semibold text-[#166534] mt-1 font-mono tabular-nums">
              +{formatINR(cashbookData.totalReceipts, true)}
            </p>
          </div>
          <div className="bg-white border border-[#E2DAC6] rounded-md p-4">
            <p className="text-xs text-[#5C6B7C]">Total Cash Payments</p>
            <p className="font-serif-heading text-xl font-semibold text-[#991B1B] mt-1 font-mono tabular-nums">
              −{formatINR(cashbookData.totalPayments, true)}
            </p>
          </div>
          <div className="bg-[#F4EBD7]/60 border border-[#D8C7A0] rounded-md p-4">
            <p className="text-xs text-[#5C6B7C]">Closing Cash Balance</p>
            <p className="font-serif-heading text-xl font-bold text-[#172E47] mt-1 font-mono tabular-nums">
              {formatINR(cashbookData.closingBalance, true)}
            </p>
          </div>
        </div>

        {/* Cashbook Table */}
        <div className="bg-white border border-[#E2DAC6] rounded-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F8F6EF]/80 border-b border-[#E2DAC6] text-[11px] font-semibold text-[#5C6B7C]">
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Ref / Voucher</th>
                  <th className="px-4 py-2.5">Particulars</th>
                  <th className="px-4 py-2.5 text-right">Receipt (Dr)</th>
                  <th className="px-4 py-2.5 text-right">Payment (Cr)</th>
                  <th className="px-4 py-2.5 text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4]">
                <tr className="bg-[#F8F6EF]/40 font-medium text-[#172E47]">
                  <td className="px-4 py-2.5">{formatDate(fromDate)}</td>
                  <td className="px-4 py-2.5 font-mono">OPENING</td>
                  <td className="px-4 py-2.5">Opening Balance b/f</td>
                  <td className="px-4 py-2.5 text-right">—</td>
                  <td className="px-4 py-2.5 text-right">—</td>
                  <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums">
                    {formatINR(cashbookData.openingBalance, true)}
                  </td>
                </tr>
                {cashbookData.rows.map((r) => (
                  <tr key={r.id} className="hover:bg-[#F8F6EF]/50">
                    <td className="px-4 py-2.5 text-[#5C6B7C] whitespace-nowrap">
                      {formatDate(r.date)}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[#172E47] whitespace-nowrap">
                      {r.ref}
                    </td>
                    <td className="px-4 py-2.5 text-[#172E47]">{r.particulars}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-[#166534] tabular-nums whitespace-nowrap">
                      {r.receipt > 0 ? formatINR(r.receipt, true) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[#991B1B] tabular-nums whitespace-nowrap">
                      {r.payment > 0 ? formatINR(r.payment, true) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-[#172E47] tabular-nums whitespace-nowrap">
                      {formatINR(r.balance, true)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {renderLedgerModal()}
        <PrintModal doc={printDoc} onClose={() => setPrintDoc(null)} />
      </div>
    );
  }

  // 2. RECEIPT / PAYMENT / CONTRA / JOURNAL VOUCHERS
  if (tab === 'receipt' || tab === 'payment' || tab === 'contra' || tab === 'journal') {
    const voucherType: VoucherType =
      tab === 'receipt'
        ? 'Receipt'
        : tab === 'payment'
        ? 'Payment'
        : tab === 'contra'
        ? 'Contra'
        : 'Journal';
    const filteredVouchers = vouchers.filter((v) => v.voucherType === voucherType);

    const Icon =
      tab === 'receipt'
        ? ArrowDownLeft
        : tab === 'payment'
        ? ArrowUpRight
        : tab === 'contra'
        ? ArrowLeftRight
        : BookOpen;

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif-heading text-xl font-semibold text-[#172E47] flex items-center gap-2">
              <Icon className="w-5 h-5 text-[#B99A55]" />
              {voucherType} Vouchers
            </h2>
            <p className="text-xs text-[#5C6B7C] mt-0.5">
              {tab === 'receipt' && 'Record cash or bank/UPI receipts into society ledgers'}
              {tab === 'payment' && 'Record society expenses and payments from cash or bank/UPI'}
              {tab === 'contra' && 'Record cash-to-bank or bank-to-cash contra transfers'}
              {tab === 'journal' && 'Record double-entry journal adjustments between any ledgers'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setLedgerModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#172E47] bg-white border border-[#DED8C9] hover:border-[#B99A55] rounded"
          >
            <Plus className="w-3.5 h-3.5" />
            New Ledger Account
          </button>
        </div>

        {/* Voucher Entry Form */}
        <form
          onSubmit={(e) => handleVoucherSubmit(e, voucherType)}
          className="bg-white border border-[#E2DAC6] rounded-md p-5 space-y-4 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Voucher Date *</label>
              <input
                type="date"
                required
                value={vDate}
                onChange={(e) => setVDate(e.target.value)}
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>

            {tab === 'contra' ? (
              <div>
                <label className="block font-medium text-[#172E47] mb-1">Transfer Direction *</label>
                <select
                  value={contraDirection}
                  onChange={(e) =>
                    setContraDirection(e.target.value as 'cash-to-bank' | 'bank-to-cash')
                  }
                  className="w-full px-3 py-2 bg-white border border-[#D8D1C0] rounded text-[#172E47]"
                >
                  <option value="cash-to-bank">Cash → Bank / GPay</option>
                  <option value="bank-to-cash">Bank / GPay → Cash</option>
                </select>
              </div>
            ) : tab === 'journal' ? (
              <>
                <div>
                  <label className="block font-medium text-[#172E47] mb-1">
                    Debit Account (Dr) *
                  </label>
                  <select
                    value={vDebitId}
                    onChange={(e) => setVDebitId(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-[#D8D1C0] rounded text-[#172E47]"
                  >
                    {ledgers.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name} ({l.group})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-[#172E47] mb-1">
                    Credit Account (Cr) *
                  </label>
                  <select
                    value={vCreditId}
                    onChange={(e) => setVCreditId(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-[#D8D1C0] rounded text-[#172E47]"
                  >
                    {ledgers.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name} ({l.group})
                      </option>
                    ))}
                  </select>
                </div>
              </>
            ) : (
              <>
                <div>
                  <label className="block font-medium text-[#172E47] mb-1">
                    {tab === 'receipt' ? 'Received From (Account) *' : 'Paid For (Expense / Account) *'}
                  </label>
                  <select
                    value={vAccountLedgerId}
                    onChange={(e) => setVAccountLedgerId(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-[#D8D1C0] rounded text-[#172E47]"
                  >
                    {ledgers
                      .filter((l) => l.id !== 'ldg-cash' && l.id !== 'ldg-bank')
                      .map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name} ({l.group})
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <PaymentModeSelector
                    value={vPaymentMode}
                    onChange={setVPaymentMode}
                    label={tab === 'receipt' ? 'Received In' : 'Paid From'}
                  />
                </div>
              </>
            )}

            <div>
              <label className="block font-medium text-[#172E47] mb-1">Amount (INR) *</label>
              <input
                type="number"
                required
                min={0.01}
                step="0.01"
                value={vAmount}
                onChange={(e) => setVAmount(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2 font-mono border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block font-medium text-[#172E47] mb-1">Narration / Details</label>
              <input
                type="text"
                value={vNarration}
                onChange={(e) => setVNarration(e.target.value)}
                placeholder={`Enter ${voucherType.toLowerCase()} narration or bill reference`}
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>

            <div className="flex items-end">
              <button
                type="submit"
                className="w-full px-4 py-2 bg-[#172E47] hover:bg-[#1E3A5A] text-white font-medium rounded"
              >
                Save {voucherType} Voucher
              </button>
            </div>
          </div>
        </form>

        {/* Voucher List */}
        <div className="bg-white border border-[#E2DAC6] rounded-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F8F6EF]/80 border-b border-[#E2DAC6] text-[11px] font-semibold text-[#5C6B7C]">
                  <th className="px-4 py-2.5">Voucher No.</th>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Debit (Dr)</th>
                  <th className="px-4 py-2.5">Credit (Cr)</th>
                  <th className="px-4 py-2.5">Narration</th>
                  <th className="px-4 py-2.5 text-right">Amount</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4]">
                {filteredVouchers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-[#5C6B7C]">
                      No {voucherType.toLowerCase()} vouchers recorded yet.
                    </td>
                  </tr>
                ) : (
                  filteredVouchers.map((v) => (
                    <tr key={v.id} className="hover:bg-[#F8F6EF]/50">
                      <td className="px-4 py-2.5 font-mono font-medium text-[#172E47] whitespace-nowrap">
                        {v.voucherNo}
                      </td>
                      <td className="px-4 py-2.5 text-[#5C6B7C] whitespace-nowrap">
                        {formatDate(v.date)}
                      </td>
                      <td className="px-4 py-2.5 text-[#172E47]">{ledgerName(v.debitLedgerId)}</td>
                      <td className="px-4 py-2.5 text-[#172E47]">{ledgerName(v.creditLedgerId)}</td>
                      <td className="px-4 py-2.5 text-[#5C6B7C]">{v.narration}</td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold text-[#172E47] tabular-nums whitespace-nowrap">
                        {formatINR(v.amount, true)}
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setPrintDoc({
                                title: `${v.voucherType} Voucher`,
                                referenceNo: v.voucherNo,
                                issuedAt: v.createdAt,
                                amountHighlight: {
                                  label: `${v.voucherType} Amount`,
                                  value: formatINR(v.amount, true),
                                },
                                rows: [
                                  { label: 'Voucher No.', value: v.voucherNo, mono: true, emphasis: true },
                                  { label: 'Date', value: formatDate(v.date) },
                                  { label: 'Debit (Dr)', value: ledgerName(v.debitLedgerId) },
                                  { label: 'Credit (Cr)', value: ledgerName(v.creditLedgerId) },
                                  { label: 'Narration', value: v.narration },
                                  { label: 'Recorded By', value: v.createdBy },
                                ],
                              })
                            }
                            className="p-1.5 text-[#8C6D2E] hover:bg-[#F8F6EF] rounded"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteAccountingVoucher(v.id)}
                            className="p-1.5 text-[#991B1B] hover:bg-[#FEF2F2] rounded"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {renderLedgerModal()}
        <PrintModal doc={printDoc} onClose={() => setPrintDoc(null)} />
      </div>
    );
  }

  // 3. DAYBOOK
  if (tab === 'daybook') {
    const totalDr = daybookRows.reduce((s, r) => s + r.dr, 0);
    const totalCr = daybookRows.reduce((s, r) => s + r.cr, 0);
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif-heading text-xl font-semibold text-[#172E47] flex items-center gap-2">
              <FileText className="w-5 h-5 text-[#B99A55]" />
              Daybook
            </h2>
            <p className="text-xs text-[#5C6B7C] mt-0.5">
              All accounting vouchers and society transactions for {formatDate(daybookDate)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={daybookDate}
              onChange={(e) => setDaybookDate(e.target.value)}
              className="px-3 py-2 text-xs bg-white border border-[#D8D1C0] rounded text-[#172E47]"
            />
            <button
              type="button"
              onClick={() =>
                setPrintDoc({
                  title: 'Daybook Register',
                  subtitle: `Date: ${formatDate(daybookDate)}`,
                  rows: [
                    { label: 'Total Entries', value: String(daybookRows.length), mono: true },
                    { label: 'Total Debit (Dr)', value: formatINR(totalDr, true), mono: true },
                    { label: 'Total Credit (Cr)', value: formatINR(totalCr, true), mono: true },
                  ],
                  table: {
                    headers: ['Ref / Voucher', 'Type', 'Particulars', 'Debit (Dr)', 'Credit (Cr)'],
                    rows: daybookRows.map((r) => ({
                      cells: [
                        r.ref,
                        r.type,
                        r.particulars,
                        r.dr > 0 ? formatINR(r.dr, true) : '—',
                        r.cr > 0 ? formatINR(r.cr, true) : '—',
                      ],
                      rightAlign: [3, 4],
                    })),
                  },
                  onExportCSV: () =>
                    exportToCSV(
                      `daybook_${daybookDate}.csv`,
                      ['Ref', 'Type', 'Particulars', 'Debit', 'Credit'],
                      daybookRows.map((r) => [r.ref, r.type, r.particulars, r.dr, r.cr])
                    ),
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#172E47] rounded"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / PDF
            </button>
          </div>
        </div>

        <div className="bg-white border border-[#E2DAC6] rounded-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F8F6EF]/80 border-b border-[#E2DAC6] text-[11px] font-semibold text-[#5C6B7C]">
                  <th className="px-4 py-2.5">Ref / Voucher</th>
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5">Particulars</th>
                  <th className="px-4 py-2.5 text-right">Debit (Dr)</th>
                  <th className="px-4 py-2.5 text-right">Credit (Cr)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4]">
                {daybookRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[#5C6B7C]">
                      No entries found for {formatDate(daybookDate)}.
                    </td>
                  </tr>
                ) : (
                  daybookRows.map((r) => (
                    <tr key={r.id} className="hover:bg-[#F8F6EF]/50">
                      <td className="px-4 py-2.5 font-mono text-[#172E47] whitespace-nowrap">
                        {r.ref}
                      </td>
                      <td className="px-4 py-2.5 text-[#8C6D2E] whitespace-nowrap">{r.type}</td>
                      <td className="px-4 py-2.5 text-[#172E47]">{r.particulars}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[#166534] tabular-nums">
                        {r.dr > 0 ? formatINR(r.dr, true) : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[#991B1B] tabular-nums">
                        {r.cr > 0 ? formatINR(r.cr, true) : '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot>
                <tr className="bg-[#F4EBD7]/70 border-t-2 border-[#D8C7A0] font-semibold text-[#172E47]">
                  <td colSpan={3} className="px-4 py-2.5 text-right">
                    Day Total:
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                    {formatINR(totalDr, true)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                    {formatINR(totalCr, true)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
        <PrintModal doc={printDoc} onClose={() => setPrintDoc(null)} />
      </div>
    );
  }

  // 4. TRIAL BALANCE
  if (tab === 'trial-balance') {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif-heading text-xl font-semibold text-[#172E47] flex items-center gap-2">
              <Scale className="w-5 h-5 text-[#B99A55]" />
              Trial Balance
            </h2>
            <p className="text-xs text-[#5C6B7C] mt-0.5">
              Opening balances, period debits & credits, and closing balances across all ledgers
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLedgerModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#172E47] bg-white border border-[#DED8C9] rounded"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Ledger
            </button>
            <button
              type="button"
              onClick={() =>
                setPrintDoc({
                  title: 'Trial Balance',
                  subtitle: `As of ${formatDate(todayISO())}`,
                  table: {
                    headers: ['Ledger Account', 'Group', 'Opening', 'Closing Dr', 'Closing Cr'],
                    rows: [
                      ...trialBalance.rows.map((r) => ({
                        cells: [
                          r.ledger.name,
                          r.ledger.group,
                          `${formatINR(r.ledger.openingBalance, true)} ${r.ledger.openingType}`,
                          r.closingDr > 0 ? formatINR(r.closingDr, true) : '—',
                          r.closingCr > 0 ? formatINR(r.closingCr, true) : '—',
                        ],
                        rightAlign: [2, 3, 4],
                      })),
                      {
                        cells: [
                          'TOTAL',
                          '',
                          '',
                          formatINR(trialBalance.sumDr, true),
                          formatINR(trialBalance.sumCr, true),
                        ],
                        rightAlign: [3, 4],
                      },
                    ],
                  },
                  onExportCSV: () =>
                    exportToCSV(
                      'trial_balance.csv',
                      ['Ledger', 'Group', 'Opening Balance', 'Opening Type', 'Closing Dr', 'Closing Cr'],
                      trialBalance.rows.map((r) => [
                        r.ledger.name,
                        r.ledger.group,
                        r.ledger.openingBalance,
                        r.ledger.openingType,
                        r.closingDr,
                        r.closingCr,
                      ])
                    ),
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#172E47] rounded"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / PDF
            </button>
          </div>
        </div>

        <div className="bg-white border border-[#E2DAC6] rounded-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F8F6EF]/80 border-b border-[#E2DAC6] text-[11px] font-semibold text-[#5C6B7C]">
                  <th className="px-4 py-2.5">Ledger Account</th>
                  <th className="px-4 py-2.5">Group</th>
                  <th className="px-4 py-2.5 text-right">Opening Balance</th>
                  <th className="px-4 py-2.5 text-right">Closing Debit (Dr)</th>
                  <th className="px-4 py-2.5 text-right">Closing Credit (Cr)</th>
                  <th className="px-4 py-2.5 text-right">Edit Opening</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4]">
                {trialBalance.rows.map((r) => (
                  <tr key={r.ledger.id} className="hover:bg-[#F8F6EF]/50">
                    <td className="px-4 py-2.5 font-medium text-[#172E47]">{r.ledger.name}</td>
                    <td className="px-4 py-2.5 text-[#5C6B7C]">{r.ledger.group}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                      {formatINR(r.ledger.openingBalance, true)} {r.ledger.openingType}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[#172E47] tabular-nums">
                      {r.closingDr > 0 ? formatINR(r.closingDr, true) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[#172E47] tabular-nums">
                      {r.closingCr > 0 ? formatINR(r.closingCr, true) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setEditOpeningTarget(r.ledger);
                          setEditOpeningAmt(String(r.ledger.openingBalance));
                          setEditOpeningType(r.ledger.openingType);
                        }}
                        className="text-[11px] font-medium text-[#8C6D2E] hover:underline"
                      >
                        Set Opening
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-[#F4EBD7]/70 border-t-2 border-[#D8C7A0] font-semibold text-[#172E47]">
                  <td colSpan={3} className="px-4 py-2.5 text-right">
                    Grand Total:
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                    {formatINR(trialBalance.sumDr, true)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                    {formatINR(trialBalance.sumCr, true)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
        {renderLedgerModal()}
        <PrintModal doc={printDoc} onClose={() => setPrintDoc(null)} />
      </div>
    );
  }

  // 5. BALANCE SHEET
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif-heading text-xl font-semibold text-[#172E47] flex items-center gap-2">
            <Landmark className="w-5 h-5 text-[#B99A55]" />
            Balance Sheet
          </h2>
          <p className="text-xs text-[#5C6B7C] mt-0.5">
            Statement of Liabilities & Capital vs Assets as of {formatDate(todayISO())}
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            setPrintDoc({
              title: 'Balance Sheet',
              subtitle: `As of ${formatDate(todayISO())}`,
              rows: [
                { label: 'Total Liabilities & Capital', value: formatINR(balanceSheet.totalLiabilities, true), mono: true, emphasis: true },
                { label: 'Total Assets', value: formatINR(balanceSheet.totalAssets, true), mono: true, emphasis: true },
                { label: 'Total Income', value: formatINR(balanceSheet.totalIncome, true), mono: true },
                { label: 'Total Expenses', value: formatINR(balanceSheet.totalExpense, true), mono: true },
              ],
              table: {
                headers: ['Liabilities & Capital', 'Amount', 'Assets', 'Amount'],
                rows: Array.from({
                  length: Math.max(balanceSheet.liabilities.length, balanceSheet.assets.length),
                }).map((_, idx) => {
                  const l = balanceSheet.liabilities[idx];
                  const a = balanceSheet.assets[idx];
                  return {
                    cells: [
                      l ? l.name : '',
                      l ? formatINR(l.amount, true) : '',
                      a ? a.name : '',
                      a ? formatINR(a.amount, true) : '',
                    ],
                    rightAlign: [1, 3],
                  };
                }),
              },
            })
          }
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#172E47] rounded"
        >
          <Printer className="w-3.5 h-3.5" />
          Print / PDF
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Liabilities & Capital */}
        <div className="bg-white border border-[#E2DAC6] rounded-md overflow-hidden">
          <div className="px-4 py-3 bg-[#F8F6EF] border-b border-[#E2DAC6]">
            <h3 className="font-serif-heading text-sm font-semibold text-[#172E47]">
              Liabilities & Capital
            </h3>
          </div>
          <div className="divide-y divide-[#EFECE4] text-xs">
            {balanceSheet.liabilities.map((item) => (
              <div key={item.name} className="px-4 py-2.5 flex justify-between">
                <span className="text-[#172E47]">{item.name}</span>
                <span className="font-mono font-semibold text-[#172E47] tabular-nums">
                  {formatINR(item.amount, true)}
                </span>
              </div>
            ))}
          </div>
          <div className="px-4 py-3 bg-[#F4EBD7]/70 border-t-2 border-[#D8C7A0] flex justify-between text-xs font-semibold text-[#172E47]">
            <span>Total Liabilities & Capital</span>
            <span className="font-mono tabular-nums">
              {formatINR(balanceSheet.totalLiabilities, true)}
            </span>
          </div>
        </div>

        {/* Assets */}
        <div className="bg-white border border-[#E2DAC6] rounded-md overflow-hidden">
          <div className="px-4 py-3 bg-[#F8F6EF] border-b border-[#E2DAC6]">
            <h3 className="font-serif-heading text-sm font-semibold text-[#172E47]">
              Assets
            </h3>
          </div>
          <div className="divide-y divide-[#EFECE4] text-xs">
            {balanceSheet.assets.map((item) => (
              <div key={item.name} className="px-4 py-2.5 flex justify-between">
                <span className="text-[#172E47]">{item.name}</span>
                <span className="font-mono font-semibold text-[#172E47] tabular-nums">
                  {formatINR(item.amount, true)}
                </span>
              </div>
            ))}
          </div>
          <div className="px-4 py-3 bg-[#F4EBD7]/70 border-t-2 border-[#D8C7A0] flex justify-between text-xs font-semibold text-[#172E47]">
            <span>Total Assets</span>
            <span className="font-mono tabular-nums">
              {formatINR(balanceSheet.totalAssets, true)}
            </span>
          </div>
        </div>
      </div>

      <PrintModal doc={printDoc} onClose={() => setPrintDoc(null)} />
    </div>
  );
};
