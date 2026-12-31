import React, { useState } from 'react';
import {
  LayoutDashboard,
  Users,
  Wallet,
  Coins,
  Landmark,
  Repeat,
  ArrowLeftRight,
  BadgeIndianRupee,
  FileBarChart2,
  Settings,
  LogOut,
  ChevronDown,
  ChevronRight,
  Menu,
  X,
  Calendar,
  Briefcase,
  ArchiveX,
  RotateCcw,
  BookOpen,
  ArrowLeft,
  Percent,
  QrCode,
  User,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { BrandLogo } from '../common/BrandLogo';
import { PWAInstallButton } from '../common/PWAInstallButton';
import { useNavigate } from 'react-router-dom';

export type AdminSection =
  | 'dashboard'
  | 'members-all'
  | 'members-add'
  | 'savings-all'
  | 'savings-open'
  | 'md-create'
  | 'md-all'
  | 'fd'
  | 'rd'
  | 'transactions'
  | 'daywise-collection'
  | 'staff'
  | 'attendance'
  | 'commissions'
  | 'loans'
  | 'closing'
  | 'restore'
  | 'accounts-cashbook'
  | 'accounts-journal'
  | 'accounts-receipt'
  | 'accounts-payment'
  | 'accounts-contra'
  | 'accounts-daybook'
  | 'accounts-trial-balance'
  | 'accounts-balance-sheet'
  | 'reports'
  | 'settings'
  | 'my-profile';

const SECTION_META: Record<AdminSection, { title: string; breadcrumb: string }> = {
  dashboard: { title: 'Dashboard', breadcrumb: 'Overview' },
  'members-all': { title: 'All Members', breadcrumb: 'Members / All Members' },
  'members-add': { title: 'Add Member', breadcrumb: 'Members / Add Member' },
  'savings-all': { title: 'All Savings Accounts', breadcrumb: 'Savings Accounts / All Accounts' },
  'savings-open': { title: 'Open Savings Account', breadcrumb: 'Savings Accounts / Open Account' },
  'md-create': {
    title: 'Daily Savings / Mini Deposits (MD)',
    breadcrumb: 'Deposits / Daily Savings (MD)',
  },
  'md-all': { title: 'All MD Accounts', breadcrumb: 'Deposits / All MD Accounts' },
  fd: { title: 'Fixed Deposits (FD)', breadcrumb: 'Fixed Deposits (FD)' },
  rd: { title: 'Recurring Deposits (RD)', breadcrumb: 'Recurring Deposits (RD)' },
  transactions: { title: 'Transactions', breadcrumb: 'Transactions' },
  'daywise-collection': { title: 'Daywise Collection', breadcrumb: 'Daywise Collection' },
  staff: { title: 'Field Staff & Agents', breadcrumb: 'Staff' },
  attendance: { title: 'Attendance & Salary', breadcrumb: 'Attendance & Salary' },
  commissions: { title: 'Commissions', breadcrumb: 'Commissions' },
  loans: { title: 'Loans', breadcrumb: 'Loans' },
  closing: { title: 'Closing Accounts', breadcrumb: 'Accounts / Closing Accounts' },
  restore: { title: 'Restore Accounts', breadcrumb: 'Accounts / Restore Accounts' },
  'accounts-cashbook': { title: 'Cashbook', breadcrumb: 'Accounts / Cashbook' },
  'accounts-journal': { title: 'Journal Vouchers', breadcrumb: 'Accounts / Journal' },
  'accounts-receipt': { title: 'Receipt Vouchers', breadcrumb: 'Accounts / Receipt' },
  'accounts-payment': { title: 'Payment Vouchers', breadcrumb: 'Accounts / Payment' },
  'accounts-contra': { title: 'Contra Vouchers', breadcrumb: 'Accounts / Contra' },
  'accounts-daybook': { title: 'Daybook', breadcrumb: 'Accounts / Daybook' },
  'accounts-trial-balance': { title: 'Trial Balance', breadcrumb: 'Accounts / Trial Balance' },
  'accounts-balance-sheet': { title: 'Balance Sheet', breadcrumb: 'Accounts / Balance Sheet' },
  reports: { title: 'Reports', breadcrumb: 'Reports' },
  settings: { title: 'Settings', breadcrumb: 'Settings' },
  'my-profile': { title: 'My Profile, QR & Attendance', breadcrumb: 'Profile / QR & Attendance' },
};

interface AdminLayoutProps {
  activeSection: AdminSection;
  onNavigate: (section: AdminSection) => void;
  mode?: 'admin' | 'staff';
  children: React.ReactNode;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  activeSection,
  onNavigate,
  mode = 'admin',
  children,
}) => {
  const isStaffMode = mode === 'staff';
  const { session, logout, returnToAdmin, notify } = useApp();
  const navigate = useNavigate();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    members: true,
    savings: true,
    deposits: true,
    accounting: false,
  });

  const toggleGroup = (key: string) => {
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSelect = (section: AdminSection) => {
    onNavigate(section);
    setMobileOpen(false);
  };

  const handleLogout = async () => {
    await logout();
    notify('Signed out successfully.', 'info');
    navigate('/login', { replace: true });
  };

  const isMemberActive = activeSection === 'members-all' || activeSection === 'members-add';
  const isSavingsActive = activeSection === 'savings-all' || activeSection === 'savings-open';
  const isDepositActive = activeSection === 'md-create' || activeSection === 'md-all';
  const isAccountingActive = activeSection.startsWith('accounts-');

  const navItemClass = (active: boolean) =>
    `w-full flex items-center gap-3 px-3.5 py-2.5 text-[13px] font-medium rounded transition-colors text-left ${
      active
        ? 'bg-[#B99A55]/18 text-[#E3C98A]'
        : 'text-[#C7D0DB] hover:bg-white/6 hover:text-white'
    }`;

  const subItemClass = (active: boolean) =>
    `w-full flex items-center gap-2 pl-10 pr-3 py-1.5 text-[12.5px] rounded transition-colors text-left ${
      active ? 'text-[#E3C98A] font-medium bg-white/5' : 'text-[#A6B3C2] hover:text-white'
    }`;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#172E47] text-white select-none">
      {/* Brand Header */}
      <div className="px-4 py-4 border-b border-white/10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <BrandLogo size="sm" />
          <div className="min-w-0">
            <p className="font-serif-heading text-[15px] font-semibold text-white leading-tight truncate">
              Radha Pyaari
            </p>
            <p className="text-[11px] text-[#B99A55] truncate">
              {isStaffMode ? 'Agent Portal' : 'Credit Society ERP'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 text-[#C7D0DB] hover:text-white"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {!isStaffMode && (
          <button
            type="button"
            onClick={() => handleSelect('dashboard')}
            className={navItemClass(activeSection === 'dashboard')}
          >
            <LayoutDashboard className="w-4 h-4 shrink-0" />
            <span className="truncate">Dashboard</span>
          </button>
        )}

        {/* Members */}
        <div>
          <button
            type="button"
            onClick={() => toggleGroup('members')}
            className={navItemClass(isMemberActive)}
          >
            <Users className="w-4 h-4 shrink-0" />
            <span className="flex-1 truncate">Members</span>
            {openGroups.members ? (
              <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-70" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-70" />
            )}
          </button>
          {openGroups.members && (
            <div className="mt-0.5 space-y-0.5">
              <button
                type="button"
                onClick={() => handleSelect('members-all')}
                className={subItemClass(activeSection === 'members-all')}
              >
                All Members
              </button>
              <button
                type="button"
                onClick={() => handleSelect('members-add')}
                className={subItemClass(activeSection === 'members-add')}
              >
                Add Member
              </button>
            </div>
          )}
        </div>

        {/* Savings Accounts */}
        <div>
          <button
            type="button"
            onClick={() => toggleGroup('savings')}
            className={navItemClass(isSavingsActive)}
          >
            <Wallet className="w-4 h-4 shrink-0" />
            <span className="flex-1 truncate">Savings Accounts</span>
            {openGroups.savings ? (
              <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-70" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-70" />
            )}
          </button>
          {openGroups.savings && (
            <div className="mt-0.5 space-y-0.5">
              <button
                type="button"
                onClick={() => handleSelect('savings-all')}
                className={subItemClass(activeSection === 'savings-all')}
              >
                All Accounts
              </button>
              <button
                type="button"
                onClick={() => handleSelect('savings-open')}
                className={subItemClass(activeSection === 'savings-open')}
              >
                Open Account
              </button>
            </div>
          )}
        </div>

        {/* Deposits (MD) */}
        <div>
          <button
            type="button"
            onClick={() => toggleGroup('deposits')}
            className={navItemClass(isDepositActive)}
          >
            <Coins className="w-4 h-4 shrink-0" />
            <span className="flex-1 truncate">Deposits</span>
            {openGroups.deposits ? (
              <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-70" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-70" />
            )}
          </button>
          {openGroups.deposits && (
            <div className="mt-0.5 space-y-0.5">
              <button
                type="button"
                onClick={() => handleSelect('md-create')}
                className={subItemClass(activeSection === 'md-create')}
              >
                Daily Savings / MD
              </button>
              <button
                type="button"
                onClick={() => handleSelect('md-all')}
                className={subItemClass(activeSection === 'md-all')}
              >
                All MD Accounts
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => handleSelect('fd')}
          className={navItemClass(activeSection === 'fd')}
        >
          <Landmark className="w-4 h-4 shrink-0" />
          <span className="truncate">Fixed Deposits (FD)</span>
        </button>

        <button
          type="button"
          onClick={() => handleSelect('rd')}
          className={navItemClass(activeSection === 'rd')}
        >
          <Repeat className="w-4 h-4 shrink-0" />
          <span className="truncate">Recurring Deposits (RD)</span>
        </button>

        <button
          type="button"
          onClick={() => handleSelect('transactions')}
          className={navItemClass(activeSection === 'transactions')}
        >
          <ArrowLeftRight className="w-4 h-4 shrink-0" />
          <span className="truncate">Transactions</span>
        </button>

        {!isStaffMode && (
          <button
            type="button"
            onClick={() => handleSelect('daywise-collection')}
            className={navItemClass(activeSection === 'daywise-collection')}
          >
            <Calendar className="w-4 h-4 shrink-0" />
            <span className="truncate">Daywise Collection</span>
          </button>
        )}

        {!isStaffMode && (
          <button
            type="button"
            onClick={() => handleSelect('staff')}
            className={navItemClass(activeSection === 'staff')}
          >
            <Briefcase className="w-4 h-4 shrink-0" />
            <span className="truncate">Staff & Agents</span>
          </button>
        )}

        {!isStaffMode && (
          <button
            type="button"
            onClick={() => handleSelect('attendance')}
            className={navItemClass(activeSection === 'attendance')}
          >
            <QrCode className="w-4 h-4 shrink-0" />
            <span className="truncate">Attendance &amp; Salary</span>
          </button>
        )}

        {!isStaffMode && (
          <button
            type="button"
            onClick={() => handleSelect('commissions')}
            className={navItemClass(activeSection === 'commissions')}
          >
            <Percent className="w-4 h-4 shrink-0" />
            <span className="truncate">Commissions</span>
          </button>
        )}

        {isStaffMode && (
          <button
            type="button"
            onClick={() => handleSelect('my-profile')}
            className={navItemClass(activeSection === 'my-profile')}
          >
            <User className="w-4 h-4 shrink-0" />
            <span className="truncate">Profile, QR &amp; Attendance</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => handleSelect('loans')}
          className={navItemClass(activeSection === 'loans')}
        >
          <BadgeIndianRupee className="w-4 h-4 shrink-0" />
          <span className="truncate">Loans</span>
        </button>

        {!isStaffMode && (
          <>
            <div>
              <button
                type="button"
                onClick={() => toggleGroup('accounting')}
                className={navItemClass(isAccountingActive)}
              >
                <BookOpen className="w-4 h-4 shrink-0" />
                <span className="flex-1 truncate">Accounts</span>
                {openGroups.accounting ? (
                  <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-70" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-70" />
                )}
              </button>
              {openGroups.accounting && (
                <div className="mt-0.5 space-y-0.5">
                  {(
                    [
                      ['accounts-cashbook', 'Cashbook'],
                      ['accounts-journal', 'Journal'],
                      ['accounts-receipt', 'Receipt'],
                      ['accounts-payment', 'Payment'],
                      ['accounts-contra', 'Contra'],
                      ['accounts-daybook', 'Daybook'],
                      ['accounts-trial-balance', 'Trial Balance'],
                      ['accounts-balance-sheet', 'Balance Sheet'],
                    ] as [AdminSection, string][]
                  ).map(([sec, label]) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => handleSelect(sec)}
                      className={subItemClass(activeSection === sec)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => handleSelect('closing')}
              className={navItemClass(activeSection === 'closing')}
            >
              <ArchiveX className="w-4 h-4 shrink-0" />
              <span className="truncate">Closing Accounts</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelect('restore')}
              className={navItemClass(activeSection === 'restore')}
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
              <span className="truncate">Restore Accounts</span>
            </button>
          </>
        )}

        {!isStaffMode && (
          <button
            type="button"
            onClick={() => handleSelect('reports')}
            className={navItemClass(activeSection === 'reports')}
          >
            <FileBarChart2 className="w-4 h-4 shrink-0" />
            <span className="truncate">Reports</span>
          </button>
        )}

        {!isStaffMode && (
          <button
            type="button"
            onClick={() => handleSelect('settings')}
            className={navItemClass(activeSection === 'settings')}
          >
            <Settings className="w-4 h-4 shrink-0" />
            <span className="truncate">Settings</span>
          </button>
        )}
      </nav>

      {/* Footer Logout */}
      <div className="p-3 border-t border-white/10">
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-3.5 py-2.5 text-[13px] font-medium text-[#E5B8B8] hover:bg-white/6 hover:text-white rounded transition-colors"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  const meta = SECTION_META[activeSection];
  const todayLabel = new Date().toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  return (
    <div className="min-h-screen flex bg-[#F8F6EF]">
      {/* Fixed Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 fixed inset-y-0 left-0 z-30 no-print">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden flex no-print"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-[#102236]/55"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-64 max-w-[82vw] h-full z-10">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Compact Top Header */}
        <header className="sticky top-0 z-20 h-14 bg-white border-b border-[#E2DAC6] px-4 lg:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-1.5 -ml-1 text-[#172E47] hover:bg-[#F8F6EF] rounded"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-[11px] text-[#5C6B7C] truncate leading-tight">
                {meta.breadcrumb}
              </p>
              <h1 className="font-serif-heading text-base font-semibold text-[#172E47] truncate leading-tight">
                {meta.title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            {session?.impersonatedByAdmin && (
              <button
                type="button"
                onClick={() => {
                  returnToAdmin();
                  navigate('/admin', { replace: true });
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#8C6D2E] hover:bg-[#735822] rounded whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Admin
              </button>
            )}
            <PWAInstallButton variant="compact" />
            <span className="hidden md:inline-flex items-center gap-1.5 text-xs text-[#5C6B7C] whitespace-nowrap">
              <Calendar className="w-3.5 h-3.5 text-[#B99A55]" />
              {todayLabel}
            </span>
            <div className="h-5 w-px bg-[#E2DAC6] hidden md:block" />
            <div className="flex items-center gap-2.5">
              <div className="hidden sm:block text-right">
                <p className="text-xs font-semibold text-[#172E47] leading-tight">
                  {session?.name ?? (isStaffMode ? 'Field Agent' : 'Administrator')}
                </p>
                <p className="text-[11px] text-[#5C6B7C] leading-tight">
                  {isStaffMode ? `Agent (${session?.userId ?? 'STAFF'})` : 'Admin ERP'}
                </p>
              </div>
              <div className="w-8 h-8 rounded-md bg-[#172E47] text-[#B99A55] font-serif-heading font-semibold text-xs flex items-center justify-center shrink-0">
                {isStaffMode
                  ? (session?.name ?? 'AG')
                      .split(' ')
                      .map((p) => p[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase()
                  : 'AD'}
              </div>
            </div>
          </div>
        </header>

        {/* Scrollable Workspace */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto animate-fade-in">
          {children}
        </main>
      </div>
    </div>
  );
};
