import React, { useEffect, useState } from 'react';
import { PaymentMode } from '../../types';
import { formatINR, todayISO } from '../../services/format';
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
  lienRemarks?: string;
}

interface ManageLienModalProps {
  account: LienAccountTarget | null;
  onClose: () => void;
  onSave: (accountId: string, lienAmount: number, remarks?: string) => { ok: boolean; error?: string };
  label?: string;
}

export const ManageLienModal: React.FC<ManageLienModalProps> = ({
  account,
  onClose,
  onSave,
  label = 'Account',
}) => {
  const { db, notify } = useApp();
  const [amountInput, setAmountInput] = useState('');
  const [remarksInput, setRemarksInput] = useState('');

  useEffect(() => {
    if (account) {
      setAmountInput(String(account.lienRemaining ?? account.lienAmount ?? 0));
      setRemarksInput(account.lienRemarks ?? '');
    }
  }, [account]);

  const rate = db.settings.savingsLienInterestRate ?? 18;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!account) return;
    const res = onSave(account.id, Number(amountInput) || 0, remarksInput);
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
          ? `Balance: ${formatINR(account.balance)} · Lien Interest Rate: ${rate}% per month`
          : ''
      }
      size="sm"
    >
      {account && (
        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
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
              className="w-full px-3 py-2.5 text-sm font-mono border border-[#D8D1C0] rounded text-[#172E47] tabular-nums"
            />
          </div>

          <div className="p-3 bg-[#F8F6EF] border border-[#E2DAC6] rounded flex items-center justify-between">
            <span className="text-[#5C6B7C]">Monthly Lien Interest ({rate}% / mo)</span>
            <span className="font-mono font-semibold text-[#8C6D2E] tabular-nums">
              {formatINR(((Number(amountInput) || 0) * rate) / 100, true)}/mo
            </span>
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
      setPrincipalInput(String(remaining));
      setInterestInput(String(Math.round(((remaining * rate) / 100) * 100) / 100));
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
              Interest Received (INR @ {account.lienInterestRate ?? db.settings.savingsLienInterestRate ?? 18}% / mo) *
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
