import { useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { AppDatabase, UserRole } from '../types';

/**
 * Returns `db` scoped to the logged-in agent's assigned members when `session.role === UserRole.Staff`,
 * or the full database when logged in as Admin.
 */
export function useScopedDb(): AppDatabase {
  const { db, session } = useApp();

  return useMemo(() => {
    if (session?.role !== UserRole.Staff) {
      return db;
    }

    const staffId = session.userId;
    const assignedMembers = db.members.filter(
      (m) => m.assignedStaffId === staffId || (!m.assignedStaffId && m.registeredById === staffId)
    );
    const memberIds = new Set(assignedMembers.map((m) => m.id));

    return {
      ...db,
      members: assignedMembers,
      savingsAccounts: db.savingsAccounts.filter((a) => memberIds.has(a.memberId)),
      mdAccounts: db.mdAccounts.filter((a) => memberIds.has(a.memberId)),
      fdAccounts: db.fdAccounts.filter((a) => memberIds.has(a.memberId)),
      rdAccounts: db.rdAccounts.filter((a) => memberIds.has(a.memberId)),
      loans: (db.loans ?? []).filter((l) => memberIds.has(l.memberId)),
      transactions: db.transactions.filter((t) => memberIds.has(t.memberId)),
    };
  }, [db, session]);
}
