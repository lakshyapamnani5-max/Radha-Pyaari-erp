import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Clock,
  QrCode,
  User,
  LogOut,
  CheckCircle2,
  AlertTriangle,
  IndianRupee,
  Calendar,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { StaffMember } from '../../types';
import {
  formatDate,
  formatDurationBetween,
  formatINR,
  formatShiftTime12h,
  formatTimeExact,
  localDateISO,
} from '../../services/format';
import { canStaffCollect, formatStaffRoles } from '../../services/staffStats';
import { MemberAvatar, StatusText } from '../common/StatusText';

export type SelfViewTab = 'attendance' | 'qr' | 'profile';

interface StaffAttendanceSelfViewProps {
  staff: StaffMember;
  activeTab?: SelfViewTab;
  onTabChange?: (tab: SelfViewTab) => void;
  showInternalTabs?: boolean;
  onLogout?: () => void;
}

export const StaffAttendanceSelfView: React.FC<StaffAttendanceSelfViewProps> = ({
  staff,
  activeTab,
  onTabChange,
  showInternalTabs = true,
  onLogout,
}) => {
  const { db } = useApp();
  const [localTab, setLocalTab] = useState<SelfViewTab>(activeTab ?? 'attendance');
  const tab = activeTab ?? localTab;
  const setTab = (next: SelfViewTab) => {
    setLocalTab(next);
    onTabChange?.(next);
  };

  const today = localDateISO();
  const [selectedMonth, setSelectedMonth] = useState(() => today.slice(0, 7));
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrError, setQrError] = useState<string>('');

  const qrPayload = `RP-ATT:${staff.id}`;
  const shiftStart = staff.shiftStartTime || db.settings.staffShiftStartTime || '10:00';
  const shiftEnd = staff.shiftEndTime || db.settings.staffShiftEndTime || '18:00';
  const graceMinutes = db.settings.staffLateGraceMinutes ?? 15;
  const lateDeductionPerDay =
    staff.lateDeductionPerDay !== undefined
      ? staff.lateDeductionPerDay
      : db.settings.staffLateDeductionAmount ?? 100;
  const lateDeductionPerHour = staff.lateDeductionPerHour ?? 0;
  const hasCollectionAccess = canStaffCollect(staff);

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(qrPayload, {
      width: 300,
      margin: 2,
      color: { dark: '#172E47', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) {
          setQrDataUrl(url);
          setQrError('');
        }
      })
      .catch(() => {
        if (!cancelled) setQrError('Could not generate QR code.');
      });
    return () => {
      cancelled = true;
    };
  }, [qrPayload]);

  const allMyRecords = useMemo(
    () =>
      (db.attendance ?? [])
        .filter((a) => a.staffId === staff.id)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [db.attendance, staff.id]
  );

  const todayRecord = useMemo(
    () => allMyRecords.find((a) => a.date === today) ?? null,
    [allMyRecords, today]
  );

  const monthRecords = useMemo(
    () => allMyRecords.filter((a) => a.date.startsWith(selectedMonth)),
    [allMyRecords, selectedMonth]
  );

  const monthSummary = useMemo(() => {
    const presentDays = monthRecords.filter((r) => r.status !== 'Absent').length;
    const lateDays = monthRecords.filter((r) => r.isLate).length;
    const totalLateDeduction =
      Math.round(monthRecords.reduce((s, r) => s + (Number(r.lateDeduction) || 0), 0) * 100) /
      100;
    const baseSalary = Number(staff.monthlySalary) || 0;
    const netSalary = Math.max(0, Math.round((baseSalary - totalLateDeduction) * 100) / 100);
    return { presentDays, lateDays, totalLateDeduction, baseSalary, netSalary };
  }, [monthRecords, staff.monthlySalary]);

  return (
    <div className="space-y-4">
      {showInternalTabs && (
        <div className="flex items-center gap-1.5 bg-[#FAF6ED] p-1 rounded-lg border border-[#E2DAC6] w-fit">
          {(
            [
              ['attendance', 'Attendance & Salary', Clock],
              ['qr', 'My QR Code', QrCode],
              ['profile', 'Profile', User],
            ] as [SelfViewTab, string, React.ComponentType<{ className?: string }>][]
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                tab === id
                  ? 'bg-[#172E47] text-white'
                  : 'text-[#172E47] hover:bg-[#EFE7D3]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>
      )}

      {/* Today's Live Check-In / Check-Out Banner */}
      <div
        className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
          !todayRecord
            ? 'bg-[#FAF6ED] border-[#E2DAC6]'
            : todayRecord.isLate
            ? 'bg-[#FEF2F2] border-[#FECACA]'
            : 'bg-[#F0FDF4] border-[#BBF7D0]'
        }`}
      >
        <div className="flex items-center gap-2.5">
          {todayRecord?.isLate ? (
            <AlertTriangle className="w-5 h-5 text-[#991B1B] shrink-0" />
          ) : (
            <CheckCircle2
              className={`w-5 h-5 shrink-0 ${
                todayRecord ? 'text-[#166534]' : 'text-[#8C6D2E]'
              }`}
            />
          )}
          <div>
            <p className="text-xs font-semibold text-[#172E47]">
              Today ({formatDate(today)})
            </p>
            {!todayRecord ? (
              <p className="text-[11px] text-[#5C6B7C]">
                Not checked in yet · Show your QR code to Admin to check in.
              </p>
            ) : (
              <p className="text-[11px] text-[#172E47]">
                In:{' '}
                <strong className="font-mono">{formatTimeExact(todayRecord.checkInTime)}</strong>
                {' · '}Out:{' '}
                <strong className="font-mono">
                  {todayRecord.checkOutTime ? formatTimeExact(todayRecord.checkOutTime) : 'Pending'}
                </strong>
                {todayRecord.isLate && (
                  <span className="ml-1.5 text-[#991B1B] font-semibold">
                    · Late ({todayRecord.lateMinutes}m, −{formatINR(todayRecord.lateDeduction)})
                  </span>
                )}
                {todayRecord.isEarlyCheckout && (
                  <span className="ml-1.5 text-[#9A3412] font-semibold">
                    · Early Checkout ({todayRecord.earlyCheckoutMinutes ?? 0}m)
                  </span>
                )}
              </p>
            )}
          </div>
        </div>
        <span className="text-[10.5px] font-medium px-2.5 py-1 rounded-full bg-white/80 border border-[#E2DAC6] text-[#172E47]">
          Shift: {formatShiftTime12h(shiftStart)} – {formatShiftTime12h(shiftEnd)}
        </span>
      </div>

      {/* MY QR CODE TAB */}
      {tab === 'qr' && (
        <div className="bg-white border border-[#E2DAC6] rounded-xl p-6 max-w-md mx-auto text-center space-y-4">
          <div className="flex flex-col items-center gap-1">
            <MemberAvatar name={staff.fullName} color={staff.avatarColor} size="md" />
            <h3 className="font-serif-heading text-lg font-semibold text-[#172E47] mt-1">
              {staff.fullName}
            </h3>
            <p className="text-xs font-mono text-[#8C6D2E] font-semibold">
              {staff.id} · {formatStaffRoles(staff)}
            </p>
          </div>

          <div className="inline-flex items-center justify-center p-3 bg-white border-2 border-[#172E47]/15 rounded-xl shadow-sm">
            {qrError ? (
              <p className="text-xs text-[#991B1B] p-8">{qrError}</p>
            ) : qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`Attendance QR for ${staff.id}`}
                className="w-56 h-56 object-contain"
              />
            ) : (
              <div className="w-56 h-56 flex items-center justify-center text-xs text-[#5C6B7C]">
                Generating QR…
              </div>
            )}
          </div>

          <div className="text-[11px] text-[#5C6B7C] bg-[#F8F6EF] border border-[#E2DAC6] rounded-lg p-3 space-y-1">
            <p className="font-medium text-[#172E47]">
              Show this QR code to the Admin scanner
            </p>
            <p>
              First scan marks <strong>Check-In</strong>. Second scan marks{' '}
              <strong>Check-Out</strong>.
            </p>
            <p>
              Grace period: {graceMinutes} min · Late deduction:{' '}
              <strong className="text-[#991B1B]">{formatINR(lateDeductionPerDay)}</strong>/day
              {lateDeductionPerHour > 0 && (
                <>
                  {' '}
                  + <strong className="text-[#991B1B]">{formatINR(lateDeductionPerHour)}</strong>/hr
                </>
              )}
            </p>
          </div>
        </div>
      )}

      {/* ATTENDANCE & SALARY TAB */}
      {tab === 'attendance' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-serif-heading text-base font-semibold text-[#172E47] flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-[#B99A55]" />
              Attendance &amp; Salary Summary
            </h3>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-white border border-[#D8D1C0] rounded text-[#172E47]"
            />
          </div>

          {/* Salary & Late Deduction Summary */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white border border-[#E2DAC6] rounded-lg p-3.5">
              <p className="text-[11px] text-[#5C6B7C] flex items-center gap-1">
                <IndianRupee className="w-3 h-3" />
                Monthly Salary
              </p>
              <p className="font-serif-heading text-lg font-semibold text-[#172E47] tabular-nums mt-1">
                {formatINR(monthSummary.baseSalary, true)}
              </p>
              <p className="text-[10.5px] text-[#5C6B7C]">Base set by Admin</p>
            </div>
            <div className="bg-white border border-[#E2DAC6] rounded-lg p-3.5">
              <p className="text-[11px] text-[#5C6B7C]">Late Deductions</p>
              <p className="font-serif-heading text-lg font-semibold text-[#991B1B] tabular-nums mt-1">
                {monthSummary.totalLateDeduction > 0
                  ? `−${formatINR(monthSummary.totalLateDeduction, true)}`
                  : formatINR(0)}
              </p>
              <p className="text-[10.5px] text-[#991B1B]">
                {monthSummary.lateDays} late day(s)
              </p>
            </div>
            <div className="bg-white border border-[#E2DAC6] rounded-lg p-3.5">
              <p className="text-[11px] text-[#5C6B7C]">Net Payable Salary</p>
              <p className="font-serif-heading text-lg font-semibold text-[#166534] tabular-nums mt-1">
                {formatINR(monthSummary.netSalary, true)}
              </p>
              <p className="text-[10.5px] text-[#5C6B7C]">After late deductions</p>
            </div>
            <div className="bg-white border border-[#E2DAC6] rounded-lg p-3.5">
              <p className="text-[11px] text-[#5C6B7C]">Days Present</p>
              <p className="font-serif-heading text-lg font-semibold text-[#172E47] tabular-nums mt-1">
                {monthSummary.presentDays}
              </p>
              <p className="text-[10.5px] text-[#8C6D2E]">
                {monthSummary.lateDays} late ·{' '}
                {monthSummary.presentDays - monthSummary.lateDays} on time
              </p>
            </div>
          </div>

          {/* Daily Attendance Table */}
          <div className="bg-white border border-[#E2DAC6] rounded-xl overflow-hidden">
            {monthRecords.length === 0 ? (
              <p className="px-4 py-10 text-center text-xs text-[#5C6B7C]">
                No attendance records for {selectedMonth}.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F8F6EF]/80 border-b border-[#E2DAC6] text-[11px] font-semibold text-[#5C6B7C]">
                      <th className="px-4 py-2.5">Date</th>
                      <th className="px-4 py-2.5">Check-In</th>
                      <th className="px-4 py-2.5">Check-Out</th>
                      <th className="px-4 py-2.5">Hours</th>
                      <th className="px-4 py-2.5">Late / Status</th>
                      <th className="px-4 py-2.5 text-right">Deduction</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE4]">
                    {monthRecords.map((r) => (
                      <tr key={r.id} className="hover:bg-[#F8F6EF]/40">
                        <td className="px-4 py-2.5 font-medium text-[#172E47] whitespace-nowrap">
                          {formatDate(r.date)}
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
                          {r.status === 'Late' || r.isLate ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]">
                              Late{r.lateMinutes > 0 ? ` · ${r.lateMinutes}m` : ''}
                            </span>
                          ) : r.status === 'Early Checkout' || r.isEarlyCheckout ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-[#FFF7ED] text-[#9A3412] border border-[#FED7AA]">
                              Early Checkout
                              {(r.earlyCheckoutMinutes ?? 0) > 0
                                ? ` · ${r.earlyCheckoutMinutes}m`
                                : ''}
                            </span>
                          ) : r.status === 'Present' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-[#F0FDF4] text-[#166534] border border-[#BBF7D0]">
                              On Time
                            </span>
                          ) : (
                            <StatusText status={r.status} />
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                          {r.lateDeduction > 0 ? (
                            <span className="text-[#991B1B]">
                              −{formatINR(r.lateDeduction, true)}
                            </span>
                          ) : (
                            <span className="text-[#5C6B7C]">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* PROFILE TAB */}
      {tab === 'profile' && (
        <div className="bg-white border border-[#E2DAC6] rounded-xl p-5 max-w-lg mx-auto space-y-4 text-xs">
          <div className="flex items-center gap-3 pb-3 border-b border-[#EFECE4]">
            <MemberAvatar name={staff.fullName} color={staff.avatarColor} size="lg" />
            <div>
              <h3 className="font-serif-heading text-lg font-semibold text-[#172E47]">
                {staff.fullName}
              </h3>
              <p className="font-mono text-[#8C6D2E] font-semibold">{staff.id}</p>
              <div className="mt-1 flex items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-[#F8F6EF] border border-[#E2DAC6] text-[10.5px] font-medium text-[#172E47]">
                  {formatStaffRoles(staff)}
                </span>
                <StatusText status={staff.status} />
              </div>
            </div>
          </div>

          <div className="divide-y divide-[#EFECE4]">
            <div className="py-2 flex justify-between gap-3">
              <span className="text-[#5C6B7C]">Mobile</span>
              <span className="font-mono font-medium text-[#172E47]">{staff.mobile}</span>
            </div>
            <div className="py-2 flex justify-between gap-3">
              <span className="text-[#5C6B7C]">Login Email</span>
              <span className="font-mono text-[#172E47] break-all">{staff.email}</span>
            </div>
            <div className="py-2 flex justify-between gap-3">
              <span className="text-[#5C6B7C]">Joining Date</span>
              <span className="text-[#172E47]">{formatDate(staff.joiningDate)}</span>
            </div>
            <div className="py-2 flex justify-between gap-3">
              <span className="text-[#5C6B7C]">Monthly Salary</span>
              <span className="font-mono font-semibold text-[#172E47]">
                {formatINR(staff.monthlySalary ?? 0, true)}
              </span>
            </div>
            <div className="py-2 flex justify-between gap-3">
              <span className="text-[#5C6B7C]">Collection Access</span>
              <span className={hasCollectionAccess ? 'text-[#166534] font-medium' : 'text-[#5C6B7C]'}>
                {hasCollectionAccess ? 'Enabled' : 'Disabled (Attendance Only)'}
              </span>
            </div>
            <div className="py-2 flex justify-between gap-3">
              <span className="text-[#5C6B7C]">Shift Timing</span>
              <span className="font-mono text-[#172E47]">
                {formatShiftTime12h(shiftStart)} – {formatShiftTime12h(shiftEnd)}
              </span>
            </div>
            <div className="py-2 flex justify-between gap-3">
              <span className="text-[#5C6B7C]">Late Deduction</span>
              <span className="font-mono text-[#991B1B]">
                {formatINR(lateDeductionPerDay)}/day
                {lateDeductionPerHour > 0 ? ` + ${formatINR(lateDeductionPerHour)}/hr` : ''} (after{' '}
                {graceMinutes}m grace)
              </span>
            </div>
          </div>

          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] hover:bg-[#FEE2E2] rounded-lg"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          )}
        </div>
      )}
    </div>
  );
};
