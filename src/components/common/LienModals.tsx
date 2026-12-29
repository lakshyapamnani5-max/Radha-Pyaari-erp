import React, { useEffect, useState } from 'react';
import { LienTenureUnit, PaymentMode } from '../../types';
import {
  calculateLienEndDate,
  calculateLienTenureInterest,
  formatDate,
  formatINR,
  formatLienTenure,
  todayISO,
} from '../../services/format';
import { useApp } from '../../context/AppContext';
import { Modal } from './Modal';
import { PaymentModeSelector } from './PaymentModeSelector';

export interface LienAccountTarget {
  id: string;
  accountNumber: string;
  balance: number;
  lienAmount?: number;
  lienRemaining?: number;
  lienPaidAmount?: number;
  lienInterestRate?: number;
  lienTenureValue?: number;
  lienTenureUnit?: LienTenureUnit;
  lienEndDate?: string;
  lienRemarks?: string;
}

interface ManageLienModalProps {
  account: LienAccountTarget | null;
  onClose: () => void;
  onSave: (
    accountId: string,
    lienAmount: number,
    remarks?: string,
    tenureValue?: number,
    tenureUnit?: LienTenureUnit,
    interestRate?: number
  ) => { ok: boolean; error?: string };
  label?: string;
  showAvailableAfterLien?: boolean;
}

export const ManageLienModal: React.FC<ManageLienModalProps> = ({
  account,
  onClose,
  onSave,
  label = 'Account',
  showAvailableAfterLien = false,
}) => {
  const { db, notify } = useApp();
  const [amountInput, setAmountInput] = useState('');
  const [rateInput, setRateInput] = useState('');
  const [tenureValue, setTenureValue] = useState('1');
  const [tenureUnit, setTenureUnit] = useState<LienTenureUnit>('Months');
  const [remarksInput, setRemarksInput] = useState('');

  useEffect(() => {
    if (account) {
      setAmountInput(String(account.lienRemaining ?? account.lienAmount ?? 0));
      setRateInput(String(account.lienInterestRate ?? db.settings.savingsLienInterestRate ?? 18));
      setTenureValue(String(account.lienTenureValue ?? 1));
      setTenureUnit(account.lienTenureUnit ?? 'Months');
      setRemarksInput(account.lienRemarks ?? '');
    }
  }, [account, db.settings.savingsLienInterestRate]);

  const rate = Math.max(0, Number(rateInput) || 0);
  const cleanAmount = Number(amountInput) || 0;
  const cleanTenureVal = Math.max(1, Math.round(Number(tenureValue) || 1));
  const dailyInterest = calculateLienTenureInterest(cleanAmount, rate, 1, 'Days');
  const weeklyInterest = calculateLienTenureInterest(cleanAmount, rate, 1, 'Weeks');
  const monthlyInterest = calculateLienTenureInterest(cleanAmount, rate, 1, 'Months');
  const tenureInterest = calculateLienTenureInterest(cleanAmount, rate, cleanTenureVal, tenureUnit);
  const endDate = calculateLienEndDate(todayISO(), cleanTenureVal, tenureUnit);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!account) return;
    const res = onSave(
      account.id,
      cleanAmount,
      remarksInput,
      cleanTenureVal,
      tenureUnit,
      rate
    );
    if (!res.ok) {
      notify(res.error || 'Could not update lien.', 'error');
      return;
    }
    onClose();
  };

  return (
    <Modal
      open={!!account}
      onClose={onClose}
      title={`Manage ${label} Lien · ${account?.accountNumber ?? ''}`}
      subtitle={
        account
          ? `Balance: ${formatINR(account.balance)} · Default Settings Rate: ${db.settings.savingsLienInterestRate ?? 18}% / mo`
          : ''
      }
      size="sm"
    >
      {account && (
        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#172E47] mb-1">
                Custom Lien Amount (INR) *
              </label>
              <input
                type="number"
                required
                min={0}
                max={account.balance}
                step="0.01"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="Enter lien amount (0 to release)"
                className="w-full px-3 py-2 text-sm font-mono border border-[#D8D1C0] rounded text-[#172E47] tabular-nums"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">
                Lien Interest (% / mo) *
              </label>
              <input
                type="number"
                required
                min={0}
                step="0.1"
                value={rateInput}
                onChange={(e) => setRateInput(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-[#D8D1C0] rounded text-[#172E47] tabular-nums"
              />
            </div>
          </div>
          {showAvailableAfterLien && (
            <p className="text-[11px] text-[#5C6B7C] -mt-2">
              Available for withdrawal after lien:{' '}
              <strong className="font-mono text-[#172E47]">
                {formatINR(Math.max(0, account.balance - cleanAmount), true)}
              </strong>
            </p>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#172E47] mb-1">
                Lien Tenure *
              </label>
              <input
                type="number"
                required
                min={1}
                step={1}
                value={tenureValue}
                onChange={(e) => setTenureValue(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">
                Tenure Basis *
              </label>
              <select
                value={tenureUnit}
                onChange={(e) => setTenureUnit(e.target.value as LienTenureUnit)}
                className="w-full px-3 py-2 text-xs border border-[#D8D1C0] rounded bg-white text-[#172E47]"
              >
                <option value="Days">Daily (Day-wise)</option>
                <option value="Weeks">Weekly</option>
                <option value="Months">Monthly</option>
                <option value="Years">Yearly</option>
              </select>
            </div>
          </div>

          <div className="p-3 bg-[#F8F6EF] border border-[#E2DAC6] rounded space-y-1.5">
            <div className="grid grid-cols-3 gap-2 pb-1.5 border-b border-[#E2DAC6]">
              <div>
                <p className="text-[10px] text-[#5C6B7C]">Daily Interest</p>
                <p className="font-mono font-semibold text-[#172E47] tabular-nums">
                  {formatINR(dailyInterest, true)}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-[#5C6B7C]">Weekly Interest</p>
                <p className="font-mono font-semibold text-[#172E47] tabular-nums">
                  {formatINR(weeklyInterest, true)}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-[#5C6B7C]">Monthly Interest</p>
                <p className="font-mono font-semibold text-[#172E47] tabular-nums">
                  {formatINR(monthlyInterest, true)}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between pt-0.5">
              <span className="text-[#5C6B7C]">
                Total ({rate}% / mo · {formatLienTenure(cleanTenureVal, tenureUnit)})
              </span>
              <span className="font-mono font-semibold text-[#8C6D2E] tabular-nums">
                {formatINR(tenureInterest, true)}
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-[#5C6B7C]">
              <span>Lien End / Due Date</span>
              <span className="font-mono text-[#172E47]">{formatDate(endDate)}</span>
            </div>
          </div>

          <div>
            <label className="block font-medium text-[#172E47] mb-1">Remarks</label>
            <input
              type="text"
              value={remarksInput}
              onChange={(e) => setRemarksInput(e.target.value)}
              placeholder="e.g. Lien against advance / security hold"
              className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#EFECE4]">
            {(account.lienAmount ?? 0) > 0 && (
              <button
                type="button"
                onClick={() => {
                  onSave(account.id, 0);
                  onClose();
                }}
                className="mr-auto px-3 py-2 text-[#991B1B] border border-[#DC2626]/40 hover:bg-[#FEF2F2] rounded"
              >
                Release Lien
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-[#DED8C9] rounded text-[#172E47]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-[#172E47] hover:bg-[#1E3A5A] text-white font-medium rounded"
            >
              Save Lien
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
};

interface CollectLienPaymentModalProps {
  account: LienAccountTarget | null;
  onClose: () => void;
  onCollect: (input: {
    accountId: string;
    principalPaid: number;
    interestPaid: number;
    remarks?: string;
    paymentMode?: PaymentMode;
    date?: string;
  }) => { ok: boolean; error?: string };
  label?: string;
}

export const CollectLienPaymentModal: React.FC<CollectLienPaymentModalProps> = ({
  account,
  onClose,
  onCollect,
  label = 'Account',
}) => {
  const { db, notify } = useApp();
  const [principalInput, setPrincipalInput] = useState('');
  const [interestInput, setInterestInput] = useState('');
  const [dateInput, setDateInput] = useState(todayISO());
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('Cash');
  const [remarksInput, setRemarksInput] = useState('');

  useEffect(() => {
    if (account) {
      const remaining = account.lienRemaining ?? account.lienAmount ?? 0;
      const rate = account.lienInterestRate ?? db.settings.savingsLienInterestRate ?? 18;
      const tVal = account.lienTenureValue ?? 1;
      const tUnit = account.lienTenureUnit ?? 'Months';
      setPrincipalInput(String(remaining));
      setInterestInput(String(calculateLienTenureInterest(remaining, rate, tVal, tUnit)));
      setDateInput(todayISO());
      setPaymentMode('Cash');
      setRemarksInput('');
    }
  }, [account, db.settings.savingsLienInterestRate]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!account) return;
    const res = onCollect({
      accountId: account.id,
      principalPaid: Number(principalInput) || 0,
      interestPaid: Number(interestInput) || 0,
      remarks: remarksInput.trim(),
      paymentMode,
      date: dateInput,
    });
    if (!res.ok) {
      notify(res.error || 'Could not record lien payment.', 'error');
      return;
    }
    onClose();
  };

  return (
    <Modal
      open={!!account}
      onClose={onClose}
      title={`Collect ${label} Lien Payment · ${account?.accountNumber ?? ''}`}
      subtitle={
        account
          ? `Lien Taken: ${formatINR(account.lienAmount ?? 0)} · Paid: ${formatINR(
              account.lienPaidAmount ?? 0
            )} · Remaining: ${formatINR(account.lienRemaining ?? account.lienAmount ?? 0)}`
          : ''
      }
      size="sm"
    >
      {account && (
        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium text-[#172E47] mb-1">
              Custom Principal Paid (INR) *
            </label>
            <input
              type="number"
              required
              min={0}
              max={account.lienRemaining ?? account.lienAmount ?? 0}
              step="0.01"
              value={principalInput}
              onChange={(e) => setPrincipalInput(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-[#D8D1C0] rounded text-[#172E47]"
            />
          </div>
          <div>
            <label className="block font-medium text-[#172E47] mb-1">
              Interest Received (INR @ {account.lienInterestRate ?? db.settings.savingsLienInterestRate ?? 18}% / mo
              {account.lienTenureValue && account.lienTenureUnit
                ? ` · ${formatLienTenure(account.lienTenureValue, account.lienTenureUnit)}`
                : ''}
              ) *
            </label>
            <input
              type="number"
              required
              min={0}
              step="0.01"
              value={interestInput}
              onChange={(e) => setInterestInput(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-[#D8D1C0] rounded text-[#172E47]"
            />
          </div>
          <div className="p-3 bg-[#F0FDF4] border border-[#BBF7D0] rounded flex justify-between font-semibold text-[#166534]">
            <span>Total Received:</span>
            <span className="font-mono">
              {formatINR((Number(principalInput) || 0) + (Number(interestInput) || 0), true)}
            </span>
          </div>
          <PaymentModeSelector value={paymentMode} onChange={setPaymentMode} />
          <div>
            <label className="block font-medium text-[#172E47] mb-1">Collection Date</label>
            <input
              type="date"
              value={dateInput}
              onChange={(e) => setDateInput(e.target.value)}
              className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
            />
          </div>
          <div>
            <label className="block font-medium text-[#172E47] mb-1">Remarks</label>
            <input
              type="text"
              value={remarksInput}
              onChange={(e) => setRemarksInput(e.target.value)}
              placeholder="Optional note"
              className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#EFECE4]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-[#DED8C9] rounded text-[#172E47]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-[#166534] hover:bg-[#14532D] text-white font-medium rounded"
            >
              Record Lien Payment
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
};
