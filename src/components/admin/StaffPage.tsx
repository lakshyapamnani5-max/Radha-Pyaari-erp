import React, { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  UserPlus,
  Search,
  Eye,
  Edit3,
  Power,
  Printer,
  ArrowDownLeft,
  ArrowUpRight,
  Briefcase,
  Users,
  Trash2,
  Download,
  LogIn,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { StaffMember, StaffStatus, TransactionStatus } from '../../types';
import { computeStaffMetrics, formatStaffRoles, getStaffRoles } from '../../services/staffStats';
import { exportToCSV, formatDate, formatDateTime, formatINR, todayISO } from '../../services/format';
import { MemberAvatar, StatusText } from '../common/StatusText';
import { ConfirmDialog, Modal, PasswordConfirmDialog } from '../common/Modal';
import { EmptyState } from '../common/EmptyState';
import { downloadElementAsPDF, PrintableLetterhead, PrintModal, PrintPayload } from '../common/PrintModal';

export const StaffPage: React.FC = () => {
  const { db, registerStaff, updateStaff, toggleStaffStatus, deleteStaff, assignMembersToStaff, loginAsStaff, notify } = useApp();
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [addOpen, setAddOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [addError, setAddError] = useState('');
  const [addForm, setAddForm] = useState({
    fullName: '',
    mobile: '',
    email: '',
    password: '',
    confirmPassword: '',
    staffRole: 'Agent' as 'Staff' | 'Agent' | 'Bank Staff',
    staffRoles: ['Agent'] as ('Staff' | 'Agent' | 'Bank Staff')[],
    allowCollection: true,
    monthlySalary: '0',
    shiftStartTime: db.settings.staffShiftStartTime ?? '10:00',
    shiftEndTime: db.settings.staffShiftEndTime ?? '18:00',
    lateDeductionPerDay: String(db.settings.staffLateDeductionAmount ?? 100),
    lateDeductionPerHour: '0',
    assignedArea: '',
    commissionRate: '2',
    accountOpeningBonus: '50',
    joiningDate: todayISO(),
  });

  const [createdCredentials, setCreatedCredentials] = useState<{
    staff: StaffMember;
    password: string;
  } | null>(null);

  const [viewStaff, setViewStaff] = useState<StaffMember | null>(null);
  const [viewTab, setViewTab] = useState<'accounts' | 'transactions'>('accounts');
  const [editStaff, setEditStaff] = useState<StaffMember | null>(null);
  const [editForm, setEditForm] = useState({
    fullName: '',
    mobile: '',
    staffRole: 'Agent' as 'Staff' | 'Agent' | 'Bank Staff',
    staffRoles: ['Agent'] as ('Staff' | 'Agent' | 'Bank Staff')[],
    allowCollection: true,
    monthlySalary: '0',
    shiftStartTime: db.settings.staffShiftStartTime ?? '10:00',
    shiftEndTime: db.settings.staffShiftEndTime ?? '18:00',
    lateDeductionPerDay: String(db.settings.staffLateDeductionAmount ?? 100),
    lateDeductionPerHour: '0',
    assignedArea: '',
    commissionRate: '2',
    accountOpeningBonus: '50',
  });
  const [confirmToggle, setConfirmToggle] = useState<StaffMember | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<StaffMember | null>(null);
  const [printDoc, setPrintDoc] = useState<PrintPayload | null>(null);
  const [assignStaff, setAssignStaff] = useState<StaffMember | null>(null);
  const [assignSearch, setAssignSearch] = useState('');
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [sheetStaff, setSheetStaff] = useState<StaffMember | null>(null);
  const [sheetDate, setSheetDate] = useState(todayISO());
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const sheetPdfRef = useRef<HTMLDivElement>(null);

  const sheetRows = useMemo(() => {
    if (!sheetStaff) return [];
    const memberById = new Map(db.members.map((m) => [m.id, m]));
    return db.transactions
      .filter((t) => {
        if (t.status !== TransactionStatus.Completed || t.direction !== 'credit') return false;
        if (!t.dateTime.startsWith(sheetDate)) return false;
        return (
          t.processedById === sheetStaff.id ||
          (!t.processedById && t.processedBy === sheetStaff.fullName)
        );
      })
      .map((t) => {
        const mem = memberById.get(t.memberId);
        const isUpi = t.paymentMode === 'GPay / UPI';
        return {
          memberId: t.memberId,
          accountLabel: `${t.accountType} · ${t.accountNumber}`,
          memberName: t.memberName,
          phone: mem?.mobile || '—',
          cashAmount: isUpi ? 0 : t.amount,
          upiAmount: isUpi ? t.amount : 0,
        };
      });
  }, [sheetStaff, sheetDate, db.transactions, db.members]);

  const downloadAgentSheetCSV = () => {
    if (!sheetStaff) return;
    exportToCSV(
      `daily_sheet_${sheetStaff.id}_${sheetDate}.csv`,
      ['Agent', 'Date', 'Member ID', 'Account / Type', 'Member Name', 'Phone', 'Cash Amount', 'UPI / GPay'],
      sheetRows.map((r) => [
        `${sheetStaff.fullName} (${sheetStaff.id})`,
        sheetDate,
        r.memberId,
        r.accountLabel,
        r.memberName,
        r.phone,
        r.cashAmount,
        r.upiAmount,
      ])
    );
  };

  const agentSheetPayload: PrintPayload | null = useMemo(() => {
    if (!sheetStaff) return null;
    const totalCash = sheetRows.reduce((s, r) => s + r.cashAmount, 0);
    const totalUpi = sheetRows.reduce((s, r) => s + r.upiAmount, 0);
    const agentLabel = `${sheetStaff.fullName} (${sheetStaff.id})`;
    return {
      title: 'Agent-Wise Daily Collection Sheet',
      subtitle: `${agentLabel} · ${formatDate(sheetDate)}`,
      fileName: `daily_sheet_${sheetStaff.id}_${sheetDate}.pdf`,
      amountHighlight: {
        label: 'Total Daily Collection',
        value: formatINR(totalCash + totalUpi, true),
      },
      rows: [
        { label: 'Agent Name', value: agentLabel, emphasis: true },
        { label: 'Collection Date', value: formatDate(sheetDate), emphasis: true },
        { label: 'Total Cash Collected', value: formatINR(totalCash, true), mono: true },
        { label: 'Total GPay / UPI Collected', value: formatINR(totalUpi, true), mono: true },
        { label: 'Total Entries', value: String(sheetRows.length), mono: true },
      ],
      table: {
        headers: ['Member ID', 'Account / Type', 'Member Name', 'Phone', 'Cash Amount', 'UPI / GPay'],
        rows: [
          ...sheetRows.map((r) => ({
            cells: [
              r.memberId,
              r.accountLabel,
              r.memberName,
              r.phone,
              r.cashAmount > 0 ? formatINR(r.cashAmount, true) : '—',
              r.upiAmount > 0 ? formatINR(r.upiAmount, true) : '—',
            ],
            rightAlign: [4, 5],
          })),
          {
            cells: [
              'TOTAL',
              '',
              `${sheetRows.length} collections`,
              '',
              formatINR(totalCash, true),
              formatINR(totalUpi, true),
            ],
            rightAlign: [4, 5],
          },
        ],
      },
      onExportCSV: downloadAgentSheetCSV,
    };
  }, [sheetStaff, sheetDate, sheetRows]);

  const downloadAgentSheetPDF = async () => {
    if (!sheetStaff || !sheetPdfRef.current || downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      await downloadElementAsPDF(
        sheetPdfRef.current,
        `daily_sheet_${sheetStaff.id}_${sheetDate}.pdf`
      );
      notify(`Downloaded PDF collection sheet for ${sheetStaff.fullName} (${formatDate(sheetDate)}).`);
      setSheetStaff(null);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const openAgentSheetPDF = () => {
    if (!agentSheetPayload) return;
    setSheetStaff(null);
    setPrintDoc(agentSheetPayload);
  };

  const openAssignModal = (s: StaffMember) => {
    setAssignStaff(s);
    setAssignSearch('');
    setSelectedMemberIds(
      db.members.filter((m) => m.assignedStaffId === s.id).map((m) => m.id)
    );
  };

  const toggleMemberSelection = (memberId: string) => {
    setSelectedMemberIds((prev) =>
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId]
    );
  };

  const handleSaveAssignments = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignStaff) return;
    assignMembersToStaff(assignStaff.id, selectedMemberIds);
    setAssignStaff(null);
  };

  const staffRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return db.staff
      .filter((s) => {
        if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
        if (!q) return true;
        return (
          s.id.toLowerCase().includes(q) ||
          s.fullName.toLowerCase().includes(q) ||
          s.email.toLowerCase().includes(q) ||
          s.mobile.includes(q) ||
          (s.assignedArea ?? '').toLowerCase().includes(q)
        );
      })
      .map((s) => ({
        staff: s,
        metrics: computeStaffMetrics(db, s),
      }));
  }, [db, query, statusFilter]);

  const summary = useMemo(() => {
    const allMetrics = db.staff.map((s) => computeStaffMetrics(db, s));
    return {
      totalStaff: db.staff.length,
      activeStaff: db.staff.filter((s) => s.status === StaffStatus.Active).length,
      totalAccountsOpened: allMetrics.reduce((sum, m) => sum + m.totalAccountsOpened, 0),
      totalCollected: allMetrics.reduce((sum, m) => sum + m.totalCollected, 0),
      totalCommission:
        Math.round(allMetrics.reduce((sum, m) => sum + m.totalCommission, 0) * 100) / 100,
    };
  }, [db]);

  const activeViewMetrics = useMemo(
    () => (viewStaff ? computeStaffMetrics(db, viewStaff) : null),
    [db, viewStaff]
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creating) return;
    setAddError('');

    if (addForm.fullName.trim().length < 2) {
      setAddError('Enter staff full name.');
      return;
    }
    if (!/^\d{10}$/.test(addForm.mobile.trim())) {
      setAddError('Enter a valid 10-digit mobile number.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addForm.email.trim())) {
      setAddError('Enter a valid login email address.');
      return;
    }
    if (addForm.password.length < 6) {
      setAddError('Password must be at least 6 characters.');
      return;
    }
    if (addForm.password !== addForm.confirmPassword) {
      setAddError('Passwords do not match.');
      return;
    }

    setCreating(true);
    try {
      const res = await registerStaff(
        {
          fullName: addForm.fullName.trim(),
          mobile: addForm.mobile.trim(),
          email: addForm.email.trim().toLowerCase(),
          staffRole: addForm.staffRoles[0] ?? addForm.staffRole,
          staffRoles: addForm.staffRoles.length > 0 ? addForm.staffRoles : ['Agent'],
          allowCollection: addForm.allowCollection,
          monthlySalary: Math.max(0, Number(addForm.monthlySalary) || 0),
          shiftStartTime: addForm.shiftStartTime || undefined,
          shiftEndTime: addForm.shiftEndTime || undefined,
          lateDeductionPerDay: Math.max(0, Number(addForm.lateDeductionPerDay) || 0),
          lateDeductionPerHour: Math.max(0, Number(addForm.lateDeductionPerHour) || 0),
          assignedArea: addForm.assignedArea.trim() || undefined,
          commissionRate: Math.max(0, Number(addForm.commissionRate) || 0),
          accountOpeningBonus: Math.max(0, Number(addForm.accountOpeningBonus) || 0),
          joiningDate: addForm.joiningDate,
          status: StaffStatus.Active,
        },
        addForm.password
      );
      if (!res.ok || !res.staff) {
        setAddError(res.error || 'Could not provision staff account.');
        return;
      }

      setCreatedCredentials({ staff: res.staff, password: addForm.password });
      setAddOpen(false);
      setAddForm({
        fullName: '',
        mobile: '',
        email: '',
        password: '',
        confirmPassword: '',
        staffRole: 'Agent',
        staffRoles: ['Agent'],
        allowCollection: true,
        monthlySalary: '0',
        shiftStartTime: db.settings.staffShiftStartTime ?? '10:00',
        shiftEndTime: db.settings.staffShiftEndTime ?? '18:00',
        lateDeductionPerDay: String(db.settings.staffLateDeductionAmount ?? 100),
        lateDeductionPerHour: '0',
        assignedArea: '',
        commissionRate: '2',
        accountOpeningBonus: '50',
        joiningDate: todayISO(),
      });
      notify(`Staff account ${res.staff.id} created in Firebase Auth & Realtime DB.`);
    } finally {
      setCreating(false);
    }
  };

  const openEdit = (s: StaffMember) => {
    setEditStaff(s);
    setEditForm({
      fullName: s.fullName,
      mobile: s.mobile,
      staffRole: s.staffRole ?? 'Agent',
      staffRoles: getStaffRoles(s),
      allowCollection:
        s.allowCollection !== undefined
          ? s.allowCollection
          : getStaffRoles(s).some((r) => r === 'Agent' || r === 'Staff'),
      monthlySalary: String(s.monthlySalary ?? 0),
      shiftStartTime: s.shiftStartTime || db.settings.staffShiftStartTime || '10:00',
      shiftEndTime: s.shiftEndTime || db.settings.staffShiftEndTime || '18:00',
      lateDeductionPerDay: String(
        s.lateDeductionPerDay !== undefined
          ? s.lateDeductionPerDay
          : db.settings.staffLateDeductionAmount ?? 100
      ),
      lateDeductionPerHour: String(s.lateDeductionPerHour ?? 0),
      assignedArea: s.assignedArea ?? '',
      commissionRate: String(s.commissionRate ?? 0),
      accountOpeningBonus: String(s.accountOpeningBonus ?? 0),
    });
  };

  const handleEditSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editStaff) return;
    if (!/^\d{10}$/.test(editForm.mobile.trim())) {
      notify('Enter a valid 10-digit mobile number.', 'error');
      return;
    }
    updateStaff(editStaff.id, {
      fullName: editForm.fullName.trim(),
      mobile: editForm.mobile.trim(),
      staffRole: editForm.staffRoles[0] ?? editForm.staffRole,
      staffRoles: editForm.staffRoles.length > 0 ? editForm.staffRoles : ['Agent'],
      allowCollection: editForm.allowCollection,
      monthlySalary: Math.max(0, Number(editForm.monthlySalary) || 0),
      shiftStartTime: editForm.shiftStartTime || undefined,
      shiftEndTime: editForm.shiftEndTime || undefined,
      lateDeductionPerDay: Math.max(0, Number(editForm.lateDeductionPerDay) || 0),
      lateDeductionPerHour: Math.max(0, Number(editForm.lateDeductionPerHour) || 0),
      assignedArea: editForm.assignedArea.trim() || undefined,
      commissionRate: Math.max(0, Number(editForm.commissionRate) || 0),
      accountOpeningBonus: Math.max(0, Number(editForm.accountOpeningBonus) || 0),
    });
    setEditStaff(null);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif-heading text-xl font-semibold text-[#172E47]">
            Field Staff & Collection Agents
          </h2>
          <p className="text-xs text-[#5C6B7C] mt-0.5">
            Provision staff accounts, monitor accounts opened by each agent, collections, and
            commissions
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setAddError('');
            setAddOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#172E47] hover:bg-[#1E3A5A] rounded transition-colors whitespace-nowrap shrink-0"
        >
          <UserPlus className="w-3.5 h-3.5" />
          Provision Staff Account
        </button>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="bg-white border border-[#E2DAC6] rounded-md p-4">
          <p className="text-xs text-[#5C6B7C]">Total Staff</p>
          <p className="font-serif-heading text-xl font-semibold text-[#172E47] mt-1 tabular-nums">
            {summary.totalStaff}
          </p>
          <p className="text-[11px] text-[#8C6D2E] mt-0.5">{summary.activeStaff} active</p>
        </div>
        <div className="bg-white border border-[#E2DAC6] rounded-md p-4">
          <p className="text-xs text-[#5C6B7C]">Active Agents</p>
          <p className="font-serif-heading text-xl font-semibold text-[#172E47] mt-1 tabular-nums">
            {summary.activeStaff}
          </p>
          <p className="text-[11px] text-[#5C6B7C] mt-0.5">Login enabled</p>
        </div>
        <div className="bg-white border border-[#E2DAC6] rounded-md p-4">
          <p className="text-xs text-[#5C6B7C]">Accounts Opened</p>
          <p className="font-serif-heading text-xl font-semibold text-[#172E47] mt-1 tabular-nums">
            {summary.totalAccountsOpened}
          </p>
          <p className="text-[11px] text-[#8C6D2E] mt-0.5">SB · MD · RD · FD</p>
        </div>
        <div className="bg-white border border-[#E2DAC6] rounded-md p-4">
          <p className="text-xs text-[#5C6B7C]">Total Collected</p>
          <p className="font-serif-heading text-xl font-semibold text-[#166534] mt-1 tabular-nums truncate">
            {formatINR(summary.totalCollected)}
          </p>
          <p className="text-[11px] text-[#5C6B7C] mt-0.5">Completed credits</p>
        </div>
        <div className="bg-white border border-[#E2DAC6] rounded-md p-4 col-span-2 lg:col-span-1">
          <p className="text-xs text-[#5C6B7C]">Total Commission</p>
          <p className="font-serif-heading text-xl font-semibold text-[#8C6D2E] mt-1 tabular-nums truncate">
            {formatINR(summary.totalCommission)}
          </p>
          <p className="text-[11px] text-[#5C6B7C] mt-0.5">Collection + bonus</p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#E2DAC6] rounded-md p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative sm:col-span-2">
          <Search className="w-4 h-4 text-[#5C6B7C] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search staff name, ID, email, mobile, or area…"
            className="w-full pl-9 pr-3 py-2 text-xs bg-[#F8F6EF]/50 border border-[#D8D1C0] rounded text-[#172E47] focus:outline-none focus:border-[#172E47]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-xs bg-white border border-[#D8D1C0] rounded text-[#172E47]"
        >
          <option value="ALL">All Statuses</option>
          <option value={StaffStatus.Active}>Active</option>
          <option value={StaffStatus.Inactive}>Inactive</option>
        </select>
      </div>

      {/* Staff Directory Table */}
      {staffRows.length === 0 ? (
        <EmptyState
          title={
            db.staff.length === 0 ? 'No staff accounts provisioned yet' : 'No staff match your filter'
          }
          description={
            db.staff.length === 0
              ? 'Create a commission-based field staff account so agents can open customer accounts and collect daily deposits.'
              : 'Try clearing your search criteria.'
          }
          actionLabel="Provision Staff Account"
          onAction={() => {
            setAddError('');
            setAddOpen(true);
          }}
        />
      ) : (
        <div className="bg-white border border-[#E2DAC6] rounded-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8F6EF]/80 border-b border-[#E2DAC6] text-[11px] font-semibold text-[#5C6B7C]">
                  <th className="px-4 py-2.5">Staff ID</th>
                  <th className="px-4 py-2.5">Agent</th>
                  <th className="px-4 py-2.5">Contact</th>
                  <th className="px-4 py-2.5">Accounts Opened</th>
                  <th className="px-4 py-2.5">Rate / Bonus</th>
                  <th className="px-4 py-2.5 text-right">Collected</th>
                  <th className="px-4 py-2.5 text-right">Commission</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4] text-xs">
                {staffRows.map(({ staff: s, metrics }) => (
                  <tr key={s.id} className="hover:bg-[#F8F6EF]/50 transition-colors">
                    <td className="px-4 py-2.5 font-mono text-[#172E47] whitespace-nowrap">
                      {s.id}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-2.5">
                        <MemberAvatar name={s.fullName} color={s.avatarColor} size="sm" />
                        <div>
                          <p className="font-medium text-[#172E47]">{s.fullName}</p>
                          <p className="text-[11px] text-[#5C6B7C]">
                            {formatStaffRoles(s)} · {s.assignedArea || 'All Areas'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <p className="text-[#172E47] font-mono text-[11px]">{s.email}</p>
                      <p className="text-[11px] text-[#5C6B7C] font-mono">{s.mobile}</p>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <p className="font-semibold text-[#172E47] tabular-nums">
                        {metrics.totalAccountsOpened} accounts ·{' '}
                        <span className="text-[#8C6D2E]">
                          {db.members.filter((m) => m.assignedStaffId === s.id).length} members
                        </span>
                      </p>
                      <p className="text-[10.5px] text-[#5C6B7C] tabular-nums">
                        SB {metrics.sbOpened} · MD {metrics.mdOpened} · RD {metrics.rdOpened} · FD{' '}
                        {metrics.fdOpened}
                      </p>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap tabular-nums text-[#5C6B7C]">
                      <span className="text-[#172E47] font-medium">{s.commissionRate}%</span> /{' '}
                      {formatINR(s.accountOpeningBonus)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-[#166534] tabular-nums whitespace-nowrap">
                      {formatINR(metrics.totalCollected)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-[#8C6D2E] tabular-nums whitespace-nowrap">
                      {formatINR(metrics.totalCommission)}
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusText status={s.status} />
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            const res = loginAsStaff(s.id);
                            if (res.ok) navigate('/staff', { replace: true });
                            else notify(res.error || 'Could not switch to staff.', 'error');
                          }}
                          title="Login as this staff / agent"
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#166534] bg-[#F0FDF4] hover:bg-[#DCFCE7] rounded"
                        >
                          <LogIn className="w-3 h-3" />
                          Login
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSheetStaff(s);
                            setSheetDate(todayISO());
                          }}
                          title="Download daily collection sheet"
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#172E47] hover:bg-[#F8F6EF] rounded"
                        >
                          <Download className="w-3.5 h-3.5 text-[#B99A55]" />
                          Sheet
                        </button>
                        <button
                          type="button"
                          onClick={() => openAssignModal(s)}
                          title="Assign customers to agent"
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#8C6D2E] hover:text-[#172E47] hover:bg-[#F8F6EF] rounded"
                        >
                          <Users className="w-3.5 h-3.5" />
                          Assign
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setViewStaff(s);
                            setViewTab('accounts');
                          }}
                          title="View accounts & transactions"
                          className="p-1.5 text-[#5C6B7C] hover:text-[#172E47] hover:bg-[#F8F6EF] rounded"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(s)}
                          title="Edit staff"
                          className="p-1.5 text-[#5C6B7C] hover:text-[#172E47] hover:bg-[#F8F6EF] rounded"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmToggle(s)}
                          title={s.status === StaffStatus.Active ? 'Deactivate' : 'Reactivate'}
                          className={`p-1.5 rounded hover:bg-[#F8F6EF] ${
                            s.status === StaffStatus.Active ? 'text-[#991B1B]' : 'text-[#166534]'
                          }`}
                        >
                          <Power className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(s)}
                          title="Delete staff"
                          className="p-1.5 text-[#991B1B] hover:bg-[#FEF2F2] rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Provision Staff Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Provision Field Staff Account"
        subtitle="Creates login in Firebase Authentication and saves agent profile to Realtime DB"
        size="md"
      >
        <form onSubmit={handleCreate} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={addForm.fullName}
                onChange={(e) => setAddForm((p) => ({ ...p, fullName: e.target.value }))}
                placeholder="e.g. Amit Verma"
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Mobile Number *</label>
              <input
                type="tel"
                maxLength={10}
                required
                value={addForm.mobile}
                onChange={(e) => setAddForm((p) => ({ ...p, mobile: e.target.value }))}
                placeholder="10-digit mobile"
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47] font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Login Email *</label>
              <input
                type="email"
                required
                value={addForm.email}
                onChange={(e) => setAddForm((p) => ({ ...p, email: e.target.value }))}
                placeholder="staff@radhapyaari.com"
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium text-[#172E47] mb-1.5">
                Roles (select one or multiple) *
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(
                  [
                    ['Agent', 'Field Agent'],
                    ['Staff', 'Office Staff'],
                    ['Bank Staff', 'Bank Staff (QR)'],
                  ] as ['Staff' | 'Agent' | 'Bank Staff', string][]
                ).map(([roleKey, roleLabel]) => {
                  const checked = addForm.staffRoles.includes(roleKey);
                  return (
                    <label
                      key={roleKey}
                      className={`flex items-center gap-2 px-3 py-2 border rounded cursor-pointer transition-colors ${
                        checked
                          ? 'bg-[#FAF6ED] border-[#B99A55] text-[#172E47] font-medium'
                          : 'bg-white border-[#D8D1C0] text-[#5C6B7C]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          const next = checked
                            ? addForm.staffRoles.filter((r) => r !== roleKey)
                            : [...addForm.staffRoles, roleKey];
                          const ensured = next.length > 0 ? next : [roleKey];
                          setAddForm((p) => ({
                            ...p,
                            staffRoles: ensured,
                            staffRole: ensured[0],
                            allowCollection: ensured.some(
                              (r) => r === 'Agent' || r === 'Staff'
                            ),
                          }));
                        }}
                      />
                      <span>{roleLabel}</span>
                    </label>
                  );
                })}
              </div>
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">
                Monthly Salary (₹)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={addForm.monthlySalary}
                onChange={(e) =>
                  setAddForm((p) => ({ ...p, monthlySalary: e.target.value }))
                }
                placeholder="e.g. 15000"
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47] font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Check-In Time</label>
              <input
                type="time"
                value={addForm.shiftStartTime}
                onChange={(e) =>
                  setAddForm((p) => ({ ...p, shiftStartTime: e.target.value }))
                }
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47] font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Check-Out Time</label>
              <input
                type="time"
                value={addForm.shiftEndTime}
                onChange={(e) =>
                  setAddForm((p) => ({ ...p, shiftEndTime: e.target.value }))
                }
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47] font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">
                Late Deduction / Day (₹)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={addForm.lateDeductionPerDay}
                onChange={(e) =>
                  setAddForm((p) => ({ ...p, lateDeductionPerDay: e.target.value }))
                }
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47] font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">
                Late Deduction / Hour (₹)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={addForm.lateDeductionPerHour}
                onChange={(e) =>
                  setAddForm((p) => ({ ...p, lateDeductionPerHour: e.target.value }))
                }
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47] font-mono"
              />
            </div>
            <div className="sm:col-span-2 flex items-center gap-2 px-3 py-2 bg-[#F8F6EF] border border-[#E2DAC6] rounded">
              <input
                id="add-staff-allow-collection"
                type="checkbox"
                checked={addForm.allowCollection}
                onChange={(e) =>
                  setAddForm((p) => ({ ...p, allowCollection: e.target.checked }))
                }
              />
              <label htmlFor="add-staff-allow-collection" className="text-[#172E47]">
                Allow money collection &amp; member/account tabs (disable for attendance-only staff)
              </label>
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Assigned Area</label>
              <input
                type="text"
                value={addForm.assignedArea}
                onChange={(e) => setAddForm((p) => ({ ...p, assignedArea: e.target.value }))}
                placeholder="e.g. Sector 4 / Market Ward"
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">
                Collection Commission (%)
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="50"
                value={addForm.commissionRate}
                onChange={(e) => setAddForm((p) => ({ ...p, commissionRate: e.target.value }))}
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47] font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">
                Per-Account Opening Bonus (₹)
              </label>
              <input
                type="number"
                min="0"
                value={addForm.accountOpeningBonus}
                onChange={(e) =>
                  setAddForm((p) => ({ ...p, accountOpeningBonus: e.target.value }))
                }
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47] font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Initial Password *</label>
              <input
                type="password"
                required
                value={addForm.password}
                onChange={(e) => setAddForm((p) => ({ ...p, password: e.target.value }))}
                placeholder="Min 6 characters"
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Confirm Password *</label>
              <input
                type="password"
                required
                value={addForm.confirmPassword}
                onChange={(e) => setAddForm((p) => ({ ...p, confirmPassword: e.target.value }))}
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Joining Date</label>
              <input
                type="date"
                value={addForm.joiningDate}
                onChange={(e) => setAddForm((p) => ({ ...p, joiningDate: e.target.value }))}
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>
          </div>

          {addError && (
            <div className="p-2.5 bg-[#FEF2F2] border border-[#DC2626]/30 rounded text-xs text-[#991B1B]">
              {addError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-[#EFECE4]">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              disabled={creating}
              className="px-4 py-2 border border-[#DED8C9] rounded text-[#172E47]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="px-4 py-2 bg-[#172E47] text-white font-medium rounded hover:bg-[#1E3A5A] disabled:opacity-60"
            >
              {creating ? 'Provisioning…' : 'Create Staff Account'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Created Credentials Confirmation */}
      <Modal
        open={!!createdCredentials}
        onClose={() => setCreatedCredentials(null)}
        title="Staff Account Provisioned"
        subtitle="Share these login credentials securely with the agent"
        size="sm"
      >
        {createdCredentials && (
          <div className="space-y-3 text-xs">
            <div className="p-3.5 bg-[#F8F6EF] border border-[#E2DAC6] rounded space-y-2">
              <div className="flex items-center gap-2 text-[#172E47] font-semibold">
                <Briefcase className="w-4 h-4 text-[#B99A55]" />
                <span>{createdCredentials.staff.fullName}</span>
              </div>
              <p>
                <span className="text-[#5C6B7C]">Staff ID:</span>{' '}
                <span className="font-mono font-semibold">{createdCredentials.staff.id}</span>
              </p>
              <p>
                <span className="text-[#5C6B7C]">Login Email:</span>{' '}
                <span className="font-mono font-semibold break-all">
                  {createdCredentials.staff.email}
                </span>
              </p>
              <p>
                <span className="text-[#5C6B7C]">Password:</span>{' '}
                <span className="font-mono font-semibold text-[#8C6D2E]">
                  {createdCredentials.password}
                </span>
              </p>
              <p>
                <span className="text-[#5C6B7C]">Commission:</span>{' '}
                {createdCredentials.staff.commissionRate}% on collections ·{' '}
                {formatINR(createdCredentials.staff.accountOpeningBonus)} per account opened
              </p>
            </div>
            <p className="text-[11px] text-[#5C6B7C]">
              The agent can now sign in under the <strong>Staff</strong> tab on the login page.
            </p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setCreatedCredentials(null)}
                className="px-4 py-2 bg-[#172E47] text-white rounded"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* View Staff Performance, Accounts Opened & Transactions */}
      <Modal
        open={!!viewStaff}
        onClose={() => setViewStaff(null)}
        title={viewStaff ? `${viewStaff.fullName} (${viewStaff.id})` : 'Staff Details'}
        subtitle={
          viewStaff
            ? `${viewStaff.email} · ${viewStaff.assignedArea || 'All Areas'} · Joined ${formatDate(
                viewStaff.joiningDate
              )}`
            : ''
        }
        size="xl"
      >
        {viewStaff && activeViewMetrics && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 bg-[#F8F6EF] border border-[#E2DAC6] rounded">
                <p className="text-[11px] text-[#5C6B7C]">Accounts Opened</p>
                <p className="text-base font-semibold text-[#172E47] mt-0.5 tabular-nums">
                  {activeViewMetrics.totalAccountsOpened}
                </p>
                <p className="text-[10.5px] text-[#5C6B7C]">
                  SB {activeViewMetrics.sbOpened} · MD {activeViewMetrics.mdOpened} · RD{' '}
                  {activeViewMetrics.rdOpened} · FD {activeViewMetrics.fdOpened}
                </p>
              </div>
              <div className="p-3 bg-[#F8F6EF] border border-[#E2DAC6] rounded">
                <p className="text-[11px] text-[#5C6B7C]">Members Added</p>
                <p className="text-base font-semibold text-[#172E47] mt-0.5 tabular-nums">
                  {activeViewMetrics.membersRegistered}
                </p>
                <p className="text-[10.5px] text-[#5C6B7C]">New registrations</p>
              </div>
              <div className="p-3 bg-[#F8F6EF] border border-[#E2DAC6] rounded">
                <p className="text-[11px] text-[#5C6B7C]">Total Collected</p>
                <p className="text-base font-semibold text-[#166534] mt-0.5 tabular-nums">
                  {formatINR(activeViewMetrics.totalCollected)}
                </p>
                <p className="text-[10.5px] text-[#5C6B7C]">
                  Today: {formatINR(activeViewMetrics.todayCollected)}
                </p>
              </div>
              <div className="p-3 bg-[#F8F6EF] border border-[#E2DAC6] rounded">
                <p className="text-[11px] text-[#5C6B7C]">Commission Earned</p>
                <p className="text-base font-semibold text-[#8C6D2E] mt-0.5 tabular-nums">
                  {formatINR(activeViewMetrics.totalCommission)}
                </p>
                <p className="text-[10.5px] text-[#5C6B7C]">
                  {formatINR(activeViewMetrics.collectionCommission)} +{' '}
                  {formatINR(activeViewMetrics.openingBonusEarned)} bonus
                </p>
              </div>
            </div>

            {/* Sub-tabs */}
            <div className="flex items-center gap-2 border-b border-[#E2DAC6]">
              <button
                type="button"
                onClick={() => setViewTab('accounts')}
                className={`px-3.5 py-2 text-xs font-medium border-b-2 transition-colors ${
                  viewTab === 'accounts'
                    ? 'border-[#172E47] text-[#172E47]'
                    : 'border-transparent text-[#5C6B7C] hover:text-[#172E47]'
                }`}
              >
                Accounts Opened ({activeViewMetrics.totalAccountsOpened})
              </button>
              <button
                type="button"
                onClick={() => setViewTab('transactions')}
                className={`px-3.5 py-2 text-xs font-medium border-b-2 transition-colors ${
                  viewTab === 'transactions'
                    ? 'border-[#172E47] text-[#172E47]'
                    : 'border-transparent text-[#5C6B7C] hover:text-[#172E47]'
                }`}
              >
                Transactions & Collections ({activeViewMetrics.transactions.length})
              </button>
            </div>

            {viewTab === 'accounts' ? (
              activeViewMetrics.openedAccounts.length === 0 ? (
                <p className="py-8 text-center text-[#5C6B7C]">
                  No accounts opened by this staff member yet.
                </p>
              ) : (
                <div className="overflow-x-auto border border-[#E2DAC6] rounded">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#F8F6EF]/80 border-b border-[#E2DAC6] text-[11px] font-semibold text-[#5C6B7C]">
                        <th className="px-3 py-2">Account</th>
                        <th className="px-3 py-2">Type</th>
                        <th className="px-3 py-2">Member</th>
                        <th className="px-3 py-2">Opened On</th>
                        <th className="px-3 py-2">Status</th>
                        <th className="px-3 py-2 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFECE4]">
                      {activeViewMetrics.openedAccounts.map((row) => (
                        <tr key={`${row.kind}-${row.accountNumber}`}>
                          <td className="px-3 py-2 font-mono text-[#172E47]">
                            {row.accountNumber}
                          </td>
                          <td className="px-3 py-2 font-medium text-[#8C6D2E]">{row.kind}</td>
                          <td className="px-3 py-2 text-[#172E47]">
                            {row.memberName}{' '}
                            <span className="font-mono text-[10.5px] text-[#5C6B7C]">
                              ({row.memberId})
                            </span>
                          </td>
                          <td className="px-3 py-2 text-[#5C6B7C]">
                            {formatDate(row.openingDate)}
                          </td>
                          <td className="px-3 py-2">
                            <StatusText status={row.status} />
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-semibold text-[#172E47] tabular-nums">
                            {formatINR(row.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : activeViewMetrics.transactions.length === 0 ? (
              <p className="py-8 text-center text-[#5C6B7C]">
                No transactions or collections recorded by this staff member yet.
              </p>
            ) : (
              <div className="overflow-x-auto border border-[#E2DAC6] rounded">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F8F6EF]/80 border-b border-[#E2DAC6] text-[11px] font-semibold text-[#5C6B7C]">
                      <th className="px-3 py-2">Ref ID</th>
                      <th className="px-3 py-2">Customer</th>
                      <th className="px-3 py-2">Account</th>
                      <th className="px-3 py-2">Type</th>
                      <th className="px-3 py-2">Date & Time</th>
                      <th className="px-3 py-2 text-right">Amount</th>
                      <th className="px-3 py-2 text-right">Comm.</th>
                      <th className="px-3 py-2 text-right">Receipt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE4]">
                    {activeViewMetrics.transactions.map((t) => (
                      <tr key={t.id}>
                        <td className="px-3 py-2 font-mono text-[#172E47] whitespace-nowrap">
                          {t.referenceNo}
                        </td>
                        <td className="px-3 py-2 text-[#172E47] whitespace-nowrap">
                          {t.memberName}
                        </td>
                        <td className="px-3 py-2 font-mono text-[#5C6B7C] whitespace-nowrap">
                          {t.accountNumber}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1">
                            {t.direction === 'credit' ? (
                              <ArrowDownLeft className="w-3 h-3 text-[#166534]" />
                            ) : (
                              <ArrowUpRight className="w-3 h-3 text-[#991B1B]" />
                            )}
                            {t.type}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-[#5C6B7C] whitespace-nowrap tabular-nums">
                          {formatDateTime(t.dateTime)}
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                            t.direction === 'credit' ? 'text-[#166534]' : 'text-[#991B1B]'
                          }`}
                        >
                          {t.direction === 'credit' ? '+' : '−'}
                          {formatINR(t.amount)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-[#8C6D2E] tabular-nums whitespace-nowrap">
                          {t.commissionEarned ? formatINR(t.commissionEarned) : '—'}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setPrintDoc({
                                title: 'Collection Receipt',
                                referenceNo: t.referenceNo,
                                issuedAt: t.dateTime,
                                amountHighlight: {
                                  label: `${t.type} (${t.direction === 'credit' ? 'Credit' : 'Debit'})`,
                                  value: formatINR(t.amount),
                                },
                                rows: [
                                  { label: 'Reference No', value: t.referenceNo, mono: true },
                                  { label: 'Customer', value: `${t.memberName} (${t.memberId})` },
                                  { label: 'Account', value: `${t.accountNumber} (${t.accountType})`, mono: true },
                                  { label: 'Collected By', value: `${t.processedBy} (${t.processedById ?? ''})` },
                                  { label: 'Remarks', value: t.remarks ?? '—' },
                                ],
                              })
                            }
                            className="p-1 text-[#8C6D2E] hover:bg-[#F8F6EF] rounded"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Edit Staff Modal */}
      <Modal
        open={!!editStaff}
        onClose={() => setEditStaff(null)}
        title={`Edit Staff · ${editStaff?.id ?? ''}`}
        size="sm"
      >
        <form onSubmit={handleEditSave} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-medium text-[#172E47] mb-1">Full Name</label>
            <input
              type="text"
              required
              value={editForm.fullName}
              onChange={(e) => setEditForm((p) => ({ ...p, fullName: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
            />
          </div>
          <div>
            <label className="block font-medium text-[#172E47] mb-1">Mobile Number</label>
            <input
              type="tel"
              maxLength={10}
              required
              value={editForm.mobile}
              onChange={(e) => setEditForm((p) => ({ ...p, mobile: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47] font-mono"
            />
          </div>
          <div>
            <label className="block font-medium text-[#172E47] mb-1.5">
              Roles (select one or multiple)
            </label>
            <div className="space-y-1.5">
              {(
                [
                  ['Agent', 'Field Agent'],
                  ['Staff', 'Office Staff'],
                  ['Bank Staff', 'Bank Staff (QR Attendance)'],
                ] as ['Staff' | 'Agent' | 'Bank Staff', string][]
              ).map(([roleKey, roleLabel]) => {
                const checked = editForm.staffRoles.includes(roleKey);
                return (
                  <label
                    key={roleKey}
                    className={`flex items-center gap-2 px-3 py-1.5 border rounded cursor-pointer ${
                      checked
                        ? 'bg-[#FAF6ED] border-[#B99A55] text-[#172E47] font-medium'
                        : 'bg-white border-[#D8D1C0] text-[#5C6B7C]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        const next = checked
                          ? editForm.staffRoles.filter((r) => r !== roleKey)
                          : [...editForm.staffRoles, roleKey];
                        const ensured = next.length > 0 ? next : [roleKey];
                        setEditForm((p) => ({
                          ...p,
                          staffRoles: ensured,
                          staffRole: ensured[0],
                          allowCollection: ensured.some(
                            (r) => r === 'Agent' || r === 'Staff'
                          ),
                        }));
                      }}
                    />
                    <span>{roleLabel}</span>
                  </label>
                );
              })}
            </div>
          </div>
          <div>
            <label className="block font-medium text-[#172E47] mb-1">Monthly Salary (₹)</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={editForm.monthlySalary}
              onChange={(e) => setEditForm((p) => ({ ...p, monthlySalary: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47] font-mono"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Check-In Time</label>
              <input
                type="time"
                value={editForm.shiftStartTime}
                onChange={(e) => setEditForm((p) => ({ ...p, shiftStartTime: e.target.value }))}
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47] font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Check-Out Time</label>
              <input
                type="time"
                value={editForm.shiftEndTime}
                onChange={(e) => setEditForm((p) => ({ ...p, shiftEndTime: e.target.value }))}
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47] font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Deduction / Day (₹)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={editForm.lateDeductionPerDay}
                onChange={(e) =>
                  setEditForm((p) => ({ ...p, lateDeductionPerDay: e.target.value }))
                }
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47] font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Deduction / Hour (₹)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={editForm.lateDeductionPerHour}
                onChange={(e) =>
                  setEditForm((p) => ({ ...p, lateDeductionPerHour: e.target.value }))
                }
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47] font-mono"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 px-3 py-2 bg-[#F8F6EF] border border-[#E2DAC6] rounded text-[#172E47]">
            <input
              type="checkbox"
              checked={editForm.allowCollection}
              onChange={(e) =>
                setEditForm((p) => ({ ...p, allowCollection: e.target.checked }))
              }
            />
            <span>Allow money collection &amp; member/account tabs</span>
          </label>
          <div>
            <label className="block font-medium text-[#172E47] mb-1">Assigned Area</label>
            <input
              type="text"
              value={editForm.assignedArea}
              onChange={(e) => setEditForm((p) => ({ ...p, assignedArea: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Commission (%)</label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="50"
                value={editForm.commissionRate}
                onChange={(e) => setEditForm((p) => ({ ...p, commissionRate: e.target.value }))}
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47] font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Opening Bonus (₹)</label>
              <input
                type="number"
                min="0"
                value={editForm.accountOpeningBonus}
                onChange={(e) =>
                  setEditForm((p) => ({ ...p, accountOpeningBonus: e.target.value }))
                }
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47] font-mono"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#EFECE4]">
            <button
              type="button"
              onClick={() => setEditStaff(null)}
              className="px-4 py-2 border border-[#DED8C9] rounded text-[#172E47]"
            >
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 bg-[#172E47] text-white rounded">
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
          toggleStaffStatus(confirmToggle.id);
          notify(
            `${confirmToggle.fullName} marked ${
              confirmToggle.status === StaffStatus.Active ? 'Inactive' : 'Active'
            }.`,
            'info'
          );
        }}
        title={
          confirmToggle?.status === StaffStatus.Active
            ? 'Deactivate Staff Account?'
            : 'Reactivate Staff Account?'
        }
        description={
          confirmToggle?.status === StaffStatus.Active
            ? `${confirmToggle.fullName} (${confirmToggle.id}) will not be able to sign in until reactivated.`
            : `Restore Staff Portal login access for ${confirmToggle?.fullName}.`
        }
        confirmLabel={confirmToggle?.status === StaffStatus.Active ? 'Deactivate' : 'Reactivate'}
        destructive={confirmToggle?.status === StaffStatus.Active}
      />

      {/* Assign Members Modal */}
      <Modal
        open={!!assignStaff}
        onClose={() => setAssignStaff(null)}
        title={`Assign Members · ${assignStaff?.fullName ?? ''}`}
        subtitle={`Agent ${assignStaff?.id ?? ''} will only see and manage members assigned here`}
        size="md"
      >
        {assignStaff && (
          <form onSubmit={handleSaveAssignments} className="space-y-4 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-[#5C6B7C] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={assignSearch}
                  onChange={(e) => setAssignSearch(e.target.value)}
                  placeholder="Search member name, ID, or mobile…"
                  className="w-full pl-8 pr-3 py-2 bg-[#F8F6EF]/50 border border-[#D8D1C0] rounded text-[#172E47]"
                />
              </div>
              <span className="text-[11px] font-medium text-[#8C6D2E] whitespace-nowrap">
                {selectedMemberIds.length} selected
              </span>
            </div>

            <div className="max-h-72 overflow-y-auto border border-[#E2DAC6] rounded divide-y divide-[#EFECE4]">
              {db.members.length === 0 ? (
                <p className="p-4 text-center text-[#5C6B7C]">No registered members yet.</p>
              ) : (
                db.members
                  .filter((m) => {
                    const q = assignSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      m.fullName.toLowerCase().includes(q) ||
                      m.id.toLowerCase().includes(q) ||
                      m.mobile.includes(q)
                    );
                  })
                  .map((m) => {
                    const checked = selectedMemberIds.includes(m.id);
                    const otherStaff =
                      m.assignedStaffId && m.assignedStaffId !== assignStaff.id
                        ? m.assignedStaffName || m.assignedStaffId
                        : null;
                    return (
                      <label
                        key={m.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-[#F8F6EF]/60 cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleMemberSelection(m.id)}
                            className="rounded border-[#D8D1C0] text-[#172E47]"
                          />
                          <div className="min-w-0">
                            <p className="font-medium text-[#172E47] truncate">{m.fullName}</p>
                            <p className="text-[11px] font-mono text-[#5C6B7C]">
                              {m.id} · {m.mobile}
                            </p>
                          </div>
                        </div>
                        {otherStaff && (
                          <span className="text-[10.5px] px-2 py-0.5 rounded bg-[#EFE7D3] text-[#8C6D2E] shrink-0">
                            Currently: {otherStaff}
                          </span>
                        )}
                      </label>
                    );
                  })
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#EFECE4]">
              <button
                type="button"
                onClick={() => setAssignStaff(null)}
                className="px-4 py-2 border border-[#DED8C9] rounded text-[#172E47]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-[#172E47] hover:bg-[#1E3A5A] text-white font-medium rounded"
              >
                Save Assigned Members
              </button>
            </div>
          </form>
        )}
      </Modal>

      <PasswordConfirmDialog
        open={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        onConfirm={async (password) => {
          if (!confirmDelete) return { ok: false, error: 'No staff selected.' };
          return deleteStaff(confirmDelete.id, password);
        }}
        title="Delete Staff Account?"
        description={`This will permanently delete ${confirmDelete?.fullName ?? ''} (${confirmDelete?.id ?? ''}) and unassign their members. Enter your Admin password to confirm.`}
        confirmLabel="Delete Staff"
      />

      {/* Download Daily Collection Sheet Modal */}
      <Modal
        open={!!sheetStaff}
        onClose={() => setSheetStaff(null)}
        title={`Download Collection Sheet · ${sheetStaff?.fullName ?? ''}`}
        subtitle={`Agent ${sheetStaff?.id ?? ''} · Select date (defaults to today)`}
        size="sm"
      >
        {sheetStaff && (
          <div className="space-y-4 text-xs">
            <div>
              <label className="block font-medium text-[#172E47] mb-1">
                Collection Date
              </label>
              <input
                type="date"
                value={sheetDate}
                onChange={(e) => setSheetDate(e.target.value)}
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>

            <div className="p-3 bg-[#F8F6EF] border border-[#E2DAC6] rounded flex items-center justify-between">
              <span className="text-[#5C6B7C]">Collections on {formatDate(sheetDate)}</span>
              <span className="font-mono font-semibold text-[#172E47]">
                {sheetRows.length} entries
              </span>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-[#EFECE4]">
              <button
                type="button"
                onClick={() => setSheetStaff(null)}
                className="px-3.5 py-2 border border-[#DED8C9] rounded text-[#172E47]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={openAgentSheetPDF}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#172E47] text-[#172E47] hover:bg-[#F8F6EF] font-medium rounded"
              >
                <Printer className="w-3.5 h-3.5" />
                Preview
              </button>
              <button
                type="button"
                disabled={downloadingPdf}
                onClick={downloadAgentSheetPDF}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#172E47] hover:bg-[#1E3A5A] text-white font-medium rounded disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                {downloadingPdf ? 'Generating PDF…' : 'Download PDF'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {agentSheetPayload && (
        <div
          aria-hidden="true"
          className="fixed -left-[9999px] top-0 w-[820px] bg-white pointer-events-none"
        >
          <PrintableLetterhead ref={sheetPdfRef} doc={agentSheetPayload} />
        </div>
      )}

      <PrintModal doc={printDoc} onClose={() => setPrintDoc(null)} />
    </div>
  );
};
