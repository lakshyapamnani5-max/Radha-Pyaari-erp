import React, { useRef, useState } from 'react';
import { Download, Upload, RotateCcw, Save, ShieldAlert, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { DEFAULT_MEMBER_FORM_REQUIRED_FIELDS } from '../../services/storage';
import { MemberFormRequiredConfig } from '../../types';
import { ConfirmDialog, PasswordConfirmDialog } from '../common/Modal';

export const SettingsPage: React.FC = () => {
  const {
    db,
    updateSettings,
    clearAllTransactions,
    exportBackupJSON,
    restoreBackupJSON,
    resetDemoData,
    notify,
  } = useApp();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmClearTxns, setConfirmClearTxns] = useState(false);

  const [form, setForm] = useState({
    societyName: db.settings.societyName,
    branchAddress: db.settings.branchAddress,
    contactPhone: db.settings.contactPhone,
    contactEmail: db.settings.contactEmail,
    registrationNo: db.settings.registrationNo,
    savingsInterestRate: String(db.settings.savingsInterestRate),
    seniorCitizenSavingsInterestRate: String(
      db.settings.seniorCitizenSavingsInterestRate ?? db.settings.savingsInterestRate
    ),
    savingsLienInterestRate: String(db.settings.savingsLienInterestRate ?? 18),
    fdSeniorCitizenBonus: String(db.settings.fdSeniorCitizenBonus ?? 0.5),
    mdInterestRate: String(db.settings.mdInterestRate),
    rdInterestRate: String(db.settings.rdInterestRate),
    rdPenaltyPerMissedMonth: String(db.settings.rdPenaltyPerMissedMonth),
    loanPenaltyAmount: String(db.settings.loanPenaltyAmount ?? 100),
    staffShiftStartTime: db.settings.staffShiftStartTime ?? '10:00',
    staffShiftEndTime: db.settings.staffShiftEndTime ?? '18:00',
    staffLateGraceMinutes: String(db.settings.staffLateGraceMinutes ?? 15),
    staffLateDeductionAmount: String(db.settings.staffLateDeductionAmount ?? 100),
  });

  const [schemes, setSchemes] = useState(db.settings.fdSchemes);
  const [reqFields, setReqFields] = useState<MemberFormRequiredConfig>({
    ...DEFAULT_MEMBER_FORM_REQUIRED_FIELDS,
    ...(db.settings.memberFormRequiredFields ?? {}),
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({
      societyName: form.societyName.trim(),
      branchAddress: form.branchAddress.trim(),
      contactPhone: form.contactPhone.trim(),
      contactEmail: form.contactEmail.trim(),
      registrationNo: form.registrationNo.trim(),
      savingsInterestRate: Number(form.savingsInterestRate) || 0,
      seniorCitizenSavingsInterestRate: Number(form.seniorCitizenSavingsInterestRate) || 0,
      savingsLienInterestRate: Number(form.savingsLienInterestRate) || 0,
      fdSeniorCitizenBonus: Number(form.fdSeniorCitizenBonus) || 0,
      mdInterestRate: Number(form.mdInterestRate) || 0,
      rdInterestRate: Number(form.rdInterestRate) || 0,
      rdPenaltyPerMissedMonth: Number(form.rdPenaltyPerMissedMonth) || 0,
      loanPenaltyAmount: Math.max(0, Number(form.loanPenaltyAmount) || 0),
      staffShiftStartTime: form.staffShiftStartTime || '10:00',
      staffShiftEndTime: form.staffShiftEndTime || '18:00',
      staffLateGraceMinutes: Math.max(0, Number(form.staffLateGraceMinutes) || 0),
      staffLateDeductionAmount: Math.max(0, Number(form.staffLateDeductionAmount) || 0),
      fdSchemes: schemes,
      memberFormRequiredFields: reqFields,
    });
  };

  const handleBackupDownload = () => {
    const json = exportBackupJSON();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `radha_pyaari_backup_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('JSON backup downloaded.');
  };

  const handleRestoreFile = (file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = restoreBackupJSON(String(reader.result));
      if (!res.ok) notify(res.error || 'Failed to restore backup.', 'error');
    };
    reader.readAsText(file);
  };

  return (
    <div className="max-w-4xl space-y-5">
      <div>
        <h2 className="font-serif-heading text-xl font-semibold text-[#172E47]">
          Society Settings & Data Management
        </h2>
        <p className="text-xs text-[#5C6B7C] mt-0.5">
          Configure branch details, illustrative deposit rates, RD penalties, and local backups.
        </p>
      </div>

      <div className="flex items-start gap-2.5 px-4 py-3 bg-[#EFE7D3]/50 border border-[#B99A55]/40 rounded text-xs text-[#172E47]">
        <ShieldAlert className="w-4 h-4 text-[#8C6D2E] shrink-0 mt-0.5" />
        <span>
          <strong>Storage Notice:</strong> {db.settings.ratesDisclaimer} Records sync live with
          Firebase Realtime Database (with local browser cache fallback) and KYC documents are
          stored in Cloud Firestore. Use JSON backup below to export an offline copy.
        </span>
      </div>

      <form onSubmit={handleSave} className="space-y-5">
        <section className="bg-white border border-[#E2DAC6] rounded-md p-5 space-y-4 text-xs">
          <h3 className="font-serif-heading text-base font-semibold text-[#172E47] pb-2 border-b border-[#EFECE4]">
            Branch & Society Information
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block font-medium text-[#172E47] mb-1">Society Name</label>
              <input
                type="text"
                value={form.societyName}
                onChange={(e) => setForm((p) => ({ ...p, societyName: e.target.value }))}
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium text-[#172E47] mb-1">Branch Address</label>
              <input
                type="text"
                value={form.branchAddress}
                onChange={(e) => setForm((p) => ({ ...p, branchAddress: e.target.value }))}
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Registration No.</label>
              <input
                type="text"
                value={form.registrationNo}
                onChange={(e) => setForm((p) => ({ ...p, registrationNo: e.target.value }))}
                className="w-full px-3 py-2 font-mono border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Contact Phone</label>
              <input
                type="text"
                value={form.contactPhone}
                onChange={(e) => setForm((p) => ({ ...p, contactPhone: e.target.value }))}
                className="w-full px-3 py-2 font-mono border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium text-[#172E47] mb-1">Contact Email</label>
              <input
                type="email"
                value={form.contactEmail}
                onChange={(e) => setForm((p) => ({ ...p, contactEmail: e.target.value }))}
                className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47]"
              />
            </div>
          </div>
        </section>

        <section className="bg-white border border-[#E2DAC6] rounded-md p-5 space-y-4 text-xs">
          <h3 className="font-serif-heading text-base font-semibold text-[#172E47] pb-2 border-b border-[#EFECE4]">
            Illustrative Rates & RD Penalty Configuration
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Savings (% p.a.)</label>
              <input
                type="number"
                step="0.05"
                value={form.savingsInterestRate}
                onChange={(e) => setForm((p) => ({ ...p, savingsInterestRate: e.target.value }))}
                className="w-full px-3 py-2 font-mono border border-[#D8D1C0] rounded"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">
                Senior Citizen (% p.a.)
              </label>
              <input
                type="number"
                step="0.05"
                value={form.seniorCitizenSavingsInterestRate}
                onChange={(e) =>
                  setForm((p) => ({ ...p, seniorCitizenSavingsInterestRate: e.target.value }))
                }
                className="w-full px-3 py-2 font-mono border border-[#D8D1C0] rounded"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">
                Lien Percentage (% / mo)
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                value={form.savingsLienInterestRate}
                onChange={(e) =>
                  setForm((p) => ({ ...p, savingsLienInterestRate: e.target.value }))
                }
                className="w-full px-3 py-2 font-mono border border-[#D8D1C0] rounded"
              />
              <p className="text-[10px] text-[#5C6B7C] mt-0.5">
                Applied to SB, MD &amp; RD liens (pro-rated daily/monthly/yearly).
              </p>
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">MD Rate (% p.a.)</label>
              <input
                type="number"
                step="0.05"
                value={form.mdInterestRate}
                onChange={(e) => setForm((p) => ({ ...p, mdInterestRate: e.target.value }))}
                className="w-full px-3 py-2 font-mono border border-[#D8D1C0] rounded"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">RD Rate (% p.a.)</label>
              <input
                type="number"
                step="0.05"
                value={form.rdInterestRate}
                onChange={(e) => setForm((p) => ({ ...p, rdInterestRate: e.target.value }))}
                className="w-full px-3 py-2 font-mono border border-[#D8D1C0] rounded"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">RD Missed Penalty (₹)</label>
              <input
                type="number"
                min={0}
                value={form.rdPenaltyPerMissedMonth}
                onChange={(e) =>
                  setForm((p) => ({ ...p, rdPenaltyPerMissedMonth: e.target.value }))
                }
                className="w-full px-3 py-2 font-mono border border-[#D8D1C0] rounded"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Loan Penalty (₹)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={form.loanPenaltyAmount}
                onChange={(e) =>
                  setForm((p) => ({ ...p, loanPenaltyAmount: e.target.value }))
                }
                className="w-full px-3 py-2 font-mono border border-[#D8D1C0] rounded"
              />
              <p className="text-[10px] text-[#5C6B7C] mt-0.5">
                One-click penalty amount for missed loan EMIs on Dashboard.
              </p>
            </div>
          </div>

          <div className="pt-3 border-t border-[#EFECE4]">
            <p className="font-medium text-[#172E47] mb-2">
              Staff Attendance &amp; Late Deduction Rules
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <label className="block font-medium text-[#172E47] mb-1">Check-In Time</label>
                <input
                  type="time"
                  value={form.staffShiftStartTime}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, staffShiftStartTime: e.target.value }))
                  }
                  className="w-full px-3 py-2 font-mono border border-[#D8D1C0] rounded"
                />
                <p className="text-[10px] text-[#5C6B7C] mt-0.5">
                  Late after this time + grace minutes.
                </p>
              </div>
              <div>
                <label className="block font-medium text-[#172E47] mb-1">Check-Out Time</label>
                <input
                  type="time"
                  value={form.staffShiftEndTime}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, staffShiftEndTime: e.target.value }))
                  }
                  className="w-full px-3 py-2 font-mono border border-[#D8D1C0] rounded"
                />
                <p className="text-[10px] text-[#5C6B7C] mt-0.5">
                  Daily staff shift closing time.
                </p>
              </div>
              <div>
                <label className="block font-medium text-[#172E47] mb-1">Late Grace (min)</label>
                <input
                  type="number"
                  min={0}
                  value={form.staffLateGraceMinutes}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, staffLateGraceMinutes: e.target.value }))
                  }
                  className="w-full px-3 py-2 font-mono border border-[#D8D1C0] rounded"
                />
              </div>
              <div>
                <label className="block font-medium text-[#172E47] mb-1">Late Deduction (₹)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={form.staffLateDeductionAmount}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, staffLateDeductionAmount: e.target.value }))
                  }
                  className="w-full px-3 py-2 font-mono border border-[#D8D1C0] rounded"
                />
              </div>
            </div>
          </div>

          <div className="pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <p className="font-medium text-[#172E47]">FD Schemes (Example Rates)</p>
              <div className="flex items-center gap-2">
                <label className="text-[11px] font-medium text-[#5C6B7C]">
                  FD Senior Citizen Extra (% p.a.):
                </label>
                <input
                  type="number"
                  step="0.05"
                  min="0"
                  value={form.fdSeniorCitizenBonus}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, fdSeniorCitizenBonus: e.target.value }))
                  }
                  className="w-20 px-2 py-1 bg-white border border-[#D8D1C0] rounded font-mono text-xs"
                />
              </div>
            </div>
            <div className="space-y-2">
              {schemes.map((s, idx) => (
                <div
                  key={s.id}
                  className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-center p-2.5 bg-[#F8F6EF]/60 border border-[#E2DAC6] rounded"
                >
                  <input
                    type="text"
                    value={s.name}
                    onChange={(e) =>
                      setSchemes((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x))
                      )
                    }
                    className="px-2.5 py-1.5 bg-white border border-[#D8D1C0] rounded text-xs"
                  />
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      value={s.tenureMonths}
                      onChange={(e) =>
                        setSchemes((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, tenureMonths: Number(e.target.value) || 6 } : x
                          )
                        )
                      }
                      className="w-20 px-2 py-1.5 bg-white border border-[#D8D1C0] rounded font-mono"
                    />
                    <span className="text-[#5C6B7C]">months</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10.5px] text-[#5C6B7C]">Gen:</span>
                    <input
                      type="number"
                      step="0.05"
                      value={s.rate}
                      onChange={(e) =>
                        setSchemes((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, rate: Number(e.target.value) || 0 } : x
                          )
                        )
                      }
                      className="w-20 px-2 py-1.5 bg-white border border-[#D8D1C0] rounded font-mono"
                    />
                    <span className="text-[#5C6B7C]">%</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10.5px] text-[#8C6D2E]">Sr:</span>
                    <input
                      type="number"
                      step="0.05"
                      value={
                        s.seniorRate ??
                        Math.round((s.rate + (Number(form.fdSeniorCitizenBonus) || 0)) * 100) / 100
                      }
                      onChange={(e) =>
                        setSchemes((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, seniorRate: Number(e.target.value) || 0 } : x
                          )
                        )
                      }
                      className="w-20 px-2 py-1.5 bg-white border border-[#D8D1C0] rounded font-mono"
                    />
                    <span className="text-[#5C6B7C]">%</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-[#EFECE4]">
            <div className="mb-3">
              <p className="font-medium text-[#172E47]">
                Add Member Form — Required Fields (Applies to All Roles)
              </p>
              <p className="text-[11px] text-[#5C6B7C] mt-0.5">
                Toggle which fields are mandatory when Admin, Staff, or Agents register a new
                member. Full Name, Login Email, and Password are always required.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {(
                [
                  { key: 'fatherOrSpouseName', label: "Father's / Spouse Name" },
                  { key: 'mobile', label: 'Mobile Number' },
                  { key: 'address', label: 'Address Line 1 & City' },
                  { key: 'pinCode', label: 'PIN Code' },
                  { key: 'aadhaarNumber', label: 'Aadhaar Number' },
                  { key: 'panNumber', label: 'PAN Number' },
                  { key: 'nomineeName', label: 'Nominee Name' },
                  { key: 'nomineeMobile', label: 'Nominee Mobile' },
                ] as { key: keyof MemberFormRequiredConfig; label: string }[]
              ).map(({ key, label }) => {
                const enabled = reqFields[key];
                return (
                  <label
                    key={key}
                    className="flex items-center justify-between gap-2 px-3 py-2 bg-[#F8F6EF]/70 border border-[#E2DAC6] rounded cursor-pointer hover:border-[#B99A55]"
                  >
                    <span className="text-[#172E47] font-medium">{label}</span>
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={(e) =>
                        setReqFields((prev) => ({ ...prev, [key]: e.target.checked }))
                      }
                      className="rounded border-[#D8D1C0] text-[#172E47]"
                    />
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-medium text-white bg-[#172E47] hover:bg-[#1E3A5A] rounded"
            >
              <Save className="w-3.5 h-3.5" />
              Save Configuration
            </button>
          </div>
        </section>
      </form>

      {/* LocalStorage Backup / Restore / Reset */}
      <section className="bg-white border border-[#E2DAC6] rounded-md p-5 space-y-4">
        <h3 className="font-serif-heading text-base font-semibold text-[#172E47] pb-2 border-b border-[#EFECE4]">
          LocalStorage Backup, Restore & Data Reset
        </h3>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleBackupDownload}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#172E47] bg-[#F8F6EF] border border-[#E2DAC6] hover:border-[#B99A55] rounded"
          >
            <Download className="w-3.5 h-3.5" />
            Download JSON Backup
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(e) => handleRestoreFile(e.target.files?.[0] ?? null)}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#172E47] bg-white border border-[#DED8C9] hover:bg-[#F8F6EF] rounded"
          >
            <Upload className="w-3.5 h-3.5" />
            Restore from JSON
          </button>
          <button
            type="button"
            onClick={() => setConfirmClearTxns(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#991B1B] bg-white border border-[#DC2626]/40 hover:bg-[#FEF2F2] rounded"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear All Transactions
          </button>
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#991B1B] bg-white border border-[#DC2626]/40 hover:bg-[#FEF2F2] rounded"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Clear All Records
          </button>
        </div>
      </section>

      <PasswordConfirmDialog
        open={confirmClearTxns}
        onClose={() => setConfirmClearTxns(false)}
        onConfirm={(password) => clearAllTransactions(password)}
        title="Clear All Transactions?"
        description="This will permanently delete all transaction history and reset the transaction counter to 0 in Firebase Realtime DB and local storage while keeping members, staff, and accounts. Enter your Admin password to confirm."
        confirmLabel="Clear Transactions"
      />

      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        onConfirm={resetDemoData}
        title="Clear All Records?"
        description="This will permanently erase all current LocalStorage records (members, accounts, and transactions) and start with an empty database."
        confirmLabel="Clear All"
        destructive
      />
    </div>
  );
};
