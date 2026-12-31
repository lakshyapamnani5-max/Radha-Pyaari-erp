import React, { useState } from 'react';
import { AdminLayout, AdminSection } from '../components/admin/AdminLayout';
import { AdminDashboard } from '../components/admin/AdminDashboard';
import { MembersPage } from '../components/admin/MembersPage';
import { AddMemberPage } from '../components/admin/AddMemberPage';
import { SavingsPage } from '../components/admin/SavingsPage';
import { MiniDepositsPage } from '../components/admin/MiniDepositsPage';
import { FixedDepositsPage } from '../components/admin/FixedDepositsPage';
import { RecurringDepositsPage } from '../components/admin/RecurringDepositsPage';
import { LoansPage } from '../components/admin/LoansPage';
import { TransactionsPage } from '../components/admin/TransactionsPage';
import { ReportsPage } from '../components/admin/ReportsPage';
import { SettingsPage } from '../components/admin/SettingsPage';
import { StaffPage } from '../components/admin/StaffPage';
import { ClosingAccountsPage } from '../components/admin/ClosingAccountsPage';
import { AccountingPage } from '../components/admin/AccountingPage';
import { DaywiseCollectionPage } from '../components/admin/DaywiseCollectionPage';
import { CommissionsPage } from '../components/admin/CommissionsPage';
import { AttendancePage } from '../components/admin/AttendancePage';

export const AdminPortal: React.FC = () => {
  const [section, setSection] = useState<AdminSection>('dashboard');
  const [preselectedMemberId, setPreselectedMemberId] = useState<string | undefined>(undefined);

  const openSavingsForMember = (memberId: string) => {
    setPreselectedMemberId(memberId);
    setSection('savings-open');
  };

  const renderSection = () => {
    switch (section) {
      case 'dashboard':
        return <AdminDashboard onNavigate={setSection} />;
      case 'members-all':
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
      case 'daywise-collection':
        return <DaywiseCollectionPage />;
      case 'staff':
        return <StaffPage />;
      case 'attendance':
        return <AttendancePage />;
      case 'commissions':
        return <CommissionsPage />;
      case 'loans':
        return <LoansPage />;
      case 'closing':
        return <ClosingAccountsPage mode="closing" />;
      case 'restore':
        return <ClosingAccountsPage mode="restore" />;
      case 'accounts-cashbook':
        return <AccountingPage tab="cashbook" />;
      case 'accounts-journal':
        return <AccountingPage tab="journal" />;
      case 'accounts-receipt':
        return <AccountingPage tab="receipt" />;
      case 'accounts-payment':
        return <AccountingPage tab="payment" />;
      case 'accounts-contra':
        return <AccountingPage tab="contra" />;
      case 'accounts-daybook':
        return <AccountingPage tab="daybook" />;
      case 'accounts-trial-balance':
        return <AccountingPage tab="trial-balance" />;
      case 'accounts-balance-sheet':
        return <AccountingPage tab="balance-sheet" />;
      case 'reports':
        return <ReportsPage />;
      case 'settings':
        return <SettingsPage />;
    }
  };

  return (
    <AdminLayout
      activeSection={section}
      onNavigate={(next) => {
        if (next !== 'savings-open') setPreselectedMemberId(undefined);
        setSection(next);
      }}
    >
      {renderSection()}
    </AdminLayout>
  );
};
