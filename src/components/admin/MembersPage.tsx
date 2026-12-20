import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Eye,
  Edit3,
  Power,
  UserPlus,
  ArrowUpDown,
  Wallet,
  FileText,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { KycStatus, Member, MemberStatus, MembershipType } from '../../types';
import {
  formatAddress,
  formatDate,
  formatINR,
  maskAadhaar,
  maskPAN,
} from '../../services/format';
import { MemberAvatar, StatusText } from '../common/StatusText';
import { Pagination } from '../common/Pagination';
import { ConfirmDialog, Modal } from '../common/Modal';
import { EmptyState } from '../common/EmptyState';
import {
  getMemberKycDocsFromFirestore,
  KycDocKey,
  StoredKycDoc,
} from '../../services/firebaseSync';

interface MembersPageProps {
  onAddMember: () => void;
  onOpenSavingsForMember: (memberId: string) => void;
}

type SortKey = 'id' | 'fullName' | 'joiningDate';

export const MembersPage: React.FC<MembersPageProps> = ({
  onAddMember,
  onOpenSavingsForMember,
}) => {
  const { db, updateMember, toggleMemberStatus, notify } = useApp();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [kycFilter, setKycFilter] = useState<string>('ALL');
  const [sortKey, setSortKey] = useState<SortKey>('id');
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [viewMember, setViewMember] = useState<Member | null>(null);
  const [kycDocsMap, setKycDocsMap] = useState<Partial<Record<KycDocKey, StoredKycDoc>>>({});
  const [kycDocsLoading, setKycDocsLoading] = useState(false);
  const [kycDocsError, setKycDocsError] = useState<string | null>(null);
  const [editMember, setEditMember] = useState<Member | null>(null);
  const [editForm, setEditForm] = useState<Partial<Member>>({});
  const [confirmToggle, setConfirmToggle] = useState<Member | null>(null);

  useEffect(() => {
    if (!viewMember) {
      setKycDocsMap({});
      setKycDocsError(null);
      setKycDocsLoading(false);
      return;
    }
    let cancelled = false;
    setKycDocsLoading(true);
    setKycDocsError(null);
    getMemberKycDocsFromFirestore(viewMember.id)
      .then((docs) => {
        if (!cancelled) setKycDocsMap(docs);
      })
      .catch((err) => {
        if (!cancelled) {
          setKycDocsMap({});
          setKycDocsError(
            err instanceof Error ? err.message : 'Unable to load documents from Firestore.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setKycDocsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [viewMember]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return db.members
      .filter((m) => {
        if (statusFilter !== 'ALL' && m.status !== statusFilter) return false;
        if (typeFilter !== 'ALL' && m.membershipType !== typeFilter) return false;
        if (kycFilter !== 'ALL' && m.kycStatus !== kycFilter) return false;
        if (!q) return true;
        return (
          m.id.toLowerCase().includes(q) ||
          m.fullName.toLowerCase().includes(q) ||
          m.mobile.includes(q) ||
          (m.email || '').toLowerCase().includes(q) ||
          (m.city || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const cmp = String(a[sortKey]).localeCompare(String(b[sortKey]));
        return sortAsc ? cmp : -cmp;
      });
  }, [db.members, query, statusFilter, typeFilter, kycFilter, sortKey, sortAsc]);

  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((p) => !p);
    else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const openEdit = (m: Member) => {
    setEditMember(m);
    setEditForm({
      fullName: m.fullName,
      mobile: m.mobile,
      email: m.email ?? '',
      occupation: m.occupation,
      city: m.city,
      state: m.state,
      kycStatus: m.kycStatus,
      membershipType: m.membershipType,
      status: m.status,
    });
  };

  const saveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editMember) return;
    const normalizedEmail = (editForm.email ?? '').trim().toLowerCase();
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      notify('Enter a valid email address for member login.', 'error');
      return;
    }
    const duplicate = db.members.some(
      (m) => m.id !== editMember.id && (m.email || '').trim().toLowerCase() === normalizedEmail
    );
    if (duplicate) {
      notify('Another member is already registered with this email.', 'error');
      return;
    }
    updateMember(editMember.id, { ...editForm, email: normalizedEmail });
    setEditMember(null);
  };

  const memberAccounts = useMemo(() => {
    if (!viewMember) return null;
    return {
      sb: db.savingsAccounts.filter((a) => a.memberId === viewMember.id),
      md: db.mdAccounts.filter((a) => a.memberId === viewMember.id),
      fd: db.fdAccounts.filter((a) => a.memberId === viewMember.id),
      rd: db.rdAccounts.filter((a) => a.memberId === viewMember.id),
    };
  }, [viewMember, db]);

  return (
    <div className="space-y-4">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif-heading text-xl font-semibold text-[#172E47]">
            Member Directory
          </h2>
          <p className="text-xs text-[#5C6B7C] mt-0.5 tabular-nums">
            {filtered.length} matching records · {db.members.length} total registered
          </p>
        </div>
        <button
          type="button"
          onClick={onAddMember}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#172E47] hover:bg-[#1E3A5A] rounded transition-colors whitespace-nowrap shrink-0"
        >
          <UserPlus className="w-3.5 h-3.5" />
          Add New Member
        </button>
      </div>

      {/* Search & Filters */}
      <div className="bg-white border border-[#E2DAC6] rounded-md p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#5C6B7C] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search name, ID, email, mobile…"
            className="w-full pl-9 pr-3 py-2 text-xs bg-[#F8F6EF]/50 border border-[#D8D1C0] rounded text-[#172E47] focus:outline-none focus:border-[#172E47]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-xs bg-white border border-[#D8D1C0] rounded text-[#172E47] focus:outline-none focus:border-[#172E47]"
        >
          <option value="ALL">All Account Statuses</option>
          <option value={MemberStatus.Active}>Active</option>
          <option value={MemberStatus.Inactive}>Inactive</option>
        </select>
        <select
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-xs bg-white border border-[#D8D1C0] rounded text-[#172E47] focus:outline-none focus:border-[#172E47]"
        >
          <option value="ALL">All Membership Types</option>
          <option value={MembershipType.Individual}>Individual</option>
          <option value={MembershipType.Joint}>Joint</option>
        </select>
        <select
          value={kycFilter}
          onChange={(e) => {
            setKycFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-xs bg-white border border-[#D8D1C0] rounded text-[#172E47] focus:outline-none focus:border-[#172E47]"
        >
          <option value="ALL">All KYC Statuses</option>
          <option value={KycStatus.Verified}>Verified</option>
          <option value={KycStatus.Pending}>Pending</option>
          <option value={KycStatus.Rejected}>Rejected</option>
        </select>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <EmptyState
          title={db.members.length === 0 ? 'No members registered yet' : 'No members match your filters'}
          description={
            db.members.length === 0
              ? 'Register your first member to create their profile and email login credentials.'
              : 'Try clearing search criteria or register a new member to get started.'
          }
          actionLabel="Add Member"
          onAction={onAddMember}
        />
      ) : (
        <div className="bg-white border border-[#E2DAC6] rounded-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8F6EF]/80 border-b border-[#E2DAC6] text-[11px] font-semibold text-[#5C6B7C]">
                  <th className="px-4 py-2.5">
                    <button
                      type="button"
                      onClick={() => handleSort('id')}
                      className="inline-flex items-center gap-1 hover:text-[#172E47]"
                    >
                      Member ID
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-4 py-2.5">
                    <button
                      type="button"
                      onClick={() => handleSort('fullName')}
                      className="inline-flex items-center gap-1 hover:text-[#172E47]"
                    >
                      Member
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-4 py-2.5">Mobile</th>
                  <th className="px-4 py-2.5">
                    <button
                      type="button"
                      onClick={() => handleSort('joiningDate')}
                      className="inline-flex items-center gap-1 hover:text-[#172E47]"
                    >
                      Joining Date
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5">KYC Status</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4] text-xs">
                {paginated.map((m) => (
                  <tr key={m.id} className="hover:bg-[#F8F6EF]/50 transition-colors">
                    <td className="px-4 py-2.5 font-mono text-[#172E47] whitespace-nowrap">
                      {m.id}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-2.5">
                        <MemberAvatar name={m.fullName} color={m.avatarColor} size="sm" />
                        <div>
                          <p className="font-medium text-[#172E47]">{m.fullName}</p>
                          <p className="text-[11px] text-[#5C6B7C]">{m.city}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[#5C6B7C] whitespace-nowrap tabular-nums">
                      {m.mobile}
                    </td>
                    <td className="px-4 py-2.5 text-[#5C6B7C] whitespace-nowrap">
                      {formatDate(m.joiningDate)}
                    </td>
                    <td className="px-4 py-2.5 text-[#172E47] whitespace-nowrap">
                      {m.membershipType}
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusText status={m.kycStatus} />
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusText status={m.status} />
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setViewMember(m)}
                          title="View member"
                          className="p-1.5 text-[#5C6B7C] hover:text-[#172E47] hover:bg-[#F8F6EF] rounded"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(m)}
                          title="Edit member"
                          className="p-1.5 text-[#5C6B7C] hover:text-[#172E47] hover:bg-[#F8F6EF] rounded"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenSavingsForMember(m.id)}
                          title="Open savings account"
                          className="p-1.5 text-[#8C6D2E] hover:text-[#172E47] hover:bg-[#F8F6EF] rounded"
                        >
                          <Wallet className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmToggle(m)}
                          title={m.status === MemberStatus.Active ? 'Deactivate' : 'Reactivate'}
                          className={`p-1.5 rounded hover:bg-[#F8F6EF] ${
                            m.status === MemberStatus.Active
                              ? 'text-[#991B1B]'
                              : 'text-[#166534]'
                          }`}
                        >
                          <Power className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={page}
            pageSize={pageSize}
            total={filtered.length}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* View Member Modal */}
      <Modal
        open={!!viewMember}
        onClose={() => setViewMember(null)}
        title={viewMember?.fullName ?? 'Member Details'}
        subtitle={
          viewMember
            ? `${viewMember.id} · ${viewMember.membershipType} · Joined ${formatDate(
                viewMember.joiningDate
              )}`
            : ''
        }
        size="lg"
        footer={
          viewMember && (
            <>
              <button
                type="button"
                onClick={() => {
                  const id = viewMember.id;
                  setViewMember(null);
                  onOpenSavingsForMember(id);
                }}
                className="px-4 py-2 text-xs font-medium text-white bg-[#172E47] hover:bg-[#1E3A5A] rounded"
              >
                Open Savings Account
              </button>
              <button
                type="button"
                onClick={() => setViewMember(null)}
                className="px-4 py-2 text-xs font-medium text-[#172E47] bg-white border border-[#DED8C9] rounded"
              >
                Close
              </button>
            </>
          )
        }
      >
        {viewMember && (
          <div className="space-y-5 text-xs">
            <div className="flex items-center gap-4 pb-4 border-b border-[#EFECE4]">
              <MemberAvatar name={viewMember.fullName} color={viewMember.avatarColor} size="lg" />
              <div className="flex-1 min-w-0">
                <p className="font-serif-heading text-lg font-semibold text-[#172E47]">
                  {viewMember.fullName}
                </p>
                <p className="text-[#5C6B7C]">
                  S/o / W/o: {viewMember.fatherOrSpouseName} · {viewMember.occupation}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[#5C6B7C]">
                  <StatusText status={viewMember.status} />
                  <span>·</span>
                  <span>
                    KYC: <StatusText status={viewMember.kycStatus} />
                  </span>
                  <span>·</span>
                  <span>{viewMember.membershipType}</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <h4 className="font-semibold text-[#172E47] mb-1">Personal & Contact</h4>
                <p><span className="text-[#5C6B7C]">Mobile:</span> <span className="font-mono">{viewMember.mobile}</span></p>
                {viewMember.email && (
                  <p>
                    <span className="text-[#5C6B7C]">Login Email:</span>{' '}
                    <span className="font-mono break-all">{viewMember.email}</span>
                  </p>
                )}
                <p><span className="text-[#5C6B7C]">DOB:</span> {formatDate(viewMember.dob)} · {viewMember.gender}</p>
                <p><span className="text-[#5C6B7C]">Annual Income:</span> <span className="tabular-nums">{formatINR(viewMember.annualIncome)}</span></p>
                <p><span className="text-[#5C6B7C]">Address:</span> {formatAddress(viewMember)}</p>
              </div>
              <div className="space-y-1.5">
                <h4 className="font-semibold text-[#172E47] mb-1">KYC & Nominee (Masked)</h4>
                <p><span className="text-[#5C6B7C]">Aadhaar:</span> <span className="font-mono">{maskAadhaar(viewMember.aadhaarNumber)}</span></p>
                <p><span className="text-[#5C6B7C]">PAN:</span> <span className="font-mono">{maskPAN(viewMember.panNumber)}</span></p>
                <p><span className="text-[#5C6B7C]">Nominee:</span> {viewMember.nominee.fullName} ({viewMember.nominee.relationship})</p>
                <p><span className="text-[#5C6B7C]">Nominee Mobile:</span> <span className="font-mono">{viewMember.nominee.mobile}</span></p>
              </div>
            </div>

            {memberAccounts && (
              <div className="pt-4 border-t border-[#EFECE4]">
                <h4 className="font-semibold text-[#172E47] mb-2">Linked Accounts</h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 bg-[#F8F6EF] border border-[#E2DAC6] rounded">
                    <p className="text-[11px] text-[#5C6B7C]">Savings</p>
                    <p className="font-semibold text-[#172E47] mt-0.5 tabular-nums">
                      {memberAccounts.sb.length} acct ·{' '}
                      {formatINR(memberAccounts.sb.reduce((s, a) => s + a.balance, 0))}
                    </p>
                  </div>
                  <div className="p-3 bg-[#F8F6EF] border border-[#E2DAC6] rounded">
                    <p className="text-[11px] text-[#5C6B7C]">Mini Deposits</p>
                    <p className="font-semibold text-[#172E47] mt-0.5 tabular-nums">
                      {memberAccounts.md.length} acct ·{' '}
                      {formatINR(memberAccounts.md.reduce((s, a) => s + a.totalCollected, 0))}
                    </p>
                  </div>
                  <div className="p-3 bg-[#F8F6EF] border border-[#E2DAC6] rounded">
                    <p className="text-[11px] text-[#5C6B7C]">Fixed Deposits</p>
                    <p className="font-semibold text-[#172E47] mt-0.5 tabular-nums">
                      {memberAccounts.fd.length} acct ·{' '}
                      {formatINR(memberAccounts.fd.reduce((s, a) => s + a.principalAmount, 0))}
                    </p>
                  </div>
                  <div className="p-3 bg-[#F8F6EF] border border-[#E2DAC6] rounded">
                    <p className="text-[11px] text-[#5C6B7C]">Recurring</p>
                    <p className="font-semibold text-[#172E47] mt-0.5 tabular-nums">
                      {memberAccounts.rd.length} acct ·{' '}
                      {formatINR(memberAccounts.rd.reduce((s, a) => s + a.totalDeposited, 0))}
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="pt-4 border-t border-[#EFECE4]">
              <h4 className="font-semibold text-[#172E47] mb-2">
                Uploaded KYC Documents (Firestore)
              </h4>
              {kycDocsLoading ? (
                <p className="text-xs text-[#5C6B7C]">Loading stored KYC documents…</p>
              ) : kycDocsError ? (
                <p className="text-xs text-[#991B1B]">
                  Could not load KYC documents from Firestore: {kycDocsError}
                </p>
              ) : Object.keys(kycDocsMap).length === 0 ? (
                <p className="text-xs text-[#5C6B7C]">
                  No KYC documents uploaded to Firestore for this member yet.
                </p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                  {(
                    [
                      ['photo', 'Photograph'],
                      ['aadhaar', 'Aadhaar'],
                      ['pan', 'PAN'],
                      ['addressProof', 'Address Proof'],
                      ['signature', 'Signature'],
                    ] as [KycDocKey, string][]
                  ).map(([key, label]) => {
                    const docItem = kycDocsMap[key];
                    if (!docItem) return null;
                    const isImage = docItem.mimeType.startsWith('image/');
                    return (
                      <div
                        key={key}
                        className="border border-[#E2DAC6] rounded p-2 bg-[#F8F6EF]/60 flex flex-col items-center text-center"
                      >
                        {isImage ? (
                          <img
                            src={docItem.dataUrl}
                            alt={label}
                            className="w-full h-20 object-cover rounded border border-[#E2DAC6] mb-1.5 bg-white"
                          />
                        ) : (
                          <div className="w-full h-20 rounded border border-[#E2DAC6] mb-1.5 bg-white flex items-center justify-center">
                            <FileText className="w-6 h-6 text-[#172E47]" />
                          </div>
                        )}
                        <span className="text-[11px] font-medium text-[#172E47]">{label}</span>
                        <a
                          href={docItem.dataUrl}
                          download={docItem.fileName}
                          className="text-[10px] text-[#8C6D2E] hover:underline mt-0.5 truncate max-w-full"
                        >
                          Download
                        </a>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Edit Member Modal */}
      <Modal
        open={!!editMember}
        onClose={() => setEditMember(null)}
        title={`Edit Member · ${editMember?.id ?? ''}`}
        size="md"
      >
        <form onSubmit={saveEdit} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Full Name</label>
              <input
                type="text"
                required
                value={editForm.fullName ?? ''}
                onChange={(e) => setEditForm((p) => ({ ...p, fullName: e.target.value }))}
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Mobile Number</label>
              <input
                type="tel"
                required
                value={editForm.mobile ?? ''}
                onChange={(e) => setEditForm((p) => ({ ...p, mobile: e.target.value }))}
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47] font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Login Email *</label>
              <input
                type="email"
                required
                value={editForm.email ?? ''}
                onChange={(e) => setEditForm((p) => ({ ...p, email: e.target.value }))}
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Occupation</label>
              <input
                type="text"
                value={editForm.occupation ?? ''}
                onChange={(e) => setEditForm((p) => ({ ...p, occupation: e.target.value }))}
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">KYC Status</label>
              <select
                value={editForm.kycStatus}
                onChange={(e) =>
                  setEditForm((p) => ({ ...p, kycStatus: e.target.value as KycStatus }))
                }
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47] bg-white"
              >
                <option value={KycStatus.Verified}>Verified</option>
                <option value={KycStatus.Pending}>Pending</option>
                <option value={KycStatus.Rejected}>Rejected</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Membership Type</label>
              <select
                value={editForm.membershipType}
                onChange={(e) =>
                  setEditForm((p) => ({
                    ...p,
                    membershipType: e.target.value as MembershipType,
                  }))
                }
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47] bg-white"
              >
                <option value={MembershipType.Individual}>Individual</option>
                <option value={MembershipType.Joint}>Joint</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#EFECE4]">
            <button
              type="button"
              onClick={() => setEditMember(null)}
              className="px-4 py-2 border border-[#DED8C9] rounded text-[#172E47]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-[#172E47] text-white rounded hover:bg-[#1E3A5A]"
            >
              Save Changes
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!confirmToggle}
        onClose={() => setConfirmToggle(null)}
        onConfirm={() => {
          if (!confirmToggle) return;
          toggleMemberStatus(confirmToggle.id);
          notify(
            `${confirmToggle.fullName} marked ${
              confirmToggle.status === MemberStatus.Active ? 'Inactive' : 'Active'
            }.`,
            'info'
          );
        }}
        title={
          confirmToggle?.status === MemberStatus.Active
            ? 'Deactivate Member?'
            : 'Reactivate Member?'
        }
        description={
          confirmToggle?.status === MemberStatus.Active
            ? `${confirmToggle.fullName} (${confirmToggle.id}) will be prevented from logging into Mobile Banking until reactivated.`
            : `Restore active membership access for ${confirmToggle?.fullName}.`
        }
        confirmLabel={confirmToggle?.status === MemberStatus.Active ? 'Deactivate' : 'Reactivate'}
        destructive={confirmToggle?.status === MemberStatus.Active}
      />
    </div>
  );
};
