import { AppDatabase, StaffMember, TransactionRecord, TransactionStatus, TransactionType } from '../types';
import { todayISO } from './format';

export interface OpenedAccountRow {
  kind: 'SB' | 'MD' | 'FD' | 'RD';
  accountNumber: string;
  memberId: string;
  memberName: string;
  amount: number;
  openingDate: string;
  status: string;
}

export interface StaffMetrics {
  membersRegistered: number;
  sbOpened: number;
  mdOpened: number;
  fdOpened: number;
  rdOpened: number;
  totalAccountsOpened: number;
  openedAccounts: OpenedAccountRow[];
  transactions: TransactionRecord[];
  todayCollected: number;
  totalCollected: number;
  collectionCommission: number;
  openingBonusEarned: number;
  totalCommission: number;
}

export function getStaffRoles(staff?: StaffMember | null): ('Staff' | 'Agent' | 'Bank Staff')[] {
  if (!staff) return ['Agent'];
  if (Array.isArray(staff.staffRoles) && staff.staffRoles.length > 0) {
    return staff.staffRoles;
  }
  return [staff.staffRole ?? 'Agent'];
}

export function formatStaffRoles(staff?: StaffMember | null): string {
  return getStaffRoles(staff).join(' + ');
}

export function canStaffCollect(staff?: StaffMember | null): boolean {
  if (!staff) return true;
  if (staff.allowCollection !== undefined) return staff.allowCollection;
  const roles = getStaffRoles(staff);
  return roles.some((r) => r === 'Agent' || r === 'Staff');
}

export function computeStaffMetrics(db: AppDatabase, staff: StaffMember): StaffMetrics {
  const today = todayISO();
  const memberName = (id: string) =>
    db.members.find((m) => m.id === id)?.fullName ?? id;

  const isByStaff = (id?: string, name?: string) =>
    id === staff.id || (!id && name === staff.fullName);

  const membersRegistered = db.members.filter((m) =>
    isByStaff(m.registeredById, m.registeredByName)
  ).length;

  const sbList = db.savingsAccounts.filter((a) => isByStaff(a.openedById, a.openedByName));
  const mdList = db.mdAccounts.filter((a) => isByStaff(a.openedById, a.openedByName));
  const fdList = db.fdAccounts.filter((a) => isByStaff(a.openedById, a.openedByName));
  const rdList = db.rdAccounts.filter((a) => isByStaff(a.openedById, a.openedByName));

  const openedAccounts: OpenedAccountRow[] = [
    ...sbList.map((a) => ({
      kind: 'SB' as const,
      accountNumber: a.accountNumber,
      memberId: a.memberId,
      memberName: memberName(a.memberId),
      amount: a.balance,
      openingDate: a.openingDate,
      status: a.status,
    })),
    ...mdList.map((a) => ({
      kind: 'MD' as const,
      accountNumber: a.accountNumber,
      memberId: a.memberId,
      memberName: memberName(a.memberId),
      amount: a.totalCollected,
      openingDate: a.openingDate,
      status: a.status,
    })),
    ...fdList.map((a) => ({
      kind: 'FD' as const,
      accountNumber: a.accountNumber,
      memberId: a.memberId,
      memberName: memberName(a.memberId),
      amount: a.principalAmount,
      openingDate: a.openingDate,
      status: a.status,
    })),
    ...rdList.map((a) => ({
      kind: 'RD' as const,
      accountNumber: a.accountNumber,
      memberId: a.memberId,
      memberName: memberName(a.memberId),
      amount: a.totalDeposited,
      openingDate: a.startDate,
      status: a.status,
    })),
  ].sort((a, b) => b.openingDate.localeCompare(a.openingDate));

  const transactions = db.transactions.filter((t) =>
    isByStaff(t.processedById, t.processedBy)
  );

  const completedCredits = transactions.filter(
    (t) =>
      t.status === TransactionStatus.Completed &&
      t.type !== TransactionType.Reversal &&
      t.direction === 'credit'
  );

  const totalCollected = completedCredits.reduce((sum, t) => sum + t.amount, 0);
  const todayCollected = completedCredits
    .filter((t) => t.dateTime.startsWith(today))
    .reduce((sum, t) => sum + t.amount, 0);

  const collectionCommission = completedCredits.reduce((sum, t) => {
    if (t.accountType === 'LN' || t.type === TransactionType.LoanEMICollection) {
      return sum;
    }
    const c =
      t.commissionEarned !== undefined
        ? t.commissionEarned
        : Math.round(((t.amount * (staff.commissionRate || 0)) / 100) * 100) / 100;
    return sum + c;
  }, 0);

  const totalAccountsOpened = openedAccounts.length;
  const openingBonusEarned = totalAccountsOpened * (staff.accountOpeningBonus || 0);

  return {
    membersRegistered,
    sbOpened: sbList.length,
    mdOpened: mdList.length,
    fdOpened: fdList.length,
    rdOpened: rdList.length,
    totalAccountsOpened,
    openedAccounts,
    transactions,
    todayCollected,
    totalCollected,
    collectionCommission: Math.round(collectionCommission * 100) / 100,
    openingBonusEarned,
    totalCommission: Math.round((collectionCommission + openingBonusEarned) * 100) / 100,
  };
}
