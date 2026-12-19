import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Coins,
  CalendarClock,
  HandCoins,
  Landmark,
  Printer,
} from 'lucide-react';
import {
  FDAccount,
  InterestPayoutType,
  MDAccount,
  Member,
  RDAccount,
  TransactionRecord,
} from '../../types';
import { useApp } from '../../context/AppContext';
import { formatDate, formatINR } from '../../services/format';
import { calculateFDMaturity } from '../../services/storage';
import { PrintPayload } from '../common/PrintModal';
import { Modal } from '../common/Modal';
import { StatusText } from '../common/StatusText';
import { EmptyState } from '../common/EmptyState';
import { MobileView } from '../../pages/MobileBankingApp';
import { GoldCoinsBannerIcon } from './MobileIllustrations';

interface MobileDepositsProps {
  member: Member;
  mode: 'hub' | 'fd' | 'rd' | 'md';
  md: MDAccount[];
  fd: FDAccount[];
  rd: RDAccount[];
  transactions: TransactionRecord[];
  onBack: () => void;
  onSelectMode: (m: 'fd' | 'rd' | 'md') => void;
  onNavigate: (view: MobileView) => void;
  onPrint: (doc: PrintPayload) => void;
}

export const MobileDeposits: React.FC<MobileDepositsProps> = ({
  member,
  mode,
  md,
  fd,
  rd,
  transactions,
  onBack,
  onSelectMode,
  onNavigate,
  onPrint,
}) => {
  const { db } = useApp();

  // FD Calculator state (matching Reference Screen 5)
  const [depositAmount, setDepositAmount] = useState('100000');
  const [selectedSchemeId, setSelectedSchemeId] = useState(
    db.settings.fdSchemes[1]?.id ?? db.settings.fdSchemes[0]?.id ?? ''
  );
  const [requestOpen, setRequestOpen] = useState(false);

  const activeScheme =
    db.settings.fdSchemes.find((s) => s.id === selectedSchemeId) ?? db.settings.fdSchemes[0];
  const calcPrincipal = Math.max(0, Number(depositAmount.replace(/[^\d]/g, '')) || 0);
  const calcMaturity = activeScheme
    ? calculateFDMaturity(
        calcPrincipal,
        activeScheme.rate,
        activeScheme.tenureMonths,
        InterestPayoutType.Cumulative
      )
    : calcPrincipal;

  // Services Hub
  if (mode === 'hub') {
    const items = [
      {
        title: 'Fixed Deposit (FD)',
        sub: `${fd.length} active · Calculate & view receipts`,
        icon: Landmark,
        action: () => onSelectMode('fd'),
      },
      {
        title: 'Recurring Deposit (RD)',
        sub: `${rd.length} active · Monthly instalment tracker`,
        icon: CalendarClock,
        action: () => onSelectMode('rd'),
      },
      {
        title: 'Daily Savings / Mini Deposits (MD)',
        sub: `${md.length} active · Collection history`,
        icon: Coins,
        action: () => onSelectMode('md'),
      },
      {
        title: 'Society Loans',
        sub: 'Personal, Business, Gold & Vehicle (Coming Soon)',
        icon: HandCoins,
        action: () => onNavigate('loans'),
      },
    ];

    return (
      <div className="px-4 pt-3 pb-4 space-y-4">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="w-10 h-10 flex items-center justify-center rounded-xl text-[#112C48] hover:bg-[#F2EAD8]"
          >
            <ChevronLeft className="w-6 h-6" strokeWidth={2} />
          </button>
          <h1 className="font-serif-heading text-[20px] font-bold text-[#112C48]">Services</h1>
          <div className="w-10" />
        </div>

        <div className="bg-[#F4EBD7] border border-[#E6D6B5] rounded-2xl p-4 flex items-center gap-3.5">
          <GoldCoinsBannerIcon className="w-14 h-14 shrink-0" />
          <div>
            <p className="text-[12px] text-[#556474]">Radha Pyaari Society</p>
            <p className="font-serif-heading text-[18px] font-bold text-[#112C48] leading-snug">
              Deposits & Services
            </p>
            <p className="text-[11px] text-[#556474] mt-0.5">
              View holdings, receipts & estimates
            </p>
          </div>
        </div>

        <div className="space-y-3">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.title}
                type="button"
                onClick={item.action}
                className="w-full bg-white border border-[#EAE2D0] hover:border-[#C49A45] rounded-2xl p-4 flex items-center gap-3.5 shadow-[0_2px_8px_rgba(17,44,72,0.04)] text-left transition-colors"
              >
                <div className="w-11 h-11 rounded-xl bg-[#FAF4E5] border border-[#E7DAB9] flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5 text-[#B58E3C]" strokeWidth={1.8} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[14px] font-semibold text-[#112C48] truncate">{item.title}</p>
                  <p className="text-[11.5px] text-[#5C6B7C] truncate mt-0.5">{item.sub}</p>
                </div>
                <ChevronRight className="w-4 h-4 text-[#B58E3C] shrink-0" />
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // Exact Reference Screen 5: Fixed Deposit (FD)
  if (mode === 'fd') {
    return (
      <div className="px-4 pt-3 pb-4 space-y-4">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="w-10 h-10 flex items-center justify-center rounded-xl text-[#112C48] hover:bg-[#F2EAD8]"
          >
            <ChevronLeft className="w-6 h-6" strokeWidth={2} />
          </button>
          <h1 className="font-serif-heading text-[20px] font-bold text-[#112C48]">
            Fixed Deposit (FD)
          </h1>
          <div className="w-10" />
        </div>

        {/* Champagne Banner Card */}
        <div className="bg-[#F4EBD7] border border-[#E6D6B5] rounded-2xl p-4 flex items-center gap-3.5">
          <GoldCoinsBannerIcon className="w-16 h-14 shrink-0" />
          <div className="min-w-0">
            <p className="text-[12px] text-[#3F4E5F]">Grow your savings with</p>
            <p className="font-serif-heading text-[20px] font-bold text-[#112C48] leading-tight">
              Fixed Deposit
            </p>
            <p className="text-[11px] text-[#5C6B7C] mt-0.5">
              Attractive interest rates & secure.
            </p>
          </div>
        </div>

        {/* Calculator Form matching Reference Screen 5 */}
        <div className="space-y-3.5 pt-1">
          <div>
            <label className="block text-[12.5px] font-semibold text-[#112C48] mb-1.5">
              Deposit Amount
            </label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 font-semibold text-[#112C48]">
                ₹
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={depositAmount}
                onChange={(e) => setDepositAmount(e.target.value.replace(/[^\d]/g, ''))}
                className="w-full pl-9 pr-4 py-3 text-[15px] font-bold text-[#112C48] bg-white border border-[#DED6C3] rounded-xl tabular-nums shadow-[0_1px_3px_rgba(17,44,72,0.04)] focus:outline-none focus:border-[#B58E3C]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[12.5px] font-semibold text-[#112C48] mb-1.5">
              Tenure
            </label>
            <select
              value={selectedSchemeId}
              onChange={(e) => setSelectedSchemeId(e.target.value)}
              className="w-full px-4 py-3 text-[14px] font-semibold text-[#112C48] bg-white border border-[#DED6C3] rounded-xl shadow-[0_1px_3px_rgba(17,44,72,0.04)] focus:outline-none focus:border-[#B58E3C]"
            >
              {db.settings.fdSchemes.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.tenureMonths} Months
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[12.5px] font-semibold text-[#112C48] mb-1.5">
              Interest Rate (p.a.)
            </label>
            <div className="w-full px-4 py-3 text-[15px] font-bold text-[#112C48] bg-[#EFE3C6] border border-[#D8C293] rounded-xl tabular-nums flex items-center justify-between">
              <span>{activeScheme ? `${activeScheme.rate.toFixed(2)}%` : '—'}</span>
              <span className="text-[10.5px] font-normal text-[#6C5729]">Illustrative rate</span>
            </div>
          </div>

          <div>
            <label className="block text-[12.5px] font-semibold text-[#112C48] mb-1.5">
              Maturity Amount (Approx.)
            </label>
            <div className="w-full px-4 py-3 text-[16px] font-bold text-[#112C48] bg-[#F2EEE4] border border-[#DDD5C2] rounded-xl tabular-nums">
              {formatINR(calcMaturity)}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setRequestOpen(true)}
            className="w-full py-3.5 text-[15px] font-semibold text-white bg-gradient-to-b from-[#1A3E63] to-[#0E2640] hover:from-[#1F4873] hover:to-[#112D4C] rounded-xl shadow-[0_6px_14px_rgba(17,44,72,0.22)] transition-all mt-1"
          >
            Open FD
          </button>
        </div>

        {/* Member's Existing FDs */}
        {fd.length > 0 && (
          <div className="pt-3 space-y-2.5">
            <h2 className="font-serif-heading text-[16px] font-bold text-[#112C48]">
              My Active Fixed Deposits
            </h2>
            {fd.map((acc) => (
              <div
                key={acc.id}
                className="bg-white border border-[#EAE2D0] rounded-2xl p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-mono text-xs font-semibold text-[#112C48]">
                      {acc.accountNumber}
                    </p>
                    <p className="text-[11px] text-[#5C6B7C]">{acc.schemeName}</p>
                  </div>
                  <StatusText status={acc.status} />
                </div>
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#F0E9DA] text-xs">
                  <div>
                    <p className="text-[10.5px] text-[#5C6B7C]">Principal</p>
                    <p className="font-mono font-bold text-[#112C48]">{formatINR(acc.principalAmount)}</p>
                  </div>
                  <div>
                    <p className="text-[10.5px] text-[#5C6B7C]">Maturity</p>
                    <p className="font-mono font-bold text-[#16A34A]">{formatINR(acc.maturityAmount)}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10.5px] text-[#5C6B7C]">Due Date</p>
                    <p className="font-medium text-[#112C48]">{formatDate(acc.maturityDate)}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onPrint({
                      title: 'Fixed Deposit (FD) Receipt',
                      referenceNo: acc.accountNumber,
                      subtitle: 'Illustrative demo rate',
                      amountHighlight: { label: 'Maturity Value', value: formatINR(acc.maturityAmount) },
                      rows: [
                        { label: 'Member Name', value: member.fullName },
                        { label: 'Principal', value: formatINR(acc.principalAmount), mono: true },
                        { label: 'Rate (Demo)', value: `${acc.interestRate}% p.a.` },
                        { label: 'Maturity Date', value: formatDate(acc.maturityDate) },
                      ],
                    })
                  }
                  className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#A88235] hover:text-[#112C48]"
                >
                  <Printer className="w-3.5 h-3.5" />
                  View FD Receipt
                </button>
              </div>
            ))}
          </div>
        )}

        <Modal
          open={requestOpen}
          onClose={() => setRequestOpen(false)}
          title="FD Estimate Summary"
          size="sm"
        >
          <div className="space-y-3 text-xs">
            <p className="text-[#5C6B7C] leading-relaxed">
              Fixed deposits are opened at the Radha Pyaari branch (online transfers are disabled on
              this portal). Present this estimate at the counter:
            </p>
            <div className="bg-[#FAF6ED] border border-[#E5DCC7] rounded-xl p-4 space-y-2">
              <div className="flex justify-between">
                <span className="text-[#5C6B7C]">Member</span>
                <span className="font-semibold text-[#112C48]">{member.id}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5C6B7C]">Principal</span>
                <span className="font-mono font-bold text-[#112C48]">{formatINR(calcPrincipal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5C6B7C]">Tenure</span>
                <span className="text-[#112C48]">{activeScheme?.tenureMonths} Months</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5C6B7C]">Illustrative Rate</span>
                <span className="font-semibold text-[#A88235]">{activeScheme?.rate}% p.a.</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[#E5DCC7]">
                <span className="font-semibold text-[#112C48]">Est. Maturity</span>
                <span className="font-mono font-bold text-[#16A34A]">{formatINR(calcMaturity)}</span>
              </div>
            </div>
          </div>
        </Modal>
      </div>
    );
  }

  // RD View
  if (mode === 'rd') {
    return (
      <div className="px-4 pt-3 pb-4 space-y-4">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="w-10 h-10 flex items-center justify-center rounded-xl text-[#112C48] hover:bg-[#F2EAD8]"
          >
            <ChevronLeft className="w-6 h-6" strokeWidth={2} />
          </button>
          <h1 className="font-serif-heading text-[20px] font-bold text-[#112C48]">
            Recurring Deposit (RD)
          </h1>
          <div className="w-10" />
        </div>

        {rd.length === 0 ? (
          <EmptyState
            title="No Recurring Deposits"
            description="Visit the branch to start a monthly Recurring Deposit."
          />
        ) : (
          rd.map((acc) => {
            const paid = acc.installments.filter((i) => i.status === 'Paid').length;
            return (
              <div
                key={acc.id}
                className="bg-white border border-[#EAE2D0] rounded-2xl p-4 space-y-3"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-[11px] font-medium text-[#A88235]">
                      {formatINR(acc.monthlyAmount)} / month · {acc.tenureMonths} Months
                    </p>
                    <p className="font-mono text-sm font-semibold text-[#112C48]">
                      {acc.accountNumber}
                    </p>
                  </div>
                  <StatusText status={acc.status} />
                </div>
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#F0E9DA] text-xs">
                  <div>
                    <p className="text-[10.5px] text-[#5C6B7C]">Deposited</p>
                    <p className="font-mono font-bold text-[#112C48]">{formatINR(acc.totalDeposited)}</p>
                  </div>
                  <div>
                    <p className="text-[10.5px] text-[#5C6B7C]">Est. Maturity</p>
                    <p className="font-mono font-bold text-[#16A34A]">{formatINR(acc.maturityAmount)}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10.5px] text-[#5C6B7C]">Paid</p>
                    <p className="font-semibold text-[#112C48] tabular-nums">
                      {paid}/{acc.tenureMonths}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onPrint({
                      title: 'Recurring Deposit (RD) Schedule',
                      referenceNo: acc.accountNumber,
                      subtitle: `${member.fullName} · ${formatINR(acc.monthlyAmount)}/month`,
                      amountHighlight: {
                        label: 'Total Deposited',
                        value: formatINR(acc.totalDeposited),
                      },
                      table: {
                        headers: ['#', 'Due Date', 'Status', 'Amount'],
                        rows: acc.installments.slice(0, 12).map((inst) => ({
                          cells: [
                            String(inst.number),
                            formatDate(inst.dueDate),
                            inst.status,
                            formatINR(inst.amount),
                          ],
                          rightAlign: [3],
                        })),
                      },
                    })
                  }
                  className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#A88235]"
                >
                  <Printer className="w-3.5 h-3.5" />
                  View Instalment Schedule
                </button>
              </div>
            );
          })
        )}
      </div>
    );
  }

  // MD View
  return (
    <div className="px-4 pt-3 pb-4 space-y-4">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="w-10 h-10 flex items-center justify-center rounded-xl text-[#112C48] hover:bg-[#F2EAD8]"
        >
          <ChevronLeft className="w-6 h-6" strokeWidth={2} />
        </button>
        <h1 className="font-serif-heading text-[20px] font-bold text-[#112C48]">
          Mini Deposits (MD)
        </h1>
        <div className="w-10" />
      </div>

      {md.length === 0 ? (
        <EmptyState
          title="No Daily Savings / Mini Deposits (MD)"
          description="Contact the branch to start a daily or weekly mini deposit plan."
        />
      ) : (
        md.map((acc) => {
          const hist = transactions.filter((t) => t.accountNumber === acc.accountNumber);
          return (
            <div
              key={acc.id}
              className="bg-white border border-[#EAE2D0] rounded-2xl p-4 space-y-3"
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[11px] font-medium text-[#A88235]">
                    Daily Savings / Mini Deposit (MD)
                  </p>
                  <p className="font-mono text-sm font-semibold text-[#112C48]">
                    {acc.accountNumber}
                  </p>
                </div>
                <StatusText status={acc.status} />
              </div>
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#F0E9DA] text-xs">
                <div>
                  <p className="text-[10.5px] text-[#5C6B7C]">Collected</p>
                  <p className="font-mono font-bold text-[#112C48]">
                    {formatINR(acc.totalCollected)}
                  </p>
                </div>
                <div>
                  <p className="text-[10.5px] text-[#5C6B7C]">Plan</p>
                  <p className="font-medium text-[#112C48]">
                    {formatINR(acc.depositAmount)} / {acc.frequency}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10.5px] text-[#5C6B7C]">Maturity</p>
                  <p className="font-medium text-[#112C48]">{formatDate(acc.maturityDate)}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onPrint({
                    title: 'Mini Deposit (MD) Statement',
                    referenceNo: acc.accountNumber,
                    subtitle: `${member.fullName} · ${acc.frequency}`,
                    amountHighlight: {
                      label: 'Total Collected',
                      value: formatINR(acc.totalCollected),
                    },
                    table: {
                      headers: ['Date', 'Ref', 'Remarks', 'Amount'],
                      rows: hist.map((h) => ({
                        cells: [
                          formatDate(h.dateTime),
                          h.referenceNo,
                          h.remarks ?? h.type,
                          formatINR(h.amount),
                        ],
                        rightAlign: [3],
                      })),
                    },
                  })
                }
                className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#A88235]"
              >
                <Printer className="w-3.5 h-3.5" />
                View Statement
              </button>
            </div>
          );
        })
      )}
    </div>
  );
};
