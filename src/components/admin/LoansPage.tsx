import React from 'react';
import { Briefcase, Car, Bike, UserCheck, Gem, Clock } from 'lucide-react';

const LOAN_CATEGORIES = [
  {
    name: 'Personal Loan',
    description: 'Flexible credit for household needs, education, or medical expenses.',
    icon: UserCheck,
  },
  {
    name: 'Business Loan',
    description: 'Working capital and expansion support for local merchants and SMEs.',
    icon: Briefcase,
  },
  {
    name: 'Car Loan',
    description: 'Structured financing options for new and pre-owned passenger vehicles.',
    icon: Car,
  },
  {
    name: 'Two Wheeler Loan',
    description: 'Quick-disbursal credit schemes for daily commuter motorcycles and scooters.',
    icon: Bike,
  },
  {
    name: 'Gold Loan — Coming Soon',
    description: 'Instant secured lending against pledged gold ornaments with transparent custody.',
    icon: Gem,
  },
];

export const LoansPage: React.FC = () => {
  return (
    <div className="space-y-5 max-w-5xl">
      <div className="bg-white border border-[#E2DAC6] rounded-md p-6 md:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#8C6D2E] flex items-center gap-1.5 mb-1">
            <Clock className="w-3.5 h-3.5" />
            Coming Soon
          </p>
          <h2 className="font-serif-heading text-2xl font-semibold text-[#172E47]">
            Society Loan Portfolio
          </h2>
          <p className="text-sm text-[#5C6B7C] mt-1.5 max-w-xl leading-relaxed">
            Loan origination, eligibility rules, interest schedules, and repayment calculators will
            be added in the next phase once society credit policies are finalized.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {LOAN_CATEGORIES.map((cat) => {
          const Icon = cat.icon;
          return (
            <div
              key={cat.name}
              className="bg-white border border-[#E2DAC6] rounded-md p-5 flex flex-col"
            >
              <div className="w-10 h-10 rounded-md bg-[#F8F6EF] border border-[#E2DAC6] flex items-center justify-center text-[#172E47] mb-3.5">
                <Icon className="w-5 h-5 text-[#B99A55]" />
              </div>
              <h3 className="font-serif-heading text-base font-semibold text-[#172E47]">
                {cat.name}
              </h3>
              <p className="text-xs text-[#5C6B7C] mt-1.5 leading-relaxed flex-1">
                {cat.description}
              </p>
              <p className="text-[11px] font-medium text-[#8C6D2E] mt-4 pt-3 border-t border-[#EFECE4]">
                Module scheduled · Not yet active
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
};
