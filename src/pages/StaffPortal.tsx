import React, { useEffect, useState } from 'react';
import { AdminLayout, AdminSection } from '../components/admin/AdminLayout';
import { MobileStaffView } from '../components/staff/MobileStaffView';
import { MembersPage } from '../components/admin/MembersPage';
import { AddMemberPage } from '../components/admin/AddMemberPage';
import { SavingsPage } from '../components/admin/SavingsPage';
import { MiniDepositsPage } from '../components/admin/MiniDepositsPage';
import { FixedDepositsPage } from '../components/admin/FixedDepositsPage';
import { RecurringDepositsPage } from '../components/admin/RecurringDepositsPage';
import { LoansPage } from '../components/admin/LoansPage';
import { TransactionsPage } from '../components/admin/TransactionsPage';
import { ReportsPage } from '../components/admin/ReportsPage';

export const StaffPortal: React.FC = () => {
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
