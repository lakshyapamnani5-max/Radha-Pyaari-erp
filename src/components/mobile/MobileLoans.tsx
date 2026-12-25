import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, UserRound, Store, Handshake, Car } from 'lucide-react';
import { PersonalLoan } from '../../types';
import { formatDate, formatINR } from '../../services/format';
import { HandRupeeBannerIcon } from './MobileIllustrations';
import { Modal } from '../common/Modal';
import { StatusText } from '../common/StatusText';

interface MobileLoansProps {
  loans?: PersonalLoan[];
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

export const MobileLoans: React.FC<MobileLoansProps> = ({ loans = [], onBack }) => {
  const [selected, setSelected] = useState<string | null>(null);
  const [activeLoan, setActiveLoan] = useState<PersonalLoan | null>(null);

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

      {/* My Loans */}
      {loans.length > 0 && (
        <div className="space-y-2.5">
          <h2 className="font-serif-heading text-[18px] font-bold text-[#112C48] px-0.5">
            My Loans
          </h2>
          <div className="space-y-2.5">
            {loans.map((ln) => (
              <button
                key={ln.id}
                type="button"
                onClick={() => setActiveLoan(ln)}
                className="w-full bg-white border border-[#EAE2D0] hover:border-[#C49A45] rounded-2xl p-4 text-left shadow-[0_2px_8px_rgba(17,44,72,0.04)] space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-[#112C48]">
                    {ln.loanNumber}
                  </span>
                  <StatusText status={ln.status} />
                </div>
                <div className="grid grid-cols-3 gap-2 text-[11px] pt-1 border-t border-[#F0E9DA]">
                  <div>
                    <p className="text-[#5C6B7C]">Issued</p>
                    <p className="font-mono font-semibold text-[#112C48]">
                      {formatINR(ln.principalAmount)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#5C6B7C]">Monthly EMI</p>
                    <p className="font-mono font-semibold text-[#8C6D2E]">
                      {formatINR(ln.emiAmount, true)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[#5C6B7C]">Remaining</p>
                    <p className="font-mono font-bold text-[#991B1B]">
                      {formatINR(ln.remainingBalance, true)}
                    </p>
                  </div>
                </div>
                <p className="text-[10.5px] text-[#5C6B7C]">
                  Issued On: {formatDate(ln.issuedDate)} · {ln.tenureMonths}m @ {ln.interestRate}% p.a. · Tap for ledger
                </p>
              </button>
            ))}
          </div>
        </div>
      )}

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
      <Modal
        open={!!activeLoan}
        onClose={() => setActiveLoan(null)}
        title={`Loan Ledger · ${activeLoan?.loanNumber ?? ''}`}
        subtitle={
          activeLoan
            ? `Issued ${formatDate(activeLoan.issuedDate)} · ${activeLoan.tenureMonths}m @ ${activeLoan.interestRate}% p.a.`
            : ''
        }
        size="md"
      >
        {activeLoan && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-3 gap-2 p-3 bg-[#FAF6ED] border border-[#E5DCC7] rounded-xl text-center">
              <div>
                <p className="text-[10.5px] text-[#5C6B7C]">Payable</p>
                <p className="font-mono font-semibold text-[#112C48]">
                  {formatINR(activeLoan.totalPayable, true)}
                </p>
              </div>
              <div>
                <p className="text-[10.5px] text-[#5C6B7C]">Paid</p>
                <p className="font-mono font-semibold text-[#166534]">
                  {formatINR(activeLoan.totalPaid, true)}
                </p>
              </div>
              <div>
                <p className="text-[10.5px] text-[#5C6B7C]">Remaining</p>
                <p className="font-mono font-bold text-[#991B1B]">
                  {formatINR(activeLoan.remainingBalance, true)}
                </p>
              </div>
            </div>

            {activeLoan.payments.length === 0 ? (
              <p className="py-4 text-center text-[#5C6B7C]">No EMI payments recorded yet.</p>
            ) : (
              <div className="divide-y divide-[#EFECE4] max-h-60 overflow-y-auto">
                {activeLoan.payments.map((p) => (
                  <div key={p.id} className="py-2 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-mono text-[#112C48]">{p.referenceNo}</p>
                      <p className="text-[10.5px] text-[#5C6B7C]">
                        {formatDate(p.dateTime)} · {p.paymentMode ?? 'Cash'}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono font-semibold text-[#166534]">
                        {formatINR(p.amount, true)}
                      </p>
                      <p className="text-[10.5px] font-mono text-[#5C6B7C]">
                        Bal: {formatINR(p.balanceAfter, true)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
