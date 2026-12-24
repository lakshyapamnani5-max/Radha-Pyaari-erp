import React from 'react';
import { Banknote, Smartphone } from 'lucide-react';
import { PaymentMode } from '../../types';

interface PaymentModeSelectorProps {
  value: PaymentMode;
  onChange: (mode: PaymentMode) => void;
  label?: string;
}

export const PaymentModeSelector: React.FC<PaymentModeSelectorProps> = ({
  value,
  onChange,
  label = 'Payment Mode',
}) => {
  return (
    <div>
      <label className="block font-medium text-[#172E47] mb-1.5">{label}</label>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onChange('Cash')}
          className={`flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded border transition-colors ${
            value === 'Cash'
              ? 'bg-[#172E47] text-white border-[#172E47]'
              : 'bg-white text-[#172E47] border-[#D8D1C0] hover:border-[#B99A55]'
          }`}
        >
          <Banknote className="w-3.5 h-3.5" />
          Cash
        </button>
        <button
          type="button"
          onClick={() => onChange('GPay / UPI')}
          className={`flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded border transition-colors ${
            value === 'GPay / UPI'
              ? 'bg-[#172E47] text-white border-[#172E47]'
              : 'bg-white text-[#172E47] border-[#D8D1C0] hover:border-[#B99A55]'
          }`}
        >
          <Smartphone className="w-3.5 h-3.5" />
          GPay / UPI
        </button>
      </div>
    </div>
  );
};
