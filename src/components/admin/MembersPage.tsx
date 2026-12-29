import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Eye,
  Edit3,
  Power,
  UserPlus,
  ArrowUpDown,
  Wallet,
  FileText,
  Upload,
  X,
  Trash2,
  Download,
  KeyRound,
  RefreshCw,
  EyeOff,
  LogIn,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { KycStatus, Member, MemberCategory, MemberStatus, MembershipType, StaffStatus, UserRole } from '../../types';
import { DEFAULT_MEMBER_FORM_REQUIRED_FIELDS } from '../../services/storage';
import { useScopedDb } from '../../hooks/useScopedDb';
import {
  exportToCSV,
  formatAddress,
  formatDate,
  formatINR,
  formatLienTenure,
  maskAadhaar,
  maskPAN,
} from '../../services/format';
import { MemberAvatar, StatusText } from '../common/StatusText';
import { Pagination } from '../common/Pagination';
import { ConfirmDialog, Modal, PasswordConfirmDialog } from '../common/Modal';
import { EmptyState } from '../common/EmptyState';
import {
  getMemberKycDocsFromFirestore,
  KycDocKey,
  saveKycDocToFirestore,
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
  const {
    db: fullDb,
    session,
    updateMember,
    updateMemberPassword,
    resetAllMemberPasswords,
    toggleMemberStatus,
    deleteMember,
    loginAsMember,
    notify,
  } = useApp();
  const navigate = useNavigate();
  const db = useScopedDb();
  const reqFields = {
    ...DEFAULT_MEMBER_FORM_REQUIRED_FIELDS,
    ...(fullDb.settings.memberFormRequiredFields ?? {}),
  };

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
  const [editExistingDocs, setEditExistingDocs] = useState<
    Partial<Record<KycDocKey, StoredKycDoc>>
  >({});
  const [editDocsLoading, setEditDocsLoading] = useState(false);
  const [editDocsError, setEditDocsError] = useState<string | null>(null);
  const [editPendingDocs, setEditPendingDocs] = useState<
    Partial<Record<'aadhaar' | 'pan' | 'photo', { name: string; url: string; isImage: boolean; file: File }>>
  >({});
  const [editDocErrors, setEditDocErrors] = useState<Record<string, string>>({});
  const [savingEdit, setSavingEdit] = useState(false);
  const [editCurrentPassword, setEditCurrentPassword] = useState('');
  const [editNewPassword, setEditNewPassword] = useState('');
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [bulkResetOpen, setBulkResetOpen] = useState(false);
  const [bulkResetRunning, setBulkResetRunning] = useState(false);
  const [bulkResetResult, setBulkResetResult] = useState<{
    updated: number;
    skipped: number;
    failed: { memberId: string; name: string; reason: string }[];
  } | null>(null);
  const [confirmToggle, setConfirmToggle] = useState<Member | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Member | null>(null);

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

  useEffect(() => {
    if (!editMember) {
      setEditExistingDocs({});
      setEditDocsError(null);
      setEditDocsLoading(false);
      return;
    }
    let cancelled = false;
    setEditDocsLoading(true);
    setEditDocsError(null);
    getMemberKycDocsFromFirestore(editMember.id)
      .then((docs) => {
        if (!cancelled) setEditExistingDocs(docs);
      })
      .catch((err) => {
        if (!cancelled) {
          setEditExistingDocs({});
          setEditDocsError(
            err instanceof Error ? err.message : 'Unable to load existing KYC documents.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setEditDocsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [editMember]);

  useEffect(() => {
    return () => {
      Object.values(editPendingDocs).forEach((entry) => {
        if (entry) URL.revokeObjectURL(entry.url);
      });
    };
  }, [editPendingDocs]);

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

  const closeEdit = () => {
    Object.values(editPendingDocs).forEach((entry) => {
      if (entry) URL.revokeObjectURL(entry.url);
    });
    setEditPendingDocs({});
    setEditDocErrors({});
    setEditCurrentPassword('');
    setEditNewPassword('');
    setShowEditPassword(false);
    setEditMember(null);
  };

  const openEdit = (m: Member) => {
    Object.values(editPendingDocs).forEach((entry) => {
      if (entry) URL.revokeObjectURL(entry.url);
    });
    setEditPendingDocs({});
    setEditDocErrors({});
    setEditCurrentPassword('');
    setEditNewPassword('');
    setShowEditPassword(false);
    setEditMember(m);
    setEditForm({
      fullName: m.fullName,
      mobile: m.mobile,
      email: m.email ?? '',
      occupation: m.occupation,
      city: m.city,
      state: m.state,
      aadhaarNumber: m.aadhaarNumber ?? '',
      panNumber: m.panNumber ?? '',
      kycStatus: m.kycStatus,
      membershipType: m.membershipType,
      memberCategory: m.memberCategory ?? MemberCategory.General,
      status: m.status,
      assignedStaffId: m.assignedStaffId ?? '',
    });
  };

  const handleEditDocFile = (key: 'aadhaar' | 'pan' | 'photo', file: File | null) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setEditDocErrors((p) => ({ ...p, [key]: 'File must be under 5 MB.' }));
      return;
    }
    const allowed =
      key === 'photo'
        ? ['image/jpeg', 'image/png', 'image/webp']
        : ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (!allowed.includes(file.type)) {
      setEditDocErrors((p) => ({
        ...p,
        [key]:
          key === 'photo'
            ? 'Only JPG, PNG, or WebP images allowed.'
            : 'Only JPG, PNG, WebP, or PDF allowed.',
      }));
      return;
    }
    setEditDocErrors((p) => {
      const next = { ...p };
      delete next[key];
      return next;
    });
    if (editPendingDocs[key]) {
      URL.revokeObjectURL(editPendingDocs[key]!.url);
    }
    setEditPendingDocs((p) => ({
      ...p,
      [key]: {
        name: file.name,
        url: URL.createObjectURL(file),
        isImage: file.type.startsWith('image/'),
        file,
      },
    }));
  };

  const clearPendingEditDoc = (key: 'aadhaar' | 'pan' | 'photo') => {
    if (editPendingDocs[key]) {
      URL.revokeObjectURL(editPendingDocs[key]!.url);
    }
    setEditPendingDocs((p) => {
      const next = { ...p };
      delete next[key];
      return next;
    });
    setEditDocErrors((p) => {
      const next = { ...p };
      delete next[key];
      return next;
    });
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editMember || savingEdit) return;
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
    const cleanAadhaar = (editForm.aadhaarNumber ?? '').replace(/\s/g, '');
    if (cleanAadhaar && !/^\d{12}$/.test(cleanAadhaar)) {
      notify('Enter a valid 12-digit Aadhaar number.', 'error');
      return;
    }
    const cleanPan = (editForm.panNumber ?? '').trim().toUpperCase();
    if (cleanPan && !/^[A-Z]{5}\d{4}[A-Z]$/.test(cleanPan)) {
      notify('Enter a valid PAN format (e.g. ABCDE1234F).', 'error');
      return;
    }

    setSavingEdit(true);
    try {
      const uploadEntries = (
        Object.entries(editPendingDocs) as [
          'aadhaar' | 'pan' | 'photo',
          { name: string; url: string; isImage: boolean; file: File } | undefined,
        ][]
      ).filter(
        (
          entry
        ): entry is [
          'aadhaar' | 'pan' | 'photo',
          { name: string; url: string; isImage: boolean; file: File },
        ] => Boolean(entry[1])
      );

      const uploadedNames: Partial<Record<'aadhaar' | 'pan' | 'photo', string>> = {};
      const failedDocs: string[] = [];

      for (const [docKey, entry] of uploadEntries) {
        try {
          await saveKycDocToFirestore(editMember.id, docKey, entry.file);
          uploadedNames[docKey] = entry.name;
        } catch (err) {
          failedDocs.push(
            `${docKey} (${err instanceof Error ? err.message : 'upload failed'})`
          );
        }
      }

      const nextKycDocs = {
        ...editMember.kycDocs,
        ...(uploadedNames.aadhaar ? { aadhaarFileName: uploadedNames.aadhaar } : {}),
        ...(uploadedNames.pan ? { panFileName: uploadedNames.pan } : {}),
        ...(uploadedNames.photo ? { photoFileName: uploadedNames.photo } : {}),
      };

      const selectedStaff = editForm.assignedStaffId
        ? fullDb.staff.find((s) => s.id === editForm.assignedStaffId)
        : undefined;

      updateMember(editMember.id, {
        ...editForm,
        email: normalizedEmail,
        aadhaarNumber: cleanAadhaar,
        panNumber: cleanPan,
        kycDocs: nextKycDocs,
        assignedStaffId: editForm.assignedStaffId || undefined,
        assignedStaffName: selectedStaff?.fullName ?? undefined,
      });

      if (failedDocs.length > 0) {
        notify(`Some KYC documents failed to upload: ${failedDocs.join(', ')}`, 'error');
      } else if (Object.keys(uploadedNames).length > 0) {
        notify(
          `${Object.keys(uploadedNames).length} KYC document(s) saved to Firestore.`
        );
      }

      closeEdit();
    } finally {
      setSavingEdit(false);
    }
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

  const getEditMemberCred = (memberId: string) =>
    fullDb.credentials.find((c) => c.memberId === memberId);

  const handleGenerateMemberPassword = () => {
    if (!editMember) return;
    const sorted = [...fullDb.members].sort((a, b) => a.id.localeCompare(b.id));
    const idx = sorted.findIndex((m) => m.id === editMember.id);
    const seq = idx >= 0 ? idx + 1 : 1;
    setEditNewPassword(`RP-MEM-${String(seq).padStart(3, '0')}`);
    setShowEditPassword(true);
  };

  const handleUpdateEditPassword = async () => {
    if (!editMember || updatingPassword) return;
    if (editNewPassword.length < 6) {
      notify('New password must be at least 6 characters.', 'error');
      return;
    }
    setUpdatingPassword(true);
    try {
      const res = await updateMemberPassword(
        editMember.id,
        editNewPassword,
        editCurrentPassword || undefined
      );
      if (!res.ok) {
        notify(res.error || 'Could not update password.', 'error');
        return;
      }
      setEditNewPassword('');
      setEditCurrentPassword('');
    } finally {
      setUpdatingPassword(false);
    }
  };

  const handleBulkResetPasswords = async () => {
    if (bulkResetRunning) return;
    setBulkResetRunning(true);
    setBulkResetResult(null);
    try {
      const res = await resetAllMemberPasswords('RP-MEM-', 1);
      if (!res.ok) {
        notify(res.error || 'Could not reset member passwords.', 'error');
        return;
      }
      setBulkResetResult({
        updated: res.updated,
        skipped: res.skipped,
        failed: res.failed,
      });
      notify(
        `Updated ${res.updated} password(s). Skipped ${res.skipped} without stored current password${
          res.failed.length ? `, ${res.failed.length} failed` : ''
        }.`,
        res.failed.length > 0 ? 'info' : 'success'
      );
    } finally {
      setBulkResetRunning(false);
    }
  };

  const handleExportMembersCSV = () => {
    const credByMember = new Map(
      fullDb.credentials.map((c) => [c.memberId, c])
    );
    let missingPasswords = 0;
    const rows = filtered.map((m) => {
      const cred = credByMember.get(m.id);
      const password = cred?.password ?? '';
      if (!password) missingPasswords += 1;
      return [
        m.fullName,
        m.mobile,
        m.email || cred?.email || '',
        password,
      ];
    });
    exportToCSV(
      'members_credentials.csv',
      ['Name', 'Number', 'Login ID', 'Password'],
      rows
    );
    if (missingPasswords > 0) {
      notify(
        `Exported ${rows.length} member(s). ${missingPasswords} older record(s) have no stored password.`,
        'info'
      );
    } else {
      notify(`Exported ${rows.length} member(s) to CSV.`);
    }
  };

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
        <div className="flex flex-wrap items-center gap-2">
          {session?.role === UserRole.Admin && (
            <>
              <button
                type="button"
                onClick={() => {
                  setBulkResetResult(null);
                  setBulkResetOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#172E47] bg-[#F8F6EF] border border-[#E2DAC6] hover:border-[#B99A55] rounded transition-colors whitespace-nowrap shrink-0"
              >
                <KeyRound className="w-3.5 h-3.5" />
                Set All Passwords
              </button>
              <button
                type="button"
                onClick={handleExportMembersCSV}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#172E47] bg-[#F8F6EF] border border-[#E2DAC6] hover:border-[#B99A55] rounded transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onAddMember}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#172E47] hover:bg-[#1E3A5A] rounded transition-colors whitespace-nowrap shrink-0"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Add New Member
          </button>
        </div>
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
                        {session?.role === UserRole.Admin && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                const res = loginAsMember(m.id);
                                if (res.ok) navigate('/mobilebanking', { replace: true });
                                else notify(res.error || 'Could not switch to customer.', 'error');
                              }}
                              title="Login as this customer"
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#166534] bg-[#F0FDF4] hover:bg-[#DCFCE7] rounded"
                            >
                              <LogIn className="w-3 h-3" />
                              Login
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete(m)}
                              title="Delete member"
                              className="p-1.5 text-[#991B1B] hover:bg-[#FEF2F2] rounded"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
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

                {[...memberAccounts.sb, ...memberAccounts.md, ...memberAccounts.rd].some(
                  (a) => (a.lienAmount ?? 0) > 0 || (a.lienPayments?.length ?? 0) > 0
                ) && (
                  <div className="mt-4 space-y-2">
                    <h5 className="font-semibold text-[#172E47]">Account Lien Details (SB / MD / RD)</h5>
                    {[...memberAccounts.sb, ...memberAccounts.md, ...memberAccounts.rd]
                      .filter(
                        (a) => (a.lienAmount ?? 0) > 0 || (a.lienPayments?.length ?? 0) > 0
                      )
                      .map((a) => {
                        const taken = a.lienAmount ?? 0;
                        const paid = a.lienPaidAmount ?? 0;
                        const remaining = a.lienRemaining ?? taken;
                        const intPaid = a.lienInterestPaid ?? 0;
                        return (
                          <div
                            key={a.id}
                            className="p-3 bg-[#FAF6ED] border border-[#E2DAC6] rounded space-y-2 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono font-semibold text-[#172E47]">
                                {a.accountNumber}
                              </span>
                              <span className="text-[11px] text-[#8C6D2E] font-medium">
                                Rate: {a.lienInterestRate ?? 18}% / mo
                                {a.lienTenureValue && a.lienTenureUnit
                                  ? ` · ${formatLienTenure(a.lienTenureValue, a.lienTenureUnit)}`
                                  : ''}
                                {a.lienDate ? ` · Since ${formatDate(a.lienDate)}` : ''}
                                {a.lienEndDate ? ` · Due ${formatDate(a.lienEndDate)}` : ''}
                              </span>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                              <div>
                                <span className="text-[#5C6B7C]">Lien Taken:</span>{' '}
                                <strong className="font-mono text-[#172E47]">
                                  {formatINR(taken, true)}
                                </strong>
                              </div>
                              <div>
                                <span className="text-[#5C6B7C]">Paid Principal:</span>{' '}
                                <strong className="font-mono text-[#166534]">
                                  {formatINR(paid, true)}
                                </strong>
                              </div>
                              <div>
                                <span className="text-[#5C6B7C]">Remaining:</span>{' '}
                                <strong className="font-mono text-[#991B1B]">
                                  {formatINR(remaining, true)}
                                </strong>
                              </div>
                              <div>
                                <span className="text-[#5C6B7C]">Interest Paid:</span>{' '}
                                <strong className="font-mono text-[#8C6D2E]">
                                  {formatINR(intPaid, true)}
                                </strong>
                              </div>
                            </div>
                            {(a.lienPayments?.length ?? 0) > 0 && (
                              <div className="pt-2 border-t border-[#E2DAC6] space-y-1">
                                <p className="text-[10.5px] font-semibold text-[#5C6B7C]">
                                  Repayment History:
                                </p>
                                {a.lienPayments!.map((lp) => (
                                  <div
                                    key={lp.id}
                                    className="flex flex-wrap items-center justify-between gap-2 text-[11px]"
                                  >
                                    <span className="text-[#5C6B7C] font-mono">
                                      {formatDate(lp.dateTime)} · {lp.transactionRef}
                                    </span>
                                    <span className="font-mono text-[#172E47]">
                                      Paid {formatINR(lp.principalPaid)} + Int {formatINR(lp.interestPaid)} ={' '}
                                      <strong className="text-[#166534]">
                                        {formatINR(lp.totalReceived)}
                                      </strong>{' '}
                                      (Left: {formatINR(lp.remainingAfter)})
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                  </div>
                )}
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
        onClose={closeEdit}
        title={`Edit Member · ${editMember?.id ?? ''}`}
        size="lg"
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
              <label className="block font-medium text-[#172E47] mb-1">
                Mobile Number{reqFields.mobile ? ' *' : ''}
              </label>
              <input
                type="tel"
                required={reqFields.mobile}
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
              <label className="block font-medium text-[#172E47] mb-1">Aadhaar Number</label>
              <input
                type="text"
                maxLength={12}
                value={editForm.aadhaarNumber ?? ''}
                onChange={(e) =>
                  setEditForm((p) => ({ ...p, aadhaarNumber: e.target.value }))
                }
                placeholder="12-digit Aadhaar"
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47] font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">PAN Number</label>
              <input
                type="text"
                maxLength={10}
                value={editForm.panNumber ?? ''}
                onChange={(e) =>
                  setEditForm((p) => ({ ...p, panNumber: e.target.value.toUpperCase() }))
                }
                placeholder="ABCDE1234F"
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47] font-mono uppercase"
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
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Member Category</label>
              <select
                value={editForm.memberCategory ?? MemberCategory.General}
                onChange={(e) =>
                  setEditForm((p) => ({
                    ...p,
                    memberCategory: e.target.value as MemberCategory,
                  }))
                }
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47] bg-white"
              >
                <option value={MemberCategory.General}>General</option>
                <option value={MemberCategory.SeniorCitizen}>Senior Citizen</option>
              </select>
            </div>
            {session?.role === UserRole.Admin && (
              <div className="sm:col-span-2">
                <label className="block font-medium text-[#172E47] mb-1">
                  Assigned Staff / Agent
                </label>
                <select
                  value={editForm.assignedStaffId ?? ''}
                  onChange={(e) =>
                    setEditForm((p) => ({ ...p, assignedStaffId: e.target.value }))
                  }
                  className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47] bg-white"
                >
                  <option value="">Unassigned / Admin Direct</option>
                  {fullDb.staff
                    .filter((s) => s.status === StaffStatus.Active)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName} ({s.id})
                      </option>
                    ))}
                </select>
              </div>
            )}
          </div>

          {/* KYC Documents Upload (Firestore) */}
          <div className="pt-3 border-t border-[#EFECE4]">
            <div className="flex items-center justify-between mb-2">
              <h4 className="font-semibold text-[#172E47]">
                Add / Update KYC Documents (Firestore)
              </h4>
              {editDocsLoading && (
                <span className="text-[11px] text-[#5C6B7C]">Loading existing…</span>
              )}
            </div>
            {editDocsError && (
              <p className="text-[11px] text-[#991B1B] mb-2">{editDocsError}</p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(
                [
                  { key: 'aadhaar', label: 'Aadhaar Document', accept: 'image/*,.pdf' },
                  { key: 'pan', label: 'PAN Document', accept: 'image/*,.pdf' },
                  { key: 'photo', label: 'Member Photo', accept: 'image/*' },
                ] as { key: 'aadhaar' | 'pan' | 'photo'; label: string; accept: string }[]
              ).map(({ key, label, accept }) => {
                const pending = editPendingDocs[key];
                const existing = editExistingDocs[key];
                const previewUrl = pending ? pending.url : existing?.dataUrl;
                const isImage = pending
                  ? pending.isImage
                  : existing?.mimeType.startsWith('image/');
                const fileName = pending ? pending.name : existing?.fileName;

                return (
                  <div
                    key={key}
                    className="relative border border-dashed border-[#C9C1AD] hover:border-[#B99A55] bg-[#F8F6EF]/60 rounded p-3 text-center transition-colors"
                  >
                    {pending && (
                      <button
                        type="button"
                        onClick={() => clearPendingEditDoc(key)}
                        title="Remove selected file"
                        aria-label={`Remove selected ${label}`}
                        className="absolute top-1.5 right-1.5 p-1 rounded-full bg-white border border-[#DED8C9] text-[#5C6B7C] hover:text-[#991B1B]"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                    <label className="flex flex-col items-center justify-center cursor-pointer min-h-[116px]">
                      <input
                        type="file"
                        accept={accept}
                        className="hidden"
                        onChange={(e) => {
                          handleEditDocFile(key, e.target.files?.[0] ?? null);
                          e.target.value = '';
                        }}
                      />
                      {previewUrl ? (
                        isImage ? (
                          <img
                            src={previewUrl}
                            alt={label}
                            className="w-16 h-16 object-cover rounded border border-[#E2DAC6] mb-1.5 bg-white"
                          />
                        ) : (
                          <div className="w-16 h-16 rounded border border-[#E2DAC6] mb-1.5 bg-white flex items-center justify-center">
                            <FileText className="w-7 h-7 text-[#172E47]" />
                          </div>
                        )
                      ) : (
                        <Upload className="w-5 h-5 text-[#B99A55] mb-1.5" />
                      )}
                      <span className="text-[11px] font-medium text-[#172E47] leading-tight">
                        {label}
                      </span>
                      <span className="text-[10px] text-[#5C6B7C] truncate max-w-full mt-0.5">
                        {pending
                          ? `New: ${pending.name}`
                          : fileName
                          ? `${fileName} · Click to replace`
                          : 'Click to upload'}
                      </span>
                      {editDocErrors[key] && (
                        <span className="text-[10px] text-[#DC2626] mt-0.5">
                          {editDocErrors[key]}
                        </span>
                      )}
                    </label>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Login Password Management (Admin Only) */}
          {session?.role === UserRole.Admin && editMember && (
            <div className="pt-3 border-t border-[#EFECE4] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-semibold text-[#172E47] flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-[#8C6D2E]" />
                  Login Password (Admin)
                </h4>
                <span className="text-[11px] text-[#5C6B7C]">
                  {getEditMemberCred(editMember.id)?.password
                    ? 'Current password is stored (direct update ready).'
                    : 'Enter current password to update directly.'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {!getEditMemberCred(editMember.id)?.password && (
                  <div>
                    <label className="block font-medium text-[#172E47] mb-1">
                      Current Password
                    </label>
                    <input
                      type="text"
                      value={editCurrentPassword}
                      onChange={(e) => setEditCurrentPassword(e.target.value)}
                      placeholder="Required to update Firebase Auth"
                      className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47] font-mono"
                    />
                  </div>
                )}
                <div className={getEditMemberCred(editMember.id)?.password ? 'sm:col-span-2' : ''}>
                  <label className="block font-medium text-[#172E47] mb-1">
                    New Password
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <div className="relative flex-1 min-w-[180px]">
                      <input
                        type={showEditPassword ? 'text' : 'password'}
                        value={editNewPassword}
                        onChange={(e) => setEditNewPassword(e.target.value)}
                        placeholder="Min 6 characters (e.g. RP-MEM-001)"
                        className="w-full pl-3 pr-9 py-2 border border-[#D8D1C0] rounded text-[#172E47] font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => setShowEditPassword((p) => !p)}
                        title={showEditPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5C6B7C] hover:text-[#172E47]"
                      >
                        {showEditPassword ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={handleGenerateMemberPassword}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-[#172E47] bg-[#F8F6EF] border border-[#E2DAC6] hover:border-[#B99A55] rounded whitespace-nowrap"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Generate
                    </button>
                    <button
                      type="button"
                      onClick={handleUpdateEditPassword}
                      disabled={updatingPassword || editNewPassword.length < 6}
                      className="px-3 py-2 text-xs font-medium text-white bg-[#8C6D2E] hover:bg-[#7A5E26] rounded whitespace-nowrap disabled:opacity-60"
                    >
                      {updatingPassword ? 'Updating…' : 'Update Password'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-[#EFECE4]">
            <button
              type="button"
              onClick={closeEdit}
              disabled={savingEdit}
              className="px-4 py-2 border border-[#DED8C9] rounded text-[#172E47] disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingEdit}
              className="px-4 py-2 bg-[#172E47] text-white rounded hover:bg-[#1E3A5A] disabled:opacity-60"
            >
              {savingEdit ? 'Saving & Uploading…' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={bulkResetOpen}
        onClose={() => {
          if (!bulkResetRunning) setBulkResetOpen(false);
        }}
        title="Set All Member Passwords (Starting RP-MEM-001)"
        size="md"
      >
        <div className="space-y-4 text-xs text-[#172E47]">
          <p className="text-[#5C6B7C]">
            Assigns sequential passwords starting from{' '}
            <strong className="font-mono text-[#172E47]">RP-MEM-001</strong>,{' '}
            <strong className="font-mono text-[#172E47]">RP-MEM-002</strong>, … (sorted by
            Member ID) in both Firebase Authentication and the stored credential register.
          </p>
          <div className="p-3 bg-[#FAF6ED] border border-[#E2DAC6] rounded text-[#5C6B7C]">
            <p className="font-medium text-[#172E47] mb-1">Important (Firebase Auth):</p>
            <p>
              Because this app uses client-side Firebase Authentication, only members whose{' '}
              <strong>current password is already stored</strong> can be updated directly (
              <strong>
                {
                  fullDb.members.filter(
                    (m) =>
                      Boolean(
                        fullDb.credentials.find((c) => c.memberId === m.id)?.password
                      )
                  ).length
                }
              </strong>{' '}
              of <strong>{fullDb.members.length}</strong> members). Older members without a
              stored password will be skipped — you can update them individually in Edit Member
              by entering their current password.
            </p>
          </div>

          {bulkResetResult && (
            <div className="p-3 bg-[#F8F6EF] border border-[#E2DAC6] rounded space-y-1.5">
              <p className="font-semibold text-[#172E47]">Result</p>
              <p className="text-[#166534]">Updated: {bulkResetResult.updated}</p>
              <p className="text-[#8C6D2E]">
                Skipped (no stored current password): {bulkResetResult.skipped}
              </p>
              {bulkResetResult.failed.length > 0 && (
                <div className="text-[#991B1B] space-y-0.5 pt-1">
                  <p>Failed: {bulkResetResult.failed.length}</p>
                  {bulkResetResult.failed.map((f) => (
                    <p key={f.memberId} className="text-[11px] font-mono">
                      {f.memberId} ({f.name}): {f.reason}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-[#EFECE4]">
            <button
              type="button"
              disabled={bulkResetRunning}
              onClick={() => setBulkResetOpen(false)}
              className="px-4 py-2 border border-[#DED8C9] rounded text-[#172E47] disabled:opacity-60"
            >
              Close
            </button>
            <button
              type="button"
              disabled={bulkResetRunning || fullDb.members.length === 0}
              onClick={handleBulkResetPasswords}
              className="px-4 py-2 bg-[#172E47] text-white rounded hover:bg-[#1E3A5A] disabled:opacity-60"
            >
              {bulkResetRunning ? 'Updating Passwords…' : 'Set All Passwords'}
            </button>
          </div>
        </div>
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
      <PasswordConfirmDialog
        open={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        onConfirm={async (password) => {
          if (!confirmDelete) return { ok: false, error: 'No member selected.' };
          return deleteMember(confirmDelete.id, password);
        }}
        title="Delete Member?"
        description={`This will permanently delete ${confirmDelete?.fullName ?? ''} (${confirmDelete?.id ?? ''}), their login credentials, and all linked deposit accounts (SB, MD, FD, RD). Enter your Admin password to confirm.`}
        confirmLabel="Delete Member"
      />
    </div>
  );
};
