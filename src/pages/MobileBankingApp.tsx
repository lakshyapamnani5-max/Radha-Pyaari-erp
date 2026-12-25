import React, { useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Home,
  Wallet,
  LayoutGrid,
  UserRound,
  LogOut,
  X,
  Landmark,
  Repeat,
  Coins,
  BadgeIndianRupee,
  FileText,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Modal } from '../components/common/Modal';
import { PrintModal, PrintPayload } from '../components/common/PrintModal';
import { MobileHome } from '../components/mobile/MobileHome';
import { MobileAccounts } from '../components/mobile/MobileAccounts';
import { MobileDeposits } from '../components/mobile/MobileDeposits';
import { MobileLoans } from '../components/mobile/MobileLoans';
import { MobileProfile } from '../components/mobile/MobileProfile';
import { BrandLogo } from '../components/common/BrandLogo';
import { PWAInstallButton } from '../components/common/PWAInstallButton';
import { formatDate, formatINR } from '../services/format';
import { AccountStatus } from '../types';

export type MobileView = 'home' | 'accounts' | 'services' | 'fd' | 'rd' | 'md' | 'loans' | 'profile';

export const MobileBankingApp: React.FC = () => {
  const { db, session, completeMemberPasswordChange, logout, returnToAdmin, notify } = useApp();
  const location = useLocation();
  const navigate = useNavigate();

  const initialFirstLogin = Boolean(
    (location.state as { firstTimeLogin?: boolean } | null)?.firstTimeLogin
  );

  const [view, setView] = useState<MobileView>('home');
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [printDoc, setPrintDoc] = useState<PrintPayload | null>(null);

  // First-time login password update modal
  const [showFirstTimeModal, setShowFirstTimeModal] = useState(initialFirstLogin);
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');

  // Strict member-only data filtering
  const member = useMemo(
    () => db.members.find((m) => m.id === session?.userId),
    [db.members, session?.userId]
  );

  const memberData = useMemo(() => {
    const id = session?.userId;
    return {
      savings: db.savingsAccounts.filter((a) => a.memberId === id),
      md: db.mdAccounts.filter((a) => a.memberId === id),
      fd: db.fdAccounts.filter((a) => a.memberId === id),
      rd: db.rdAccounts.filter((a) => a.memberId === id),
      loans: (db.loans ?? []).filter((l) => l.memberId === id),
      transactions: db.transactions.filter((t) => t.memberId === id),
    };
  }, [db, session?.userId]);

  const handleFirstTimeSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPwd.length < 6) {
      notify('New password must be at least 6 characters.', 'error');
      return;
    }
    if (newPwd !== confirmPwd) {
      notify('Passwords do not match.', 'error');
      return;
    }
    if (member) {
      const res = await completeMemberPasswordChange(member.id, newPwd);
      if (!res.ok) return;
    }
    setShowFirstTimeModal(false);
    setNewPwd('');
    setConfirmPwd('');
  };

  const handleLogout = async () => {
    await logout();
    notify('Signed out.', 'info');
    navigate('/login', { replace: true });
  };

  if (!member) {
    return (
      <div className="min-h-screen bg-[#F2ECE0] flex items-center justify-center p-6 text-center">
        <div className="bg-white border border-[#E5DCC7] rounded-2xl p-6 max-w-sm">
          <p className="font-serif-heading text-lg font-semibold text-[#112C48]">
            Member record unavailable
          </p>
          <p className="text-xs text-[#5C6B7C] mt-1">
            Please sign in again with your registered email address and password.
          </p>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-4 px-5 py-2 text-xs font-semibold text-white bg-[#112C48] rounded-xl"
          >
            Back to Login
          </button>
        </div>
      </div>
    );
  }

  // Bottom navigation tabs matching reference screenshot exactly: Home | Accounts | Services | Profile
  const activeTab: 'home' | 'accounts' | 'services' | 'profile' =
    view === 'home'
      ? 'home'
      : view === 'accounts'
      ? 'accounts'
      : view === 'profile'
      ? 'profile'
      : 'services';

  const navItems: {
    id: 'home' | 'accounts' | 'services' | 'profile';
    label: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'accounts', label: 'Accounts', icon: Wallet },
    { id: 'services', label: 'Services', icon: LayoutGrid },
    { id: 'profile', label: 'Profile', icon: UserRound },
  ];

  const notifications = [
    ...memberData.fd
      .filter((f) => f.status === AccountStatus.Active)
      .slice(0, 2)
      .map((f) => ({
        title: `FD ${f.accountNumber} maturing`,
        sub: `${formatINR(f.maturityAmount)} on ${formatDate(f.maturityDate)}`,
      })),
    ...memberData.transactions.slice(0, 3).map((t) => ({
      title: `${t.type} · ${t.direction === 'credit' ? '+' : '-'}${formatINR(t.amount)}`,
      sub: `${t.accountNumber} · ${formatDate(t.dateTime)}`,
    })),
  ];

  return (
    <div className="min-h-screen bg-[#F2ECE0] flex items-center justify-center md:py-5 md:px-4">
      {/* Authentic Mobile Frame centered on desktop, full-bleed on mobile */}
      <div className="w-full md:max-w-[430px] min-h-screen md:min-h-[820px] md:max-h-[900px] bg-[#FBF8F1] md:rounded-[34px] md:border md:border-[#E2D8C2] md:shadow-[0_24px_60px_rgba(17,44,72,0.14)] flex flex-col relative overflow-hidden">
        {session?.impersonatedByAdmin && (
          <div className="bg-[#8C6D2E] text-white px-4 py-2 flex items-center justify-between text-xs no-print shrink-0">
            <span className="font-medium truncate">
              Viewing as {member.fullName}
            </span>
            <button
              type="button"
              onClick={() => {
                returnToAdmin();
                navigate('/admin', { replace: true });
              }}
              className="px-2.5 py-1 bg-white/20 hover:bg-white/30 rounded font-semibold shrink-0"
            >
              ← Back to Admin
            </button>
          </div>
        )}
        {/* Scrollable Viewport */}
        <div className="flex-1 overflow-y-auto pb-28">
          {view === 'home' && (
            <MobileHome
              member={member}
              savings={memberData.savings}
              md={memberData.md}
              fd={memberData.fd}
              rd={memberData.rd}
              loans={memberData.loans}
              onOpenMenu={() => setMenuOpen(true)}
              onOpenNotifications={() => setNotifOpen(true)}
              onNavigate={setView}
            />
          )}

          {view === 'accounts' && (
            <MobileAccounts
              member={member}
              savings={memberData.savings}
              transactions={memberData.transactions}
              onBack={() => setView('home')}
              onPrint={setPrintDoc}
            />
          )}

          {(view === 'fd' || view === 'rd' || view === 'md' || view === 'services') && (
            <MobileDeposits
              member={member}
              mode={view === 'services' ? 'hub' : view}
              md={memberData.md}
              fd={memberData.fd}
              rd={memberData.rd}
              transactions={memberData.transactions}
              onBack={() => setView(view === 'services' ? 'home' : 'services')}
              onSelectMode={(m) => setView(m)}
              onNavigate={setView}
              onPrint={setPrintDoc}
            />
          )}

          {view === 'loans' && (
            <MobileLoans loans={memberData.loans} onBack={() => setView('home')} />
          )}

          {view === 'profile' && (
            <MobileProfile member={member} onBack={() => setView('home')} />
          )}
        </div>

        {/* Fixed Pill-Shaped Bottom Navigation Bar */}
        <nav
          aria-label="Member navigation"
          className="fixed md:absolute bottom-4 left-1/2 -translate-x-1/2 w-[calc(100%-24px)] max-w-[400px] z-30 bg-[#FFFFFF]/95 backdrop-blur-md border border-[#E5DCC7] rounded-full px-2 py-1.5 shadow-[0_10px_28px_rgba(17,44,72,0.14)] no-print"
        >
          <div className="grid grid-cols-4 gap-1 items-center">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setView(item.id)}
                  className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-full transition-all ${
                    isActive
                      ? 'bg-[#C49A45] text-white shadow-[0_4px_12px_rgba(196,154,69,0.4)]'
                      : 'text-[#3A4A5C] hover:bg-[#FAF6ED]'
                  }`}
                >
                  <Icon
                    className={`w-[19px] h-[19px] ${isActive ? 'text-white' : 'text-[#112C48]'}`}
                    strokeWidth={isActive ? 2.1 : 1.7}
                  />
                  <span
                    className={`text-[10.5px] leading-tight ${
                      isActive ? 'font-semibold text-white' : 'font-medium text-[#112C48]'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Hamburger Menu Slide-Over Drawer */}
        {menuOpen && (
          <div className="absolute inset-0 z-40 flex no-print">
            <div
              className="absolute inset-0 bg-[#102236]/45"
              onClick={() => setMenuOpen(false)}
            />
            <div className="relative w-72 max-w-[82%] h-full bg-[#FBF8F1] border-r border-[#E2D8C2] shadow-2xl flex flex-col z-10 animate-fade-in">
              <div className="p-5 bg-[#112C48] text-white flex items-start justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <BrandLogo size="sm" />
                  <div className="min-w-0">
                    <p className="font-serif-heading text-sm font-semibold truncate">
                      {member.fullName}
                    </p>
                    <p className="font-mono text-[11px] text-[#E0C178]">{member.id}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMenuOpen(false)}
                  className="p-1 text-white/80 hover:text-white"
                  aria-label="Close menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-3 space-y-1 text-sm">
                {[
                  { label: 'Home', target: 'home' as MobileView, icon: Home },
                  { label: 'Savings Account', target: 'accounts' as MobileView, icon: Wallet },
                  { label: 'Fixed Deposit (FD)', target: 'fd' as MobileView, icon: Landmark },
                  { label: 'Recurring Deposit (RD)', target: 'rd' as MobileView, icon: Repeat },
                  { label: 'Daily Savings / MD', target: 'md' as MobileView, icon: Coins },
                  { label: 'Society Loans', target: 'loans' as MobileView, icon: BadgeIndianRupee },
                  { label: 'All Services', target: 'services' as MobileView, icon: FileText },
                  { label: 'My Profile', target: 'profile' as MobileView, icon: UserRound },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => {
                        setView(item.target);
                        setMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left transition-colors ${
                        view === item.target
                          ? 'bg-[#F3E8CE] text-[#112C48] font-semibold'
                          : 'text-[#3A4A5C] hover:bg-white'
                      }`}
                    >
                      <Icon className="w-4 h-4 text-[#B99A55]" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
              <div className="p-3 border-t border-[#E5DCC7] space-y-2">
                <PWAInstallButton variant="full" />
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center justify-center gap-2 py-2.5 text-sm font-semibold text-[#991B1B] bg-white border border-[#E5DCC7] rounded-xl hover:bg-[#FEF2F2]"
                >
                  <LogOut className="w-4 h-4" />
                  Logout
                </button>
                <p className="text-center text-[10.5px] text-[#5C6B7C] pt-1">
                  App by{' '}
                  <a
                    href="https://dronatech.in"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-[#112C48] hover:text-[#9C7A32]"
                  >
                    dronatech.in
                  </a>{' '}
                  · IG:{' '}
                  <a
                    href="https://instagram.com/_.drona._"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-[#112C48] hover:text-[#9C7A32]"
                  >
                    _.drona._
                  </a>
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Notifications Modal */}
      <Modal
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        title="Notifications & Updates"
        size="sm"
      >
        {notifications.length === 0 ? (
          <p className="text-xs text-[#5C6B7C] text-center py-6">No recent notifications.</p>
        ) : (
          <div className="divide-y divide-[#EFECE4]">
            {notifications.map((n, i) => (
              <div key={i} className="py-3 first:pt-0 last:pb-0">
                <p className="text-sm font-medium text-[#112C48]">{n.title}</p>
                <p className="text-xs text-[#5C6B7C] mt-0.5">{n.sub}</p>
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* First-Time Password Update Modal */}
      <Modal
        open={showFirstTimeModal}
        onClose={() => setShowFirstTimeModal(false)}
        title="Set Your Personal PIN"
        subtitle="First-time Member Login"
        size="sm"
      >
        <form onSubmit={handleFirstTimeSave} className="space-y-4 text-xs">
          <p className="text-[#5C6B7C] leading-relaxed">
            You may update your initial password assigned by the branch to a personal PIN now, or
            skip and continue.
          </p>
          <div>
            <label className="block font-medium text-[#112C48] mb-1">New PIN / Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={newPwd}
              onChange={(e) => setNewPwd(e.target.value)}
              className="w-full px-3 py-2.5 border border-[#DED6C3] rounded-xl text-[#112C48]"
            />
          </div>
          <div>
            <label className="block font-medium text-[#112C48] mb-1">Confirm PIN / Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={confirmPwd}
              onChange={(e) => setConfirmPwd(e.target.value)}
              className="w-full px-3 py-2.5 border border-[#DED6C3] rounded-xl text-[#112C48]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowFirstTimeModal(false)}
              className="px-4 py-2 border border-[#DED6C3] rounded-xl text-[#112C48]"
            >
              Skip
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-[#112C48] text-white font-semibold rounded-xl"
            >
              Update PIN
            </button>
          </div>
        </form>
      </Modal>

      <PrintModal doc={printDoc} onClose={() => setPrintDoc(null)} />
    </div>
  );
};
