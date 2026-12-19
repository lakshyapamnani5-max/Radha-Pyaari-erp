import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, UserRound, Store, Handshake, Car } from 'lucide-react';
import { HandRupeeBannerIcon } from './MobileIllustrations';
import { Modal } from '../common/Modal';

interface MobileLoansProps {
  onBack: () => void;
}

const LOAN_PRODUCTS = [
  {
    name: 'Personal Loan',
    sub: 'For personal requirements',
    icon: UserRound,
  },
  {
    name: 'Business Loan',
    sub: 'For business & self-employment',
    icon: Store,
  },
  {
    name: 'Gold Loan',
    sub: 'Against gold ornaments · Coming Soon',
    icon: Handshake,
  },
  {
    name: 'Vehicle Loan',
    sub: 'For two-wheeler and four-wheeler',
    icon: Car,
  },
];

export const MobileLoans: React.FC<MobileLoansProps> = ({ onBack }) => {
  const [selected, setSelected] = useState<string | null>(null);

  return (
    <div className="px-4 pt-3 pb-4 space-y-5">
      {/* Header matching Reference Screen 6 */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="w-10 h-10 flex items-center justify-center rounded-xl text-[#112C48] hover:bg-[#F2EAD8]"
        >
          <ChevronLeft className="w-6 h-6" strokeWidth={2} />
        </button>
        <h1 className="font-serif-heading text-[20px] font-bold text-[#112C48]">Loans</h1>
        <div className="w-10" />
      </div>

      {/* Champagne Hero Banner */}
      <div className="bg-[#F4EBD7] border border-[#E6D6B5] rounded-2xl p-4 flex items-center gap-3.5">
        <HandRupeeBannerIcon className="w-16 h-14 shrink-0" />
        <div>
          <p className="text-[12px] text-[#3F4E5F]">Fulfil your needs with</p>
          <p className="font-serif-heading text-[20px] font-bold text-[#112C48] leading-tight">
            Society Loans
          </p>
          <p className="text-[11px] text-[#5C6B7C] mt-0.5">Simple process. Member friendly.</p>
        </div>
      </div>

      {/* Product List */}
      <div className="space-y-3">
        <h2 className="font-serif-heading text-[18px] font-bold text-[#112C48] px-0.5">
          Our Loan Products
        </h2>
        <div className="space-y-3">
          {LOAN_PRODUCTS.map((loan) => {
            const Icon = loan.icon;
            return (
              <button
                key={loan.name}
                type="button"
                onClick={() => setSelected(loan.name)}
                className="w-full bg-white border border-[#EAE2D0] hover:border-[#C49A45] rounded-2xl px-4 py-4 flex items-center gap-3.5 shadow-[0_2px_8px_rgba(17,44,72,0.04)] text-left transition-colors"
              >
                <div className="w-10 h-10 rounded-xl bg-[#FAF4E5] flex items-center justify-center shrink-0">
                  <Icon className="w-6 h-6 text-[#B58E3C]" strokeWidth={1.8} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[14.5px] font-bold text-[#112C48] truncate">{loan.name}</p>
                  <p className="text-[12px] text-[#5C6B7C] truncate mt-0.5">{loan.sub}</p>
                </div>
                <ChevronRight className="w-4 h-4 text-[#B58E3C] shrink-0" strokeWidth={2.2} />
              </button>
            );
          })}
        </div>
      </div>

      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected ?? 'Loan Product'}
        subtitle="Coming Soon"
        size="sm"
      >
        <p className="text-sm text-[#3F4E5F] leading-relaxed">
          Applications and eligibility calculators for <strong>{selected}</strong> are coming soon.
          Please contact the Radha Pyaari branch for upcoming launch dates.
        </p>
      </Modal>
    </div>
  );
};
