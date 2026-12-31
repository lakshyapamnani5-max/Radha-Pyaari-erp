import React, { useEffect, useState } from 'react';
import { AdminLayout, AdminSection } from '../components/admin/AdminLayout';
import { MobileStaffView } from '../components/staff/MobileStaffView';
import { StaffAttendanceSelfView } from '../components/staff/StaffAttendanceSelfView';
import { MembersPage } from '../components/admin/MembersPage';
import { AddMemberPage } from '../components/admin/AddMemberPage';
import { SavingsPage } from '../components/admin/SavingsPage';
import { MiniDepositsPage } from '../components/admin/MiniDepositsPage';
import { FixedDepositsPage } from '../components/admin/FixedDepositsPage';
import { RecurringDepositsPage } from '../components/admin/RecurringDepositsPage';
import { LoansPage } from '../components/admin/LoansPage';
import { TransactionsPage } from '../components/admin/TransactionsPage';
import { ReportsPage } from '../components/admin/ReportsPage';
import { useApp } from '../context/AppContext';
import { canStaffCollect, formatStaffRoles } from '../services/staffStats';
import { LogOut, ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export const StaffPortal: React.FC = () => {
  const { db, session, logout, returnToAdmin, notify } = useApp();
  const navigate = useNavigate();
  const staffRecord = (db.staff ?? []).find((s) => s.id === session?.userId);
  const hasCollectionAccess = canStaffCollect(staffRecord);
  const [section, setSection] = useState<AdminSection>('members-all');
  const [preselectedMemberId, setPreselectedMemberId] = useState<string | undefined>(undefined);
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 767px)').matches
      : window.innerWidth < 768;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    setIsMobile(mq.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  if (isMobile) {
    return <MobileStaffView />;
  }

  // Attendance-only staff (e.g., Bank Staff without collection access)
  if (staffRecord && !hasCollectionAccess) {
    return (
      <div className="min-h-screen bg-[#FAF6ED] flex flex-col">
        <header className="bg-[#172E47] text-white px-6 py-4 flex items-center justify-between gap-3">
          <div>
            <h1 className="font-serif-heading text-lg font-semibold leading-tight">
              {staffRecord.fullName}
            </h1>
            <p className="text-[11px] text-[#E5D3A6] font-mono">
              {staffRecord.id} · {formatStaffRoles(staffRecord)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {session?.impersonatedByAdmin && (
              <button
                type="button"
                onClick={() => {
                  returnToAdmin();
                  navigate('/admin', { replace: true });
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#B99A55] text-[#172E47] rounded"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Admin
              </button>
            )}
            <button
              type="button"
              onClick={async () => {
                await logout();
                notify('Signed out.', 'info');
                navigate('/login', { replace: true });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white/10 hover:bg-white/20 rounded"
            >
              <LogOut className="w-3.5 h-3.5" />
              Logout
            </button>
          </div>
        </header>
        <main className="flex-1 w-full max-w-5xl mx-auto p-6">
          <StaffAttendanceSelfView staff={staffRecord} />
        </main>
      </div>
    );
  }

  const openSavingsForMember = (memberId: string) => {
    setPreselectedMemberId(memberId);
    setSection('savings-open');
  };

  const renderSection = () => {
    switch (section) {
      case 'members-all':
      default:
        return (
          <MembersPage
            onAddMember={() => setSection('members-add')}
            onOpenSavingsForMember={openSavingsForMember}
          />
        );
      case 'members-add':
        return (
          <AddMemberPage
            onComplete={() => setSection('members-all')}
            onOpenSavings={openSavingsForMember}
          />
        );
      case 'savings-all':
        return (
          <SavingsPage
            mode="all"
            preselectedMemberId={preselectedMemberId}
            onModeChange={(m) => setSection(m === 'open' ? 'savings-open' : 'savings-all')}
          />
        );
      case 'savings-open':
        return (
          <SavingsPage
            mode="open"
            preselectedMemberId={preselectedMemberId}
            onModeChange={(m) => setSection(m === 'open' ? 'savings-open' : 'savings-all')}
          />
        );
      case 'md-create':
        return (
          <MiniDepositsPage
            mode="create"
            onModeChange={(m) => setSection(m === 'create' ? 'md-create' : 'md-all')}
          />
        );
      case 'md-all':
        return (
          <MiniDepositsPage
            mode="all"
            onModeChange={(m) => setSection(m === 'create' ? 'md-create' : 'md-all')}
          />
        );
      case 'fd':
        return <FixedDepositsPage />;
      case 'rd':
        return <RecurringDepositsPage />;
      case 'transactions':
        return <TransactionsPage />;
      case 'loans':
        return <LoansPage />;
      case 'my-profile':
        return staffRecord ? (
          <StaffAttendanceSelfView staff={staffRecord} />
        ) : (
          <p className="text-xs text-[#5C6B7C]">Staff profile not found.</p>
        );
    }
  };

  return (
    <AdminLayout
      mode="staff"
      activeSection={section}
      onNavigate={(next) => {
        if (
          next === 'dashboard' ||
          next === 'daywise-collection' ||
          next === 'staff' ||
          next === 'settings' ||
          next === 'reports' ||
          next === 'closing' ||
          next === 'restore' ||
          next.startsWith('accounts-')
        )
          return;
        if (next !== 'savings-open') setPreselectedMemberId(undefined);
        setSection(next);
      }}
    >
      {renderSection()}
    </AdminLayout>
  );
};
