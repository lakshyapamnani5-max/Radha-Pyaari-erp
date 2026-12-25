import React from 'react';
import {
  Menu,
  Bell,
  UserRound,
  Copy,
  ArrowRight,
  ChevronRight,
  CalendarClock,
  FileText,
  Coins,
  HandCoins,
  Landmark,
  Wallet,
} from 'lucide-react';
import {
  AccountStatus,
  FDAccount,
  MDAccount,
  Member,
  PersonalLoan,
  RDAccount,
  SavingsAccount,
} from '../../types';
import { formatINR } from '../../services/format';
import { useApp } from '../../context/AppContext';
import { MobileView } from '../../pages/MobileBankingApp';
import { CardLotusWatermark, PiggyBankGoldIcon } from './MobileIllustrations';

interface MobileHomeProps {
  member: Member;
  savings: SavingsAccount[];
  md: MDAccount[];
  fd: FDAccount[];
  rd: RDAccount[];
  loans?: PersonalLoan[];
  onOpenMenu: () => void;
  onOpenNotifications: () => void;
  onNavigate: (view: MobileView) => void;
}

export const MobileHome: React.FC<MobileHomeProps> = ({
  member,
  savings,
  md,
  fd,
  rd,
  loans = [],
  onOpenMenu,
  onOpenNotifications,
  onNavigate,
}) => {
  const { notify } = useApp();

  const primarySavings = savings[0];
  const primaryFD = fd.find((f) => f.status === AccountStatus.Active) ?? fd[0];
  const primaryRD = rd.find((r) => r.status === AccountStatus.Active) ?? rd[0];
  const primaryMD = md.find((m) => m.status !== AccountStatus.Closed) ?? md[0];

  const savingsTotal = savings
    .filter((a) => a.status !== AccountStatus.Closed)
    .reduce((s, a) => s + a.balance, 0);
  const fdTotal = fd
    .filter((f) => f.status === AccountStatus.Active)
    .reduce((s, f) => s + f.principalAmount, 0);
  const rdTotal = rd
    .filter((r) => r.status === AccountStatus.Active)
    .reduce((s, r) => s + r.totalDeposited, 0);
  const mdTotal = md
    .filter((m) => m.status !== AccountStatus.Closed)
    .reduce((s, m) => s + m.totalCollected, 0);
  const loanOutstanding = loans
    .filter((l) => l.status === 'Active')
    .reduce((s, l) => s + l.remainingBalance, 0);

  const serviceCards: {
    id: 'savings' | 'fd' | 'rd' | 'md';
    title: string;
    holdingLabel: string;
    total: number;
    accountNumber?: string;
    nav: MobileView;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  }[] = [
    {
      id: 'savings',
      title: 'Savings Account',
      holdingLabel: 'Savings Account',
      total: savingsTotal,
      accountNumber: primarySavings?.accountNumber,
      nav: 'accounts',
      icon: Wallet,
    },
    {
      id: 'fd',
      title: 'Fixed Deposit (FD)',
      holdingLabel: 'Total FD',
      total: fdTotal,
      accountNumber: primaryFD?.accountNumber,
      nav: 'fd',
      icon: Landmark,
    },
    {
      id: 'rd',
      title: 'Recurring Deposit (RD)',
      holdingLabel: 'Total RD',
      total: rdTotal,
      accountNumber: primaryRD?.accountNumber,
      nav: 'rd',
      icon: CalendarClock,
    },
    {
      id: 'md',
      title: 'Mini Deposits (MD)',
      holdingLabel: 'Mini Deposits (MD)',
      total: mdTotal,
      accountNumber: primaryMD?.accountNumber,
      nav: 'md',
      icon: Coins,
    },
  ];

  const heroService = serviceCards.reduce(
    (best, cur) => (cur.total > best.total ? cur : best),
    serviceCards[0]
  );
  const otherServices = serviceCards.filter((s) => s.id !== heroService.id);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good Morning,' : hour < 17 ? 'Good Afternoon,' : 'Good Evening,';

  const copyAccountNo = () => {
    if (!heroService.accountNumber) return;
    navigator.clipboard?.writeText(heroService.accountNumber).catch(() => {});
    notify(`Copied ${heroService.accountNumber}`);
  };

  return (
    <div className="px-4 pt-3 pb-4 space-y-4">
      {/* Top Bar: Hamburger + Bell */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onOpenMenu}
          aria-label="Open menu"
          className="w-10 h-10 flex items-center justify-center rounded-xl text-[#112C48] hover:bg-[#F2EAD8] transition-colors"
        >
          <Menu className="w-6 h-6" strokeWidth={1.9} />
        </button>
        <button
          type="button"
          onClick={onOpenNotifications}
          aria-label="Notifications"
          className="w-10 h-10 flex items-center justify-center rounded-xl text-[#112C48] hover:bg-[#F2EAD8] transition-colors relative"
        >
          <Bell className="w-5 h-5" strokeWidth={1.9} fill="#112C48" />
          <span className="w-2 h-2 rounded-full bg-[#DC2626] border border-[#FBF8F1] absolute top-2 right-2" />
        </button>
      </div>

      {/* Greeting Header matching Reference Screen 3 */}
      <div className="flex items-center gap-3 px-1">
        <div className="w-12 h-12 rounded-full bg-[#F3E9D2] border border-[#E4D5B3] flex items-center justify-center shrink-0">
          <UserRound className="w-6 h-6 text-[#9C7A32]" strokeWidth={1.7} />
        </div>
        <div className="min-w-0">
          <p className="text-[12px] text-[#556474] leading-tight">{greeting}</p>
          <h1 className="font-serif-heading text-[21px] font-bold text-[#112C48] leading-tight truncate">
            {member.fullName}
          </h1>
          <p className="text-[11.5px] font-medium text-[#556474] leading-tight mt-0.5">
            Member ID: <span className="font-mono text-[#112C48]">{member.id}</span>
          </p>
        </div>
      </div>

      {/* Signature Navy Hero Card (Highest-Balance Service) */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#204569] via-[#133252] to-[#0D233A] p-5 text-white shadow-[0_10px_24px_rgba(17,44,72,0.22)]">
        <CardLotusWatermark className="absolute -right-2 -bottom-2 w-32 h-24 pointer-events-none" />

        <div className="relative z-10 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[14px] font-medium text-white/95">{heroService.title}</p>
            <div className="flex items-center gap-2 mt-1">
              <p className="text-[12px] text-[#D3DCE6] font-mono truncate">
                A/c No. {heroService.accountNumber ?? 'Not Linked'}
              </p>
              {heroService.accountNumber && (
                <button
                  type="button"
                  onClick={copyAccountNo}
                  aria-label="Copy account number"
                  className="text-[#E0C178] hover:text-white shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <p className="text-[29px] font-bold tracking-tight tabular-nums leading-tight mt-3">
              {formatINR(heroService.total, true)}
            </p>
            <button
              type="button"
              onClick={() => onNavigate(heroService.nav)}
              className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#E2C278] hover:text-white transition-colors"
            >
              <span>View Details</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="shrink-0 pr-1">
            <PiggyBankGoldIcon className="w-[74px] h-[68px]" />
          </div>
        </div>
      </div>

      {/* 2x2 Quick Service Tiles */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => onNavigate('fd')}
          className="bg-white border border-[#EAE2D0] hover:border-[#C49A45] rounded-2xl px-3.5 py-3.5 flex items-center gap-2.5 shadow-[0_2px_8px_rgba(17,44,72,0.04)] text-left transition-colors"
        >
          <Coins className="w-6 h-6 text-[#B58E3C] shrink-0" strokeWidth={1.8} />
          <span className="text-[13px] font-semibold text-[#112C48] leading-snug">
            Fixed Deposit (FD)
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('rd')}
          className="bg-white border border-[#EAE2D0] hover:border-[#C49A45] rounded-2xl px-3.5 py-3.5 flex items-center gap-2.5 shadow-[0_2px_8px_rgba(17,44,72,0.04)] text-left transition-colors"
        >
          <CalendarClock className="w-6 h-6 text-[#B58E3C] shrink-0" strokeWidth={1.8} />
          <span className="text-[13px] font-semibold text-[#112C48] leading-snug">
            Recurring Deposit (RD)
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('loans')}
          className="bg-white border border-[#EAE2D0] hover:border-[#C49A45] rounded-2xl px-3.5 py-3.5 flex items-center gap-2.5 shadow-[0_2px_8px_rgba(17,44,72,0.04)] text-left transition-colors"
        >
          <HandCoins className="w-6 h-6 text-[#B58E3C] shrink-0" strokeWidth={1.8} />
          <span className="text-[13px] font-semibold text-[#112C48] leading-snug">Loans</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('accounts')}
          className="bg-white border border-[#EAE2D0] hover:border-[#C49A45] rounded-2xl px-3.5 py-3.5 flex items-center gap-2.5 shadow-[0_2px_8px_rgba(17,44,72,0.04)] text-left transition-colors"
        >
          <FileText className="w-6 h-6 text-[#B58E3C] shrink-0" strokeWidth={1.8} />
          <span className="text-[13px] font-semibold text-[#112C48] leading-snug">
            Passbook / Statement
          </span>
        </button>
      </div>

      {/* My Holdings Card matching Reference Screen 3 */}
      <div className="bg-white border border-[#EAE2D0] rounded-2xl overflow-hidden shadow-[0_2px_10px_rgba(17,44,72,0.04)]">
        <button
          type="button"
          onClick={() => onNavigate('services')}
          className="w-full px-4 py-3 bg-[#F4EBD7] flex items-center justify-between text-left"
        >
          <span className="font-serif-heading text-[16px] font-bold text-[#112C48]">
            My Holdings
          </span>
          <ChevronRight className="w-4 h-4 text-[#A88235]" strokeWidth={2.2} />
        </button>

        <div className="divide-y divide-[#F0E9DA]">
          {otherServices.map((srv) => {
            const Icon = srv.icon;
            return (
              <button
                key={srv.id}
                type="button"
                onClick={() => onNavigate(srv.nav)}
                className="w-full px-4 py-3 flex items-center justify-between gap-2 hover:bg-[#FBF8F1] transition-colors"
              >
                <span className="flex items-center gap-2.5 text-[13.5px] font-medium text-[#112C48]">
                  <Icon className="w-[18px] h-[18px] text-[#B58E3C]" strokeWidth={1.8} />
                  {srv.holdingLabel}
                </span>
                <span className="font-mono text-[14px] font-bold text-[#112C48] tabular-nums">
                  {formatINR(srv.total)}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => onNavigate('loans')}
            className="w-full px-4 py-3 flex items-center justify-between gap-2 hover:bg-[#FBF8F1] transition-colors"
          >
            <span className="flex items-center gap-2.5 text-[13.5px] font-medium text-[#112C48]">
              <HandCoins className="w-[18px] h-[18px] text-[#B58E3C]" strokeWidth={1.8} />
              Loan Outstanding
            </span>
            <span className="font-mono text-[14px] font-bold text-[#991B1B] tabular-nums">
              {formatINR(loanOutstanding)}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
