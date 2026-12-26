import React, { useEffect, useState } from 'react';
import { Plus, Printer, RefreshCw, XCircle, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useScopedDb } from '../../hooks/useScopedDb';
import { AccountStatus, FDAccount, InterestPayoutType, MemberCategory, PaymentMode, UserRole } from '../../types';
import { PaymentModeSelector } from '../common/PaymentModeSelector';
import { formatDate, formatINR, todayISO } from '../../services/format';
import { calculateFDInterestEarned, calculateFDMaturity } from '../../services/storage';
import { StatusText } from '../common/StatusText';
import { Modal, PasswordConfirmDialog } from '../common/Modal';
import { PrintModal, PrintPayload } from '../common/PrintModal';
import { FDPrintModal, FDReceiptData } from '../common/FDPrintModal';

export const FixedDepositsPage: React.FC = () => {
  const { session, openFDAccount, renewFD, closeFDPremature, deleteFDAccount, notify } = useApp();
  const db = useScopedDb();

  const [openModal, setOpenModal] = useState(false);
  const [memberId, setMemberId] = useState(db.members[0]?.id ?? '');

  useEffect(() => {
    if (!memberId && db.members.length > 0) {
      setMemberId(db.members[0].id);
    } else if (memberId && !db.members.some((m) => m.id === memberId)) {
      setMemberId(db.members[0]?.id ?? '');
    }
  }, [db.members, memberId]);
  const [schemeId, setSchemeId] = useState(db.settings.fdSchemes[1]?.id ?? db.settings.fdSchemes[0]?.id ?? '');
  const [principal, setPrincipal] = useState('100000');
  const [openingDate, setOpeningDate] = useState(todayISO());
  const [payoutType, setPayoutType] = useState<InterestPayoutType>(InterestPayoutType.Cumulative);
  const [autoRenew, setAutoRenew] = useState(false);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('Cash');
  const [fdCategory, setFdCategory] = useState<MemberCategory>(MemberCategory.General);

  useEffect(() => {
    const m = db.members.find((mem) => mem.id === memberId);
    if (m?.memberCategory) {
      setFdCategory(m.memberCategory);
    } else {
      setFdCategory(MemberCategory.General);
    }
  }, [memberId, db.members]);

  const [closureTarget, setClosureTarget] = useState<FDAccount | null>(null);
  const [closureAmount, setClosureAmount] = useState('');
  const [closureRemarks, setClosureRemarks] = useState('');
  const [confirmDeleteFD, setConfirmDeleteFD] = useState<FDAccount | null>(null);
  const [printDoc, setPrintDoc] = useState<PrintPayload | null>(null);
  const [fdReceiptData, setFdReceiptData] = useState<FDReceiptData | null>(null);

  const activeScheme =
    db.settings.fdSchemes.find((s) => s.id === schemeId) ?? db.settings.fdSchemes[0];
  const seniorBonus = db.settings.fdSeniorCitizenBonus ?? 0.5;
  const seniorSchemeRate = activeScheme
    ? activeScheme.seniorRate ?? Math.round((activeScheme.rate + seniorBonus) * 100) / 100
    : 0;
  const effectiveRate = activeScheme
    ? fdCategory === MemberCategory.SeniorCitizen
      ? seniorSchemeRate
      : activeScheme.rate
    : 0;
  const calcPrincipal = Number(principal) || 0;
  const calcMaturity = activeScheme
    ? calculateFDMaturity(calcPrincipal, effectiveRate, activeScheme.tenureMonths, payoutType)
    : calcPrincipal;
  const calcInterest = activeScheme
    ? calculateFDInterestEarned(calcPrincipal, effectiveRate, activeScheme.tenureMonths, payoutType)
    : 0;

  const handleOpenFD = (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberId) {
      notify('Please register and select a member first.', 'error');
      return;
    }
    if (!activeScheme || calcPrincipal < 1000) {
      notify('Minimum FD principal is ₹1,000.', 'error');
      return;
    }
    const { fd, txn } = openFDAccount({
      memberId,
      schemeName:
        fdCategory === MemberCategory.SeniorCitizen
          ? `${activeScheme.name} (Senior Citizen)`
          : activeScheme.name,
      principalAmount: calcPrincipal,
      interestRate: effectiveRate,
      tenureMonths: activeScheme.tenureMonths,
      openingDate,
      payoutType,
      autoRenew,
      paymentMode,
    });
    setOpenModal(false);
    notify(`Fixed Deposit ${fd.accountNumber} opened.`);
    printFDReceipt(fd, txn.referenceNo);
  };

  const printFDReceipt = (fd: FDAccount, refNo?: string) => {
    const member = db.members.find((m) => m.id === fd.memberId);
    setFdReceiptData({
      fd,
      member,
      receiptNo: refNo ?? fd.accountNumber,
    });
  };

  const handlePrematureClose = (e: React.FormEvent) => {
    e.preventDefault();
    if (!closureTarget) return;
    const amt = Number(closureAmount);
    if (amt <= 0) {
      notify('Enter a valid settlement amount.', 'error');
      return;
    }
    const txn = closeFDPremature(closureTarget.id, amt, closureRemarks.trim());
    if (txn) {
      notify(`FD ${closureTarget.accountNumber} closed prematurely.`);
      setPrintDoc({
        title: 'FD Premature Closure Statement',
        referenceNo: txn.referenceNo,
        amountHighlight: { label: 'Settlement Payout', value: formatINR(amt) },
        rows: [
          { label: 'FD Account Number', value: closureTarget.accountNumber, mono: true },
          { label: 'Member', value: txn.memberName },
          { label: 'Original Principal', value: formatINR(closureTarget.principalAmount), mono: true },
          { label: 'Original Maturity Date', value: formatDate(closureTarget.maturityDate) },
          { label: 'Closure Remarks', value: closureRemarks || 'Premature closure' },
        ],
      });
    }
    setClosureTarget(null);
  };

  const activeTotal = db.fdAccounts
    .filter((f) => f.status === AccountStatus.Active)
    .reduce((s, f) => s + f.principalAmount, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif-heading text-xl font-semibold text-[#172E47]">
            Fixed Deposits (FD)
          </h2>
          <p className="text-xs text-[#5C6B7C] mt-0.5 tabular-nums">
            Active FD corpus: <strong className="text-[#172E47]">{formatINR(activeTotal)}</strong> ·{' '}
            {db.settings.ratesDisclaimer}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpenModal(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#172E47] hover:bg-[#1E3A5A] rounded whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          Open Fixed Deposit
        </button>
      </div>

      {/* Illustrative Rate Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {db.settings.fdSchemes.map((s) => (
          <div key={s.id} className="bg-white border border-[#E2DAC6] rounded-md p-3.5">
            <p className="text-[11px] text-[#5C6B7C] truncate">{s.tenureMonths} Months</p>
            <p className="font-serif-heading text-xl font-semibold text-[#172E47] tabular-nums mt-0.5">
              {s.rate.toFixed(2)}%
            </p>
            <p className="text-[10px] text-[#8C6D2E] truncate mt-0.5">Example rate p.a.</p>
          </div>
        ))}
      </div>

      {/* FD Table */}
      <div className="bg-white border border-[#E2DAC6] rounded-md overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8F6EF]/80 border-b border-[#E2DAC6] text-[11px] font-semibold text-[#5C6B7C]">
                <th className="px-4 py-2.5">FD No.</th>
                <th className="px-4 py-2.5">Member</th>
                <th className="px-4 py-2.5">Scheme / Rate</th>
                <th className="px-4 py-2.5 text-right">Principal</th>
                <th className="px-4 py-2.5 text-right">Maturity Amt</th>
                <th className="px-4 py-2.5">Maturity Date</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE4] text-xs">
              {db.fdAccounts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-xs text-[#5C6B7C]">
                    No fixed deposits yet. Click &ldquo;Open Fixed Deposit&rdquo; to create one.
                  </td>
                </tr>
              ) : (
                db.fdAccounts.map((fd) => {
                const member = db.members.find((m) => m.id === fd.memberId);
                return (
                  <tr key={fd.id} className="hover:bg-[#F8F6EF]/50 transition-colors">
                    <td className="px-4 py-3 font-mono text-[#172E47] whitespace-nowrap">
                      {fd.accountNumber}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <p className="font-medium text-[#172E47]">{member?.fullName ?? fd.memberId}</p>
                      <p className="font-mono text-[11px] text-[#5C6B7C]">{fd.memberId}</p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <p className="text-[#172E47]">{fd.tenureMonths}M · {fd.interestRate}% p.a.</p>
                      <p className="text-[11px] text-[#5C6B7C]">{fd.payoutType}</p>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[#172E47] tabular-nums">
                      {formatINR(fd.principalAmount)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-[#166534] tabular-nums">
                      {formatINR(fd.maturityAmount)}
                    </td>
                    <td className="px-4 py-3 text-[#5C6B7C] whitespace-nowrap">
                      {formatDate(fd.maturityDate)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusText status={fd.status} />
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => printFDReceipt(fd)}
                          title="FD Receipt / Statement"
                          className="p-1.5 text-[#8C6D2E] hover:bg-[#F8F6EF] rounded"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        {fd.status === AccountStatus.Active && (
                          <>
                            <button
                              type="button"
                              onClick={() => renewFD(fd.id)}
                              title="Renew FD"
                              className="p-1.5 text-[#172E47] hover:bg-[#F8F6EF] rounded"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setClosureTarget(fd);
                                setClosureAmount(String(fd.principalAmount));
                                setClosureRemarks('Premature closure at member request');
                              }}
                              title="Premature Closure"
                              className="p-1.5 text-[#991B1B] hover:bg-[#F8F6EF] rounded"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        {session?.role === UserRole.Admin && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteFD(fd)}
                            title="Delete FD account"
                            className="p-1.5 text-[#991B1B] hover:bg-[#FEF2F2] rounded"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Open FD Modal */}
      <Modal
        open={openModal}
        onClose={() => setOpenModal(false)}
        title="Open New Fixed Deposit"
        subtitle="Illustrative demo rates — configure schemes in Settings"
        size="md"
      >
        <form onSubmit={handleOpenFD} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium text-[#172E47] mb-1">Select Member *</label>
            <select
              value={memberId}
              disabled={db.members.length === 0}
              onChange={(e) => setMemberId(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-[#D8D1C0] rounded text-[#172E47] disabled:bg-[#F8F6EF] disabled:text-[#5C6B7C]"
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
                Register a member before opening a fixed deposit.
              </p>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Member Category *</label>
              <select
                value={fdCategory}
                onChange={(e) => setFdCategory(e.target.value as MemberCategory)}
                className="w-full px-3 py-2 bg-white border border-[#D8D1C0] rounded text-[#172E47]"
              >
                <option value={MemberCategory.General}>
                  General ({activeScheme?.rate ?? 0}% p.a.)
                </option>
                <option value={MemberCategory.SeniorCitizen}>
                  Senior Citizen ({seniorSchemeRate}% p.a.)
                </option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">
                FD Scheme ({effectiveRate}% p.a.)
              </label>
              <select
                value={schemeId}
                onChange={(e) => setSchemeId(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-[#D8D1C0] rounded text-[#172E47]"
              >
                {db.settings.fdSchemes.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} — {s.rate}% p.a.
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Principal Amount (INR)</label>
              <input
                type="number"
                required
                min={1000}
                value={principal}
                onChange={(e) => setPrincipal(e.target.value)}
                className="w-full px-3 py-2 font-mono border border-[#D8D1C0] rounded text-[#172E47]"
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
            <div className="sm:col-span-2">
              <PaymentModeSelector value={paymentMode} onChange={setPaymentMode} />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Interest Payout</label>
              <select
                value={payoutType}
                onChange={(e) => setPayoutType(e.target.value as InterestPayoutType)}
                className="w-full px-3 py-2 bg-white border border-[#D8D1C0] rounded text-[#172E47]"
              >
                <option value={InterestPayoutType.Cumulative}>Cumulative (At Maturity)</option>
                <option value={InterestPayoutType.Quarterly}>Quarterly Payout</option>
                <option value={InterestPayoutType.Monthly}>Monthly Payout</option>
              </select>
            </div>
          </div>
          <label className="flex items-center gap-2 text-[#172E47]">
            <input
              type="checkbox"
              checked={autoRenew}
              onChange={(e) => setAutoRenew(e.target.checked)}
              className="rounded border-[#D8D1C0]"
            />
            <span>Enable automatic renewal on maturity</span>
          </label>
          <div className="p-4 bg-[#F8F6EF] border border-[#E2DAC6] rounded grid grid-cols-3 gap-3">
            <div>
              <p className="text-[11px] text-[#5C6B7C]">Principal</p>
              <p className="font-mono font-semibold text-[#172E47] tabular-nums">
                {formatINR(calcPrincipal)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#5C6B7C]">Total Interest (Demo)</p>
              <p className="font-mono font-semibold text-[#166534] tabular-nums">
                {formatINR(calcInterest)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#5C6B7C]">Maturity Value</p>
              <p className="font-mono font-semibold text-[#8C6D2E] tabular-nums">
                {formatINR(calcMaturity)}
              </p>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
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
              Open FD & Print Receipt
            </button>
          </div>
        </form>
      </Modal>

      {/* Premature Closure Modal */}
      <Modal
        open={!!closureTarget}
        onClose={() => setClosureTarget(null)}
        title={`Premature Closure · ${closureTarget?.accountNumber ?? ''}`}
        size="sm"
      >
        <form onSubmit={handlePrematureClose} className="space-y-4 text-xs">
          <p className="text-[#5C6B7C]">
            Original Principal:{' '}
            <strong className="font-mono text-[#172E47]">
              {formatINR(closureTarget?.principalAmount ?? 0)}
            </strong>
          </p>
          <div>
            <label className="block font-medium text-[#172E47] mb-1">
              Settlement Amount (INR) *
            </label>
            <input
              type="number"
              required
              min={1}
              value={closureAmount}
              onChange={(e) => setClosureAmount(e.target.value)}
              className="w-full px-3 py-2 font-mono border border-[#D8D1C0] rounded text-[#172E47]"
            />
          </div>
          <div>
            <label className="block font-medium text-[#172E47] mb-1">Remarks</label>
            <input
              type="text"
              value={closureRemarks}
              onChange={(e) => setClosureRemarks(e.target.value)}
              className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setClosureTarget(null)}
              className="px-4 py-2 border border-[#DED8C9] rounded text-[#172E47]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-[#991B1B] text-white font-medium rounded hover:bg-[#7F1D1D]"
            >
              Confirm Closure
            </button>
          </div>
        </form>
      </Modal>

      <PasswordConfirmDialog
        open={!!confirmDeleteFD}
        onClose={() => setConfirmDeleteFD(null)}
        onConfirm={async (password) => {
          if (!confirmDeleteFD) return { ok: false, error: 'No FD selected.' };
          return deleteFDAccount(confirmDeleteFD.id, password);
        }}
        title="Delete Fixed Deposit?"
        description={`This will permanently delete FD Account ${confirmDeleteFD?.accountNumber ?? ''}. Enter your Admin password to confirm.`}
        confirmLabel="Delete FD"
      />

      <FDPrintModal data={fdReceiptData} onClose={() => setFdReceiptData(null)} />
      <PrintModal doc={printDoc} onClose={() => setPrintDoc(null)} />
    </div>
  );
};
