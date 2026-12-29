import React, { useEffect, useState } from 'react';
import { Plus, Printer, CalendarCheck, AlertTriangle, Trash2, Shield, IndianRupee } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useScopedDb } from '../../hooks/useScopedDb';
import { PaymentMode, RDAccount, RDInstallment } from '../../types';
import { PaymentModeSelector } from '../common/PaymentModeSelector';
import { formatDate, formatINR, todayISO } from '../../services/format';
import { calculateRDMaturity } from '../../services/storage';
import { StatusText } from '../common/StatusText';
import { ConfirmDialog, Modal } from '../common/Modal';
import { PrintModal, PrintPayload } from '../common/PrintModal';
import { ManageLienModal, CollectLienPaymentModal } from '../common/LienModals';

export const RecurringDepositsPage: React.FC = () => {
  const { openRDAccount, collectRDInstallment, markRDInstallmentMissed, deleteRDInstallment, updateRDLien, recordRDLienPayment, notify } = useApp();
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
  const [monthlyAmount, setMonthlyAmount] = useState('2500');
  const [tenureMonths, setTenureMonths] = useState('12');
  const [rate, setRate] = useState(String(db.settings.rdInterestRate));
  const [startDate, setStartDate] = useState(todayISO());
  const [openPaymentMode, setOpenPaymentMode] = useState<PaymentMode>('Cash');
  const [collectPaymentMode, setCollectPaymentMode] = useState<PaymentMode>('Cash');
  const [collectInstTarget, setCollectInstTarget] = useState<RDInstallment | null>(null);
  const [collectCustomAmount, setCollectCustomAmount] = useState('');
  const [collectDate, setCollectDate] = useState(todayISO());
  const [collectApplyPenalty, setCollectApplyPenalty] = useState(false);
  const [deleteInstTarget, setDeleteInstTarget] = useState<RDInstallment | null>(null);
  const [lienRD, setLienRD] = useState<RDAccount | null>(null);
  const [lienPayRD, setLienPayRD] = useState<RDAccount | null>(null);

  const [selectedRD, setSelectedRD] = useState<RDAccount | null>(null);
  const [printDoc, setPrintDoc] = useState<PrintPayload | null>(null);

  const calcMaturity = calculateRDMaturity(
    Number(monthlyAmount) || 0,
    Number(rate) || 0,
    Number(tenureMonths) || 12
  );

  const activeRD = selectedRD
    ? db.rdAccounts.find((r) => r.id === selectedRD.id) ?? selectedRD
    : null;

  const handleOpenRD = (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberId) {
      notify('Please register and select a member first.', 'error');
      return;
    }
    const amt = Number(monthlyAmount);
    if (amt < 100) {
      notify('Minimum monthly RD instalment is ₹100.', 'error');
      return;
    }
    const { rd, txn } = openRDAccount({
      memberId,
      monthlyAmount: amt,
      interestRate: Number(rate) || db.settings.rdInterestRate,
      tenureMonths: Number(tenureMonths) || 12,
      startDate,
      paymentMode: openPaymentMode,
    });
    setOpenModal(false);
    notify(`RD Account ${rd.accountNumber} opened with 1st instalment collected.`);
    printRDReceipt(rd, txn.referenceNo);
  };

  const printRDReceipt = (rd: RDAccount, refNo?: string) => {
    const member = db.members.find((m) => m.id === rd.memberId);
    setPrintDoc({
      title: 'Recurring Deposit (RD) Receipt',
      referenceNo: refNo ?? rd.accountNumber,
      subtitle: 'Illustrative demo interest rate — not an actual society rate.',
      amountHighlight: { label: 'Projected Maturity Value', value: formatINR(rd.maturityAmount) },
      rows: [
        { label: 'RD Account No.', value: rd.accountNumber, mono: true, emphasis: true },
        { label: 'Member Name', value: member?.fullName ?? rd.memberId, emphasis: true },
        { label: 'Monthly Instalment', value: formatINR(rd.monthlyAmount), mono: true },
        { label: 'Interest Rate (Demo)', value: `${rd.interestRate}% p.a.` },
        { label: 'Tenure', value: `${rd.tenureMonths} Months` },
        { label: 'Total Deposited', value: formatINR(rd.totalDeposited), mono: true },
        { label: 'Start Date', value: formatDate(rd.startDate) },
        { label: 'Maturity Date', value: formatDate(rd.maturityDate) },
      ],
    });
  };

  const totalRD = db.rdAccounts.reduce((s, r) => s + r.totalDeposited, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif-heading text-xl font-semibold text-[#172E47]">
            Recurring Deposits (RD)
          </h2>
          <p className="text-xs text-[#5C6B7C] mt-0.5 tabular-nums">
            Total deposited: <strong className="text-[#172E47]">{formatINR(totalRD)}</strong> ·
            Late penalty: {formatINR(db.settings.rdPenaltyPerMissedMonth)} / missed month (demo
            setting)
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpenModal(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#172E47] hover:bg-[#1E3A5A] rounded whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          Open RD Account
        </button>
      </div>

      <div className="bg-white border border-[#E2DAC6] rounded-md overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8F6EF]/80 border-b border-[#E2DAC6] text-[11px] font-semibold text-[#5C6B7C]">
                <th className="px-4 py-2.5">RD No.</th>
                <th className="px-4 py-2.5">Member</th>
                <th className="px-4 py-2.5">Monthly / Tenure</th>
                <th className="px-4 py-2.5">Progress</th>
                <th className="px-4 py-2.5 text-right">Deposited</th>
                <th className="px-4 py-2.5 text-right">Maturity Est.</th>
                <th className="px-4 py-2.5">Maturity Date</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE4] text-xs">
              {db.rdAccounts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-xs text-[#5C6B7C]">
                    No recurring deposits yet. Click &ldquo;Open RD Account&rdquo; to create one.
                  </td>
                </tr>
              ) : (
                db.rdAccounts.map((rd) => {
                const member = db.members.find((m) => m.id === rd.memberId);
                const paid = rd.installments.filter((i) => i.status === 'Paid').length;
                const missed = rd.installments.filter((i) => i.status === 'Missed').length;
                return (
                  <tr key={rd.id} className="hover:bg-[#F8F6EF]/50 transition-colors">
                    <td className="px-4 py-3 font-mono text-[#172E47] whitespace-nowrap">
                      {rd.accountNumber}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <p className="font-medium text-[#172E47]">{member?.fullName ?? rd.memberId}</p>
                      <p className="font-mono text-[11px] text-[#5C6B7C]">{rd.memberId}</p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="font-mono">{formatINR(rd.monthlyAmount)}</span> ·{' '}
                      {rd.tenureMonths}M ({rd.interestRate}%)
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="tabular-nums text-[#172E47]">
                        {paid}/{rd.tenureMonths} paid
                      </span>
                      {missed > 0 && (
                        <span className="ml-2 text-[#991B1B] font-medium">· {missed} missed</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-[#172E47] tabular-nums">
                      <div>{formatINR(rd.totalDeposited)}</div>
                      {(rd.lienRemaining ?? 0) > 0 && (
                        <div className="text-[10px] font-normal text-[#B45309] mt-0.5">
                          Lien: {formatINR(rd.lienRemaining ?? 0)}
                        </div>
                      )}
                      {(rd.lienRemaining ?? 0) === 0 && (rd.lienAmount ?? 0) > 0 && (
                        <div className="text-[10px] font-normal text-[#166534] mt-0.5">
                          Lien Cleared
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[#166534] tabular-nums">
                      {formatINR(rd.maturityAmount)}
                    </td>
                    <td className="px-4 py-3 text-[#5C6B7C] whitespace-nowrap">
                      {formatDate(rd.maturityDate)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedRD(rd)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-white bg-[#172E47] rounded hover:bg-[#1E3A5A]"
                        >
                          <CalendarCheck className="w-3 h-3" />
                          Instalments
                        </button>
                        <button
                          type="button"
                          onClick={() => setLienRD(rd)}
                          title="Set or Clear Lien"
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#B45309] border border-[#D97706] rounded hover:bg-[#FFFBEB]"
                        >
                          <Shield className="w-3 h-3" />
                          Lien
                        </button>
                        {(rd.lienRemaining ?? 0) > 0 && (
                          <button
                            type="button"
                            onClick={() => setLienPayRD(rd)}
                            title="Pay Lien Amount"
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-white bg-[#B45309] rounded hover:bg-[#92400E]"
                          >
                            <IndianRupee className="w-3 h-3" />
                            Pay Lien
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => printRDReceipt(rd)}
                          title="RD Receipt"
                          className="p-1.5 text-[#8C6D2E] hover:bg-[#F8F6EF] rounded"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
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

      {/* Open RD Modal */}
      <Modal
        open={openModal}
        onClose={() => setOpenModal(false)}
        title="Open New Recurring Deposit"
        size="md"
      >
        <form onSubmit={handleOpenRD} className="space-y-4 text-xs">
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
                Register a member before opening a recurring deposit.
              </p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label className="block font-medium text-[#172E47] mb-1">
                Monthly Instalment (INR)
              </label>
              <input
                type="number"
                min={100}
                required
                value={monthlyAmount}
                onChange={(e) => setMonthlyAmount(e.target.value)}
                className="w-full px-3 py-2 font-mono border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Tenure (Months)</label>
              <select
                value={tenureMonths}
                onChange={(e) => setTenureMonths(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-[#D8D1C0] rounded text-[#172E47]"
              >
                <option value="12">12 Months</option>
                <option value="24">24 Months</option>
                <option value="36">36 Months</option>
                <option value="60">60 Months</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">
                Interest Rate (% p.a. Demo)
              </label>
              <input
                type="number"
                step="0.05"
                min={1}
                max={20}
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                className="w-full px-3 py-2 font-mono border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Start Date</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>
            <div className="sm:col-span-2">
              <PaymentModeSelector value={openPaymentMode} onChange={setOpenPaymentMode} />
            </div>
          </div>
          <div className="p-4 bg-[#F8F6EF] border border-[#E2DAC6] rounded flex items-center justify-between">
            <div>
              <p className="text-[11px] text-[#5C6B7C]">Total Principal</p>
              <p className="font-mono font-semibold text-[#172E47] tabular-nums">
                {formatINR((Number(monthlyAmount) || 0) * (Number(tenureMonths) || 12))}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[11px] text-[#5C6B7C]">Estimated Maturity (Demo)</p>
              <p className="font-mono text-base font-semibold text-[#8C6D2E] tabular-nums">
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
              Open RD & Collect #1
            </button>
          </div>
        </form>
      </Modal>

      {/* Instalment Schedule & Collection Modal */}
      <Modal
        open={!!activeRD}
        onClose={() => setSelectedRD(null)}
        title={`RD Instalment Schedule · ${activeRD?.accountNumber ?? ''}`}
        subtitle={
          activeRD
            ? `Monthly: ${formatINR(activeRD.monthlyAmount)} · Paid so far: ${formatINR(
                activeRD.totalDeposited
              )} · Penalty paid: ${formatINR(activeRD.penaltyPaid)}`
            : ''
        }
        size="lg"
      >
        {activeRD && (
          <div className="space-y-3">
            <div className="max-w-xs">
              <PaymentModeSelector
                value={collectPaymentMode}
                onChange={setCollectPaymentMode}
                label="Collection Payment Mode"
              />
            </div>
            <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F8F6EF] border-b border-[#E2DAC6] text-[11px] font-semibold text-[#5C6B7C]">
                  <th className="px-3 py-2">#</th>
                  <th className="px-3 py-2">Due Date</th>
                  <th className="px-3 py-2 text-right">Amount</th>
                  <th className="px-3 py-2 text-right">Penalty</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Paid Date / Ref</th>
                  <th className="px-3 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4]">
                {activeRD.installments.map((inst) => (
                  <tr key={inst.number}>
                    <td className="px-3 py-2 font-mono">{inst.number}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{formatDate(inst.dueDate)}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">
                      {formatINR(inst.amount)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-[#991B1B] tabular-nums">
                      {inst.penalty > 0 ? formatINR(inst.penalty) : '—'}
                    </td>
                    <td className="px-3 py-2">
                      <StatusText status={inst.status} />
                    </td>
                    <td className="px-3 py-2 font-mono text-[11px] text-[#5C6B7C] whitespace-nowrap">
                      {inst.paidDate ? formatDate(inst.paidDate) : '—'}
                      {inst.transactionId ? ` · ${inst.transactionId}` : ''}
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      {inst.status !== 'Paid' ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setCollectInstTarget(inst);
                              setCollectCustomAmount('');
                              setCollectDate(todayISO());
                              setCollectApplyPenalty(inst.status === 'Missed');
                            }}
                            className="px-2.5 py-1 text-[11px] font-medium text-white bg-[#172E47] rounded hover:bg-[#1E3A5A]"
                          >
                            Collect{inst.status === 'Missed' ? ' + Penalty' : ''}
                          </button>
                          {inst.status === 'Pending' && (
                            <button
                              type="button"
                              onClick={() => markRDInstallmentMissed(activeRD.id, inst.number)}
                              title="Mark as missed"
                              className="p-1 text-[#991B1B] hover:bg-[#FEF2F2] rounded"
                            >
                              <AlertTriangle className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setDeleteInstTarget(inst)}
                          title="Delete paid instalment (reopens Collect for this date)"
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#991B1B] hover:bg-[#FEF2F2] rounded"
                        >
                          <Trash2 className="w-3 h-3" />
                          Delete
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
      </Modal>

      {/* Custom RD Instalment Collection Modal */}
      <Modal
        open={!!(activeRD && collectInstTarget)}
        onClose={() => setCollectInstTarget(null)}
        title={`Collect RD Instalment #${collectInstTarget?.number ?? ''}`}
        subtitle={
          activeRD && collectInstTarget
            ? `${activeRD.accountNumber} · Due Date: ${formatDate(collectInstTarget.dueDate)}`
            : ''
        }
        size="sm"
      >
        {activeRD && collectInstTarget && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const customAmt = Number(collectCustomAmount);
              if (!Number.isFinite(customAmt) || customAmt <= 0) {
                notify('Enter a valid instalment amount greater than zero.', 'error');
                return;
              }
              const txn = collectRDInstallment(
                activeRD.id,
                collectInstTarget.number,
                collectApplyPenalty,
                collectPaymentMode,
                customAmt,
                collectDate
              );
              if (txn) {
                notify(
                  `Collected instalment #${collectInstTarget.number} (${formatINR(txn.amount)}).`
                );
              }
              setCollectInstTarget(null);
            }}
            className="space-y-4 text-xs"
          >
            <div>
              <label className="block font-medium text-[#172E47] mb-1">
                Custom Instalment Amount (INR) *
              </label>
              <input
                type="number"
                required
                min={1}
                step="0.01"
                value={collectCustomAmount}
                onChange={(e) => setCollectCustomAmount(e.target.value)}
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

            {collectInstTarget.status === 'Missed' && (
              <label className="flex items-center gap-2 text-[#172E47]">
                <input
                  type="checkbox"
                  checked={collectApplyPenalty}
                  onChange={(e) => setCollectApplyPenalty(e.target.checked)}
                  className="rounded border-[#D8D1C0]"
                />
                <span>
                  Include late penalty (
                  {formatINR(collectInstTarget.penalty || db.settings.rdPenaltyPerMissedMonth)})
                </span>
              </label>
            )}

            <PaymentModeSelector
              value={collectPaymentMode}
              onChange={setCollectPaymentMode}
              label="Payment Mode"
            />

            <div className="flex justify-end gap-2 pt-2 border-t border-[#EFECE4]">
              <button
                type="button"
                onClick={() => setCollectInstTarget(null)}
                className="px-4 py-2 border border-[#DED8C9] rounded text-[#172E47]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-[#172E47] hover:bg-[#1E3A5A] text-white font-medium rounded"
              >
                Collect Instalment
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={!!(activeRD && deleteInstTarget)}
        onClose={() => setDeleteInstTarget(null)}
        onConfirm={() => {
          if (activeRD && deleteInstTarget) {
            deleteRDInstallment(activeRD.id, deleteInstTarget.number);
          }
        }}
        title={`Delete Instalment #${deleteInstTarget?.number ?? ''}?`}
        description={`This will remove the paid entry for ${formatDate(
          deleteInstTarget?.dueDate
        )} and reopen the Collect option for that date.`}
        confirmLabel="Delete & Reopen"
        destructive
      />

      <ManageLienModal
        onClose={() => setLienRD(null)}
        account={lienRD ? {
          id: lienRD.id,
          accountNumber: lienRD.accountNumber,
          balance: lienRD.totalDeposited,
          lienAmount: lienRD.lienAmount,
          lienRemaining: lienRD.lienRemaining,
          lienPaidAmount: lienRD.lienPaidAmount,
          lienInterestRate: lienRD.lienInterestRate,
          lienTenureValue: lienRD.lienTenureValue,
          lienTenureUnit: lienRD.lienTenureUnit,
          lienEndDate: lienRD.lienEndDate,
          lienRemarks: lienRD.lienRemarks,
        } : null}
        label="RD"
        onSave={updateRDLien}
      />

      <CollectLienPaymentModal
        onClose={() => setLienPayRD(null)}
        account={lienPayRD ? {
          id: lienPayRD.id,
          accountNumber: lienPayRD.accountNumber,
          balance: lienPayRD.totalDeposited,
          lienAmount: lienPayRD.lienAmount,
          lienRemaining: lienPayRD.lienRemaining,
          lienPaidAmount: lienPayRD.lienPaidAmount,
          lienInterestRate: lienPayRD.lienInterestRate,
          lienTenureValue: lienPayRD.lienTenureValue,
          lienTenureUnit: lienPayRD.lienTenureUnit,
          lienEndDate: lienPayRD.lienEndDate,
          lienRemarks: lienPayRD.lienRemarks,
        } : null}
        label="RD"
        onCollect={(input) =>
          recordRDLienPayment({
            rdId: input.accountId,
            principalPaid: input.principalPaid,
            interestPaid: input.interestPaid,
            paymentMode: input.paymentMode,
            date: input.date,
            remarks: input.remarks,
          })
        }
      />

      <PrintModal doc={printDoc} onClose={() => setPrintDoc(null)} />
    </div>
  );
};
