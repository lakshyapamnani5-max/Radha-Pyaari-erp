import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  AlertTriangle,
  Download,
  Printer,
  Edit3,
  Trash2,
  Plus,
  QrCode,
  IndianRupee,
  Clock,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { StaffAttendanceRecord, StaffMember, StaffStatus } from '../../types';
import {
  exportToCSV,
  formatDate,
  formatDurationBetween,
  formatINR,
  formatShiftTime12h,
  formatTimeExact,
  localDateISO,
} from '../../services/format';
import { MemberAvatar, StatusText } from '../common/StatusText';
import { formatStaffRoles } from '../../services/staffStats';
import { Modal } from '../common/Modal';
import { PrintModal, PrintPayload } from '../common/PrintModal';

type AdminAttTab = 'daily' | 'salary';

function isoToHHMM(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export const AttendancePage: React.FC = () => {
  const {
    db,
    scanStaffAttendanceQR,
    upsertManualAttendance,
    deleteAttendanceRecord,
    updateStaffSalary,
    updateAttendanceRecord,
    notify,
  } = useApp();

  const today = localDateISO();
  const [tab, setTab] = useState<AdminAttTab>('daily');
  const [selectedDate, setSelectedDate] = useState(today);
  const [selectedMonth, setSelectedMonth] = useState(() => today.slice(0, 7));

  // QR Scanner state
  const [scannerActive, setScannerActive] = useState(false);
  const [scannerError, setScannerError] = useState('');
  const [manualQrInput, setManualQrInput] = useState('');
  const [lastScanResult, setLastScanResult] = useState<{
    ok: boolean;
    message: string;
    detail?: string;
    isLate?: boolean;
  } | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastDecodedRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });

  // Manual attendance modal
  const [manualOpen, setManualOpen] = useState(false);
  const [manualForm, setManualForm] = useState({
    staffId: '',
    date: today,
    checkInHHMM: '10:00',
    checkOutHHMM: '',
    isLate: false,
    lateMinutes: '0',
    lateDeduction: '0',
    status: 'Present' as StaffAttendanceRecord['status'],
    remarks: '',
  });

  // Salary edit modal
  const [salaryTarget, setSalaryTarget] = useState<StaffMember | null>(null);
  const [salaryInput, setSalaryInput] = useState('');

  const [printDoc, setPrintDoc] = useState<PrintPayload | null>(null);
  const [deductionDrafts, setDeductionDrafts] = useState<Record<string, string>>({});

  const shiftStart = db.settings.staffShiftStartTime ?? '10:00';
  const shiftEnd = db.settings.staffShiftEndTime ?? '18:00';
  const graceMinutes = db.settings.staffLateGraceMinutes ?? 15;
  const defaultLateDeduction = db.settings.staffLateDeductionAmount ?? 100;

  const stopScanner = async (isUnmount = false) => {
    const inst = scannerRef.current;
    scannerRef.current = null;
    if (!isUnmount) {
      setScannerActive(false);
    }
    if (inst) {
      try {
        if (inst.isScanning) {
          await inst.stop();
        }
      } catch {
        // ignore stop error
      }
      try {
        inst.clear();
      } catch {
        // ignore clear error
      }
    }
  };

  useEffect(() => {
    return () => {
      void stopScanner(true);
    };
  }, []);

  const handleScanText = (qrText: string) => {
    const res = scanStaffAttendanceQR({ qrText, mode: 'auto' });
    if (!res.ok) {
      setLastScanResult({
        ok: false,
        message: res.error || 'Could not process QR code.',
      });
      notify(res.error || 'QR scan failed.', 'error');
      return;
    }
    const r = res.record!;
    if (res.action === 'checkin') {
      setLastScanResult({
        ok: true,
        isLate: r.isLate,
        message: `${r.staffName} Checked In${r.isLate ? ' (LATE)' : ' (On Time)'}`,
        detail: `Time: ${formatTimeExact(r.checkInTime)}${
          r.isLate ? ` · Late by ${r.lateMinutes}m · Deduction: ${formatINR(r.lateDeduction)}` : ''
        }`,
      });
    } else {
      setLastScanResult({
        ok: true,
        isLate: r.isEarlyCheckout,
        message: `${r.staffName} Checked Out${r.isEarlyCheckout ? ' (EARLY)' : ''}`,
        detail: `Out: ${formatTimeExact(r.checkOutTime)} · Worked: ${formatDurationBetween(
          r.checkInTime,
          r.checkOutTime
        )}${
          r.isEarlyCheckout
            ? ` · Early by ${r.earlyCheckoutMinutes ?? 0}m`
            : ''
        }`,
      });
    }
  };

  const startScanner = async () => {
    setScannerError('');
    setLastScanResult(null);
    try {
      const containerId = 'rp-staff-qr-reader';
      const qr = new Html5Qrcode(containerId);
      scannerRef.current = qr;
      setScannerActive(true);
      await qr.start(
        { facingMode: 'environment' },
        { fps: 8, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          const now = Date.now();
          if (
            decodedText === lastDecodedRef.current.text &&
            now - lastDecodedRef.current.at < 4000
          ) {
            return;
          }
          lastDecodedRef.current = { text: decodedText, at: now };
          handleScanText(decodedText);
        },
        () => {
          // ignore frame scan misses
        }
      );
    } catch (err) {
      setScannerActive(false);
      scannerRef.current = null;
      setScannerError(
        err instanceof Error
          ? err.message
          : 'Camera unavailable or permission denied. Use Manual Staff ID / QR entry below.'
      );
    }
  };

  const dailyRecords = useMemo(() => {
    return (db.attendance ?? []).filter((a) => a.date === selectedDate);
  }, [db.attendance, selectedDate]);

  const dailyRecordByStaff = useMemo(
    () => new Map(dailyRecords.map((r) => [r.staffId, r])),
    [dailyRecords]
  );

  const unmarkedStaff = useMemo(
    () =>
      db.staff.filter(
        (s) => s.status === StaffStatus.Active && !dailyRecordByStaff.has(s.id)
      ),
    [db.staff, dailyRecordByStaff]
  );

  const salaryRows = useMemo(() => {
    const monthAtt = (db.attendance ?? []).filter((a) =>
      a.date.startsWith(selectedMonth)
    );
    return db.staff.map((s) => {
      const recs = monthAtt.filter((a) => a.staffId === s.id);
      const presentDays = recs.filter((r) => r.status !== 'Absent').length;
      const lateDays = recs.filter((r) => r.isLate).length;
      const lateDeduction =
        Math.round(recs.reduce((sum, r) => sum + (Number(r.lateDeduction) || 0), 0) * 100) /
        100;
      const baseSalary = Number(s.monthlySalary) || 0;
      const netSalary = Math.max(0, Math.round((baseSalary - lateDeduction) * 100) / 100);
      return {
        staff: s,
        presentDays,
        lateDays,
        lateDeduction,
        baseSalary,
        netSalary,
      };
    });
  }, [db.staff, db.attendance, selectedMonth]);

  const salaryTotals = useMemo(
    () =>
      salaryRows.reduce(
        (acc, r) => ({
          base: acc.base + r.baseSalary,
          deduction: acc.deduction + r.lateDeduction,
          net: acc.net + r.netSalary,
          lateDays: acc.lateDays + r.lateDays,
        }),
        { base: 0, deduction: 0, net: 0, lateDays: 0 }
      ),
    [salaryRows]
  );

  const openManualModal = (staffId?: string, existing?: StaffAttendanceRecord) => {
    setManualForm({
      staffId: staffId || existing?.staffId || db.staff[0]?.id || '',
      date: existing?.date || selectedDate,
      checkInHHMM: isoToHHMM(existing?.checkInTime) || '10:00',
      checkOutHHMM: isoToHHMM(existing?.checkOutTime) || '',
      isLate: existing?.isLate ?? false,
      lateMinutes: String(existing?.lateMinutes ?? 0),
      lateDeduction: String(existing?.lateDeduction ?? 0),
      status: existing?.status ?? 'Present',
      remarks: existing?.remarks ?? '',
    });
    setManualOpen(true);
  };

  const handleManualSave = (e: React.FormEvent) => {
    e.preventDefault();
    const res = upsertManualAttendance({
      staffId: manualForm.staffId,
      date: manualForm.date,
      checkInHHMM: manualForm.checkInHHMM || undefined,
      checkOutHHMM: manualForm.checkOutHHMM || undefined,
      isLate: manualForm.isLate,
      lateMinutes: Number(manualForm.lateMinutes) || 0,
      lateDeduction: Number(manualForm.lateDeduction) || 0,
      status: manualForm.status,
      remarks: manualForm.remarks,
    });
    if (!res.ok) {
      notify(res.error || 'Could not save attendance.', 'error');
      return;
    }
    setManualOpen(false);
  };

  const handleSalarySave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!salaryTarget) return;
    updateStaffSalary(salaryTarget.id, Number(salaryInput) || 0);
    setSalaryTarget(null);
  };

  const exportSalaryCSV = () => {
    exportToCSV(
      `staff_salary_${selectedMonth}.csv`,
      [
        'Month',
        'Staff ID',
        'Name',
        'Role',
        'Present Days',
        'Late Days',
        'Base Salary',
        'Late Deduction',
        'Net Payable Salary',
      ],
      salaryRows.map((r) => [
        selectedMonth,
        r.staff.id,
        r.staff.fullName,
        r.staff.staffRole ?? 'Staff',
        r.presentDays,
        r.lateDays,
        r.baseSalary,
        r.lateDeduction,
        r.netSalary,
      ])
    );
  };

  const printSalarySheet = () => {
    setPrintDoc({
      title: 'Staff Attendance & Salary Sheet',
      subtitle: `Month: ${selectedMonth}`,
      fileName: `staff_salary_${selectedMonth}.pdf`,
      amountHighlight: {
        label: 'Total Net Payable Salary',
        value: formatINR(salaryTotals.net, true),
      },
      rows: [
        { label: 'Month', value: selectedMonth, emphasis: true },
        { label: 'Total Base Salary', value: formatINR(salaryTotals.base, true), mono: true },
        {
          label: 'Total Late Deductions',
          value: formatINR(salaryTotals.deduction, true),
          mono: true,
        },
        {
          label: 'Total Net Payable',
          value: formatINR(salaryTotals.net, true),
          mono: true,
          emphasis: true,
        },
      ],
      table: {
        headers: ['Staff ID', 'Name', 'Role', 'Present', 'Late', 'Base', 'Deduction', 'Net'],
        rows: [
          ...salaryRows.map((r) => ({
            cells: [
              r.staff.id,
              r.staff.fullName,
              r.staff.staffRole ?? 'Staff',
              String(r.presentDays),
              String(r.lateDays),
              formatINR(r.baseSalary, true),
              formatINR(r.lateDeduction, true),
              formatINR(r.netSalary, true),
            ],
            rightAlign: [3, 4, 5, 6, 7],
          })),
        ],
      },
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif-heading text-xl font-semibold text-[#172E47]">
            QR Attendance &amp; Salary
          </h2>
          <p className="text-xs text-[#5C6B7C] mt-0.5">
            Shift: {formatShiftTime12h(shiftStart)} – {formatShiftTime12h(shiftEnd)} · Grace:{' '}
            {graceMinutes}m · Late Deduction: {formatINR(defaultLateDeduction)}/day
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => openManualModal()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#172E47] bg-[#F8F6EF] border border-[#E2DAC6] hover:border-[#B99A55] rounded"
          >
            <Plus className="w-3.5 h-3.5" />
            Manual Mark
          </button>
        </div>
      </div>

      {/* Live QR Scanner Card */}
      <div className="bg-white border border-[#E2DAC6] rounded-md p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-serif-heading text-base font-semibold text-[#172E47] flex items-center gap-1.5">
              <QrCode className="w-4 h-4 text-[#B99A55]" />
              Staff QR Attendance Scanner
            </h3>
            <p className="text-xs text-[#5C6B7C]">
              1st scan marks Check-In · After 5 mins, scanning again automatically marks Check-Out
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {scannerActive ? (
              <button
                type="button"
                onClick={() => void stopScanner()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#991B1B] hover:bg-[#7F1D1D] rounded"
              >
                <CameraOff className="w-3.5 h-3.5" />
                Stop Camera
              </button>
            ) : (
              <button
                type="button"
                onClick={startScanner}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#172E47] hover:bg-[#1E3A5A] rounded"
              >
                <Camera className="w-3.5 h-3.5" />
                Start Scanner
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          <div>
            <div
              className={`relative w-full rounded-md overflow-hidden border border-[#E2DAC6] bg-[#FAF6ED] ${
                scannerActive ? 'min-h-[260px]' : 'min-h-[96px]'
              }`}
            >
              {/* Keep this container completely empty so html5-qrcode DOM mutations never clash with React */}
              <div id="rp-staff-qr-reader" className="w-full" />
              {!scannerActive && (
                <div className="absolute inset-0 flex items-center justify-center p-6 text-center pointer-events-none">
                  <p className="text-xs text-[#5C6B7C]">
                    Click <strong>Start Scanner</strong> to open the camera QR scanner.
                  </p>
                </div>
              )}
            </div>
            {scannerError && (
              <p className="text-[11px] text-[#991B1B] mt-2">{scannerError}</p>
            )}
          </div>

          <div className="space-y-3 text-xs">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!manualQrInput.trim()) return;
                handleScanText(manualQrInput);
                setManualQrInput('');
              }}
              className="space-y-2"
            >
              <label className="block font-medium text-[#172E47]">
                Quick Staff Select (QR Fallback)
              </label>
              <div className="flex gap-2">
                <select
                  value={manualQrInput}
                  onChange={(e) => setManualQrInput(e.target.value)}
                  className="flex-1 px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47] bg-white"
                >
                  <option value="">Select staff member…</option>
                  {db.staff
                    .filter((s) => s.status === StaffStatus.Active)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName} ({s.id} · {formatStaffRoles(s)})
                      </option>
                    ))}
                </select>
                <button
                  type="submit"
                  disabled={!manualQrInput}
                  className="px-4 py-2 bg-[#8C6D2E] hover:bg-[#7A5E26] text-white font-medium rounded whitespace-nowrap disabled:opacity-60"
                >
                  Mark
                </button>
              </div>
            </form>

            {lastScanResult && (
              <div
                className={`p-3.5 rounded-md border flex items-start gap-2.5 ${
                  !lastScanResult.ok
                    ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                    : lastScanResult.isLate
                    ? 'bg-[#FFF7ED] border-[#FED7AA] text-[#9A3412]'
                    : 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
                }`}
              >
                {lastScanResult.ok && !lastScanResult.isLate ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <div>
                  <p className="font-semibold">{lastScanResult.message}</p>
                  {lastScanResult.detail && (
                    <p className="text-[11px] font-mono mt-0.5">{lastScanResult.detail}</p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex items-center gap-2 border-b border-[#E2DAC6]">
        <button
          type="button"
          onClick={() => setTab('daily')}
          className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium border-b-2 transition-colors ${
            tab === 'daily'
              ? 'border-[#172E47] text-[#172E47]'
              : 'border-transparent text-[#5C6B7C] hover:text-[#172E47]'
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          Daily Attendance
        </button>
        <button
          type="button"
          onClick={() => setTab('salary')}
          className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium border-b-2 transition-colors ${
            tab === 'salary'
              ? 'border-[#172E47] text-[#172E47]'
              : 'border-transparent text-[#5C6B7C] hover:text-[#172E47]'
          }`}
        >
          <IndianRupee className="w-3.5 h-3.5" />
          Monthly Salary &amp; Late Deductions
        </button>
      </div>

      {tab === 'daily' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              <label className="font-medium text-[#5C6B7C]">Date:</label>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="px-2.5 py-1.5 border border-[#D8D1C0] rounded bg-white text-[#172E47]"
              />
            </div>
            <p className="text-xs text-[#5C6B7C]">
              Marked: <strong className="text-[#172E47]">{dailyRecords.length}</strong> · Late:{' '}
              <strong className="text-[#991B1B]">
                {dailyRecords.filter((r) => r.isLate).length}
              </strong>{' '}
              · Pending: <strong className="text-[#8C6D2E]">{unmarkedStaff.length}</strong>
            </p>
          </div>

          <div className="bg-white border border-[#E2DAC6] rounded-md overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F8F6EF]/80 border-b border-[#E2DAC6] text-[11px] font-semibold text-[#5C6B7C]">
                    <th className="px-4 py-2.5">Staff</th>
                    <th className="px-4 py-2.5">Check-In</th>
                    <th className="px-4 py-2.5">Check-Out</th>
                    <th className="px-4 py-2.5">Hours</th>
                    <th className="px-4 py-2.5">Status / Late</th>
                    <th className="px-4 py-2.5 text-right">Deduction</th>
                    <th className="px-4 py-2.5">Source</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE4]">
                  {dailyRecords.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-[#5C6B7C]">
                        No attendance recorded on {formatDate(selectedDate)}.
                      </td>
                    </tr>
                  ) : (
                    dailyRecords.map((r) => {
                      const s = db.staff.find((st) => st.id === r.staffId);
                      return (
                        <tr key={r.id} className="hover:bg-[#F8F6EF]/50">
                          <td className="px-4 py-2.5 whitespace-nowrap">
                            <p className="font-medium text-[#172E47]">{r.staffName}</p>
                            <p className="text-[11px] font-mono text-[#5C6B7C]">
                              {r.staffId} · {s?.staffRole ?? 'Staff'}
                            </p>
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[#172E47] whitespace-nowrap">
                            {formatTimeExact(r.checkInTime)}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[#5C6B7C] whitespace-nowrap">
                            {r.checkOutTime ? formatTimeExact(r.checkOutTime) : '—'}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[#5C6B7C] whitespace-nowrap">
                            {formatDurationBetween(r.checkInTime, r.checkOutTime)}
                          </td>
                          <td className="px-4 py-2.5 whitespace-nowrap">
                            <select
                              value={r.status}
                              onChange={(e) => {
                                const nextStatus = e.target
                                  .value as StaffAttendanceRecord['status'];
                                const perDay =
                                  s?.lateDeductionPerDay !== undefined
                                    ? s.lateDeductionPerDay
                                    : defaultLateDeduction;
                                updateAttendanceRecord(r.id, {
                                  status: nextStatus,
                                  isLate: nextStatus === 'Late',
                                  isEarlyCheckout: nextStatus === 'Early Checkout',
                                  lateDeduction:
                                    nextStatus === 'Late'
                                      ? r.lateDeduction > 0
                                        ? r.lateDeduction
                                        : perDay
                                      : nextStatus === 'Present' ||
                                        nextStatus === 'Early Checkout'
                                      ? 0
                                      : r.lateDeduction,
                                });
                              }}
                              className={`px-2 py-1 rounded text-[11px] font-semibold border focus:outline-none ${
                                r.status === 'Late'
                                  ? 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]'
                                  : r.status === 'Early Checkout'
                                  ? 'bg-[#FFF7ED] text-[#9A3412] border-[#FED7AA]'
                                  : r.status === 'Present'
                                  ? 'bg-[#F0FDF4] text-[#166534] border-[#BBF7D0]'
                                  : 'bg-[#F8F6EF] text-[#172E47] border-[#D8D1C0]'
                              }`}
                            >
                              <option value="Present">On Time</option>
                              <option value="Late">Late</option>
                              <option value="Early Checkout">Early Checkout</option>
                              <option value="Half Day">Half Day</option>
                              <option value="Absent">Absent</option>
                            </select>
                            {r.isLate && r.lateMinutes > 0 && (
                              <span className="ml-1.5 text-[10px] text-[#991B1B]">
                                {r.lateMinutes}m late
                              </span>
                            )}
                            {r.isEarlyCheckout && (r.earlyCheckoutMinutes ?? 0) > 0 && (
                              <span className="ml-1.5 text-[10px] text-[#9A3412]">
                                {r.earlyCheckoutMinutes}m early
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1">
                              <span className="text-[11px] text-[#5C6B7C]">₹</span>
                              <input
                                type="number"
                                min={0}
                                step="0.01"
                                value={
                                  deductionDrafts[r.id] !== undefined
                                    ? deductionDrafts[r.id]
                                    : String(r.lateDeduction ?? 0)
                                }
                                onChange={(e) =>
                                  setDeductionDrafts((prev) => ({
                                    ...prev,
                                    [r.id]: e.target.value,
                                  }))
                                }
                                onBlur={() => {
                                  const raw = deductionDrafts[r.id];
                                  if (raw === undefined) return;
                                  const nextVal = Math.max(0, Math.round((Number(raw) || 0) * 100) / 100);
                                  setDeductionDrafts((prev) => {
                                    const copy = { ...prev };
                                    delete copy[r.id];
                                    return copy;
                                  });
                                  if (nextVal !== (r.lateDeduction ?? 0)) {
                                    updateAttendanceRecord(r.id, { lateDeduction: nextVal });
                                  }
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    (e.target as HTMLInputElement).blur();
                                  } else if (e.key === 'Escape') {
                                    setDeductionDrafts((prev) => {
                                      const copy = { ...prev };
                                      delete copy[r.id];
                                      return copy;
                                    });
                                    (e.target as HTMLInputElement).blur();
                                  }
                                }}
                                aria-label={`Edit deduction for ${r.staffName}`}
                                className={`w-20 px-2 py-1 text-right font-mono text-xs border rounded focus:outline-none focus:border-[#172E47] ${
                                  (r.lateDeduction ?? 0) > 0
                                    ? 'text-[#991B1B] font-semibold border-[#FECACA] bg-[#FEF2F2]/60'
                                    : 'text-[#172E47] border-[#D8D1C0] bg-white'
                                }`}
                              />
                            </div>
                          </td>
                          <td className="px-4 py-2.5 text-[#5C6B7C] whitespace-nowrap">
                            {r.markedBy}
                          </td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openManualModal(r.staffId, r)}
                                title="Edit attendance"
                                className="p-1.5 text-[#5C6B7C] hover:text-[#172E47] hover:bg-[#F8F6EF] rounded"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteAttendanceRecord(r.id)}
                                title="Delete record"
                                className="p-1.5 text-[#991B1B] hover:bg-[#FEF2F2] rounded"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {unmarkedStaff.length > 0 && (
            <div className="bg-white border border-[#E2DAC6] rounded-md p-4 space-y-2.5">
              <h4 className="text-xs font-semibold text-[#172E47]">
                Not Checked In on {formatDate(selectedDate)} ({unmarkedStaff.length})
              </h4>
              <div className="flex flex-wrap gap-2">
                {unmarkedStaff.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => openManualModal(s.id)}
                    className="inline-flex items-center gap-2 px-3 py-1.5 text-xs bg-[#FAF6ED] border border-[#E2DAC6] hover:border-[#B99A55] rounded-full text-[#172E47]"
                  >
                    <span className="font-medium">{s.fullName}</span>
                    <span className="text-[10.5px] font-mono text-[#8C6D2E]">{s.staffRole ?? 'Staff'}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              <label className="font-medium text-[#5C6B7C]">Month:</label>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="px-2.5 py-1.5 border border-[#D8D1C0] rounded bg-white text-[#172E47]"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={exportSalaryCSV}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#172E47] bg-[#F8F6EF] border border-[#E2DAC6] hover:border-[#B99A55] rounded"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={printSalarySheet}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#172E47] hover:bg-[#1E3A5A] rounded"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Sheet
              </button>
            </div>
          </div>

          <div className="bg-white border border-[#E2DAC6] rounded-md overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F8F6EF]/80 border-b border-[#E2DAC6] text-[11px] font-semibold text-[#5C6B7C]">
                    <th className="px-4 py-2.5">Staff / Role</th>
                    <th className="px-4 py-2.5 text-right">Present</th>
                    <th className="px-4 py-2.5 text-right">Late Days</th>
                    <th className="px-4 py-2.5 text-right">Base Salary</th>
                    <th className="px-4 py-2.5 text-right">Late Deduction</th>
                    <th className="px-4 py-2.5 text-right">Net Payable</th>
                    <th className="px-4 py-2.5 text-right">Salary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE4]">
                  {salaryRows.map((r) => (
                    <tr key={r.staff.id} className="hover:bg-[#F8F6EF]/50">
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <MemberAvatar
                            name={r.staff.fullName}
                            color={r.staff.avatarColor}
                            size="sm"
                          />
                          <div>
                            <p className="font-medium text-[#172E47]">{r.staff.fullName}</p>
                            <p className="text-[11px] font-mono text-[#5C6B7C]">
                              {r.staff.id} · {r.staff.staffRole ?? 'Staff'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                        {r.presentDays}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#991B1B]">
                        {r.lateDays}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                        {formatINR(r.baseSalary, true)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#991B1B]">
                        {r.lateDeduction > 0 ? `−${formatINR(r.lateDeduction, true)}` : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold text-[#166534] tabular-nums">
                        {formatINR(r.netSalary, true)}
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setSalaryTarget(r.staff);
                            setSalaryInput(String(r.staff.monthlySalary ?? 0));
                          }}
                          className="px-2.5 py-1 text-[11px] font-medium text-[#172E47] bg-[#F8F6EF] border border-[#E2DAC6] hover:border-[#B99A55] rounded"
                        >
                          Set Salary
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
                {salaryRows.length > 0 && (
                  <tfoot>
                    <tr className="bg-[#F8F6EF] border-t-2 border-[#E2DAC6] font-semibold text-[#172E47]">
                      <td colSpan={2} className="px-4 py-2.5">
                        Total ({salaryRows.length} staff)
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[#991B1B]">
                        {salaryTotals.lateDays}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono">
                        {formatINR(salaryTotals.base, true)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[#991B1B]">
                        −{formatINR(salaryTotals.deduction, true)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[#166534]">
                        {formatINR(salaryTotals.net, true)}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Manual Attendance Modal */}
      <Modal
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        title="Mark / Edit Attendance"
        size="sm"
      >
        <form onSubmit={handleManualSave} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium text-[#172E47] mb-1">Staff Member *</label>
            <select
              required
              value={manualForm.staffId}
              onChange={(e) => setManualForm((p) => ({ ...p, staffId: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D8D1C0] rounded bg-white text-[#172E47]"
            >
              {db.staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName} ({s.id} · {s.staffRole ?? 'Staff'})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-[#172E47] mb-1">Date *</label>
            <input
              type="date"
              required
              value={manualForm.date}
              onChange={(e) => setManualForm((p) => ({ ...p, date: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Check-In Time</label>
              <input
                type="time"
                value={manualForm.checkInHHMM}
                onChange={(e) => setManualForm((p) => ({ ...p, checkInHHMM: e.target.value }))}
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Check-Out Time</label>
              <input
                type="time"
                value={manualForm.checkOutHHMM}
                onChange={(e) => setManualForm((p) => ({ ...p, checkOutHHMM: e.target.value }))}
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <input
              id="att-is-late"
              type="checkbox"
              checked={manualForm.isLate}
              onChange={(e) => {
                const checked = e.target.checked;
                setManualForm((p) => ({
                  ...p,
                  isLate: checked,
                  status: checked ? 'Late' : 'Present',
                  lateDeduction: checked ? String(defaultLateDeduction) : '0',
                }));
              }}
            />
            <label htmlFor="att-is-late" className="font-medium text-[#172E47]">
              Mark as Late
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Late Minutes</label>
              <input
                type="number"
                min={0}
                value={manualForm.lateMinutes}
                onChange={(e) => setManualForm((p) => ({ ...p, lateMinutes: e.target.value }))}
                className="w-full px-3 py-2 font-mono border border-[#D8D1C0] rounded"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Late Deduction (₹)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={manualForm.lateDeduction}
                onChange={(e) => setManualForm((p) => ({ ...p, lateDeduction: e.target.value }))}
                className="w-full px-3 py-2 font-mono border border-[#D8D1C0] rounded"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#EFECE4]">
            <button
              type="button"
              onClick={() => setManualOpen(false)}
              className="px-4 py-2 border border-[#DED8C9] rounded text-[#172E47]"
            >
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 bg-[#172E47] text-white rounded">
              Save Attendance
            </button>
          </div>
        </form>
      </Modal>

      {/* Set Monthly Salary Modal */}
      <Modal
        open={!!salaryTarget}
        onClose={() => setSalaryTarget(null)}
        title={`Set Monthly Salary · ${salaryTarget?.fullName ?? ''}`}
        subtitle={salaryTarget ? `${salaryTarget.id} · ${salaryTarget.staffRole ?? 'Staff'}` : ''}
        size="sm"
      >
        <form onSubmit={handleSalarySave} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium text-[#172E47] mb-1">
              Base Monthly Salary (₹)
            </label>
            <input
              type="number"
              required
              min={0}
              step="0.01"
              value={salaryInput}
              onChange={(e) => setSalaryInput(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-[#D8D1C0] rounded text-[#172E47]"
            />
            <p className="text-[11px] text-[#5C6B7C] mt-1">
              Late deductions from attendance are automatically subtracted and shown on the staff app.
            </p>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#EFECE4]">
            <button
              type="button"
              onClick={() => setSalaryTarget(null)}
              className="px-4 py-2 border border-[#DED8C9] rounded text-[#172E47]"
            >
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 bg-[#172E47] text-white rounded">
              Save Salary
            </button>
          </div>
        </form>
      </Modal>

      <PrintModal doc={printDoc} onClose={() => setPrintDoc(null)} />
    </div>
  );
};
