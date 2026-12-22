import React, { useEffect, useState } from 'react';
import { CheckCircle2, Upload, FileText, Wallet, ArrowLeft, ShieldAlert } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { KycStatus, Member, MemberCategory, MemberStatus, MembershipType, StaffStatus, UserRole } from '../../types';
import { DEFAULT_MEMBER_FORM_REQUIRED_FIELDS, nextMemberId } from '../../services/storage';
import { todayISO } from '../../services/format';
import { KycDocKey, saveKycDocToFirestore } from '../../services/firebaseSync';

interface AddMemberPageProps {
  onComplete: () => void;
  onOpenSavings: (memberId: string) => void;
}

interface PreviewEntry {
  name: string;
  url: string;
  isImage: boolean;
  file: File;
}

type PreviewMap = Partial<Record<KycDocKey, PreviewEntry>>;

export const AddMemberPage: React.FC<AddMemberPageProps> = ({
  onComplete,
  onOpenSavings,
}) => {
  const { db, session, registerMember, notify } = useApp();
  const previewMemberId = nextMemberId(db).id;
  const reqFields = {
    ...DEFAULT_MEMBER_FORM_REQUIRED_FIELDS,
    ...(db.settings.memberFormRequiredFields ?? {}),
  };

  const [createdMember, setCreatedMember] = useState<Member | null>(null);
  const [createdPassword, setCreatedPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [previews, setPreviews] = useState<PreviewMap>({});
  const [submitting, setSubmitting] = useState(false);

  // Cleanup ObjectURLs on unmount
  useEffect(() => {
    return () => {
      Object.values(previews).forEach((p) => p && URL.revokeObjectURL(p.url));
    };
  }, [previews]);

  const [form, setForm] = useState({
    // A. Personal
    fullName: '',
    fatherOrSpouseName: '',
    dob: '1990-01-15',
    gender: 'Male' as 'Male' | 'Female' | 'Other',
    maritalStatus: 'Married' as 'Single' | 'Married' | 'Widowed' | 'Divorced',
    occupation: '',
    annualIncome: '450000',
    // B. Contact
    mobile: '',
    altMobile: '',
    email: '',
    houseNo: '',
    street: '',
    area: '',
    city: 'Jaipur',
    state: 'Rajasthan',
    pinCode: '',
    // C. KYC (synthetic)
    aadhaarNumber: '',
    panNumber: '',
    kycStatus: KycStatus.Verified,
    // D. Nominee
    nomineeName: '',
    nomineeRelationship: 'Spouse',
    nomineeDob: '1992-05-10',
    nomineeGender: 'Female' as 'Male' | 'Female' | 'Other',
    nomineeMobile: '',
    nomineeAddress: '',
    // E. Membership
    membershipType: MembershipType.Individual,
    memberCategory: MemberCategory.General,
    joiningDate: todayISO(),
    status: MemberStatus.Active,
    assignedStaffId: session?.role === UserRole.Staff ? session.userId : '',
    // F. Login
    password: '',
    confirmPassword: '',
  });

  const handleFile = (key: keyof PreviewMap, file: File | null) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setErrors((p) => ({ ...p, [key]: 'File must be under 5 MB.' }));
      return;
    }
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (!allowed.includes(file.type)) {
      setErrors((p) => ({ ...p, [key]: 'Only JPG, PNG, WebP, or PDF allowed.' }));
      return;
    }
    setErrors((p) => {
      const next = { ...p };
      delete next[key];
      return next;
    });
    if (previews[key]) URL.revokeObjectURL(previews[key]!.url);
    setPreviews((p) => ({
      ...p,
      [key]: {
        name: file.name,
        url: URL.createObjectURL(file),
        isImage: file.type.startsWith('image/'),
        file,
      },
    }));
  };

  const validate = (): boolean => {
    const e: Record<string, string> = {};
    if (form.fullName.trim().length < 2) e.fullName = 'Enter member full name.';
    if (reqFields.fatherOrSpouseName && !form.fatherOrSpouseName.trim()) {
      e.fatherOrSpouseName = 'Required.';
    }
    if (form.mobile.trim()) {
      if (!/^\d{10}$/.test(form.mobile.trim())) e.mobile = 'Enter a valid 10-digit mobile number.';
    } else if (reqFields.mobile) {
      e.mobile = 'Enter a valid 10-digit mobile number.';
    }
    const normalizedEmail = form.email.trim().toLowerCase();
    if (!normalizedEmail) {
      e.email = 'Email is required for member login.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      e.email = 'Enter a valid email address.';
    } else if (
      db.members.some((m) => (m.email || '').trim().toLowerCase() === normalizedEmail)
    ) {
      e.email = 'A member with this email is already registered.';
    }
    if (reqFields.address && (!form.houseNo.trim() || !form.city.trim())) {
      e.address = 'Address Line 1 and city are required.';
    }
    if (form.pinCode.trim()) {
      if (!/^\d{6}$/.test(form.pinCode.trim())) e.pinCode = 'Enter 6-digit PIN code.';
    } else if (reqFields.pinCode) {
      e.pinCode = 'Enter 6-digit PIN code.';
    }
    const cleanAadhaar = form.aadhaarNumber.replace(/\s/g, '');
    if (cleanAadhaar) {
      if (!/^\d{12}$/.test(cleanAadhaar)) e.aadhaarNumber = 'Enter a valid 12-digit Aadhaar number.';
    } else if (reqFields.aadhaarNumber) {
      e.aadhaarNumber = 'Enter a valid 12-digit Aadhaar number.';
    }
    if (form.panNumber.trim()) {
      if (!/^[A-Z]{5}\d{4}[A-Z]$/i.test(form.panNumber.trim())) {
        e.panNumber = 'Enter a valid PAN format (e.g. ABCDE1234F).';
      }
    } else if (reqFields.panNumber) {
      e.panNumber = 'Enter a valid PAN format (e.g. ABCDE1234F).';
    }
    if (reqFields.nomineeName && !form.nomineeName.trim()) {
      e.nomineeName = 'Nominee full name required.';
    }
    if (form.nomineeMobile.trim()) {
      if (!/^\d{10}$/.test(form.nomineeMobile.trim())) {
        e.nomineeMobile = 'Enter 10-digit nominee mobile.';
      }
    } else if (reqFields.nomineeMobile) {
      e.nomineeMobile = 'Enter 10-digit nominee mobile.';
    }
    if (form.password.length < 6) e.password = 'Minimum 6 characters.';
    if (form.password !== form.confirmPassword) e.confirmPassword = 'Passwords do not match.';

    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!validate()) {
      notify('Please fix the highlighted fields.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const res = await registerMember(
        {
          fullName: form.fullName.trim(),
          fatherOrSpouseName: form.fatherOrSpouseName.trim(),
          dob: form.dob,
          gender: form.gender,
          maritalStatus: form.maritalStatus,
          occupation: form.occupation.trim() || 'Self-Employed',
          annualIncome: Number(form.annualIncome) || 0,
          mobile: form.mobile.trim(),
          altMobile: form.altMobile.trim() || undefined,
          email: form.email.trim().toLowerCase(),
          houseNo: form.houseNo.trim(),
          street: form.street.trim(),
          area: form.area.trim(),
          city: form.city.trim(),
          state: form.state.trim(),
          pinCode: form.pinCode.trim(),
          aadhaarNumber: form.aadhaarNumber.replace(/\s/g, ''),
          panNumber: form.panNumber.trim().toUpperCase(),
          kycStatus: form.kycStatus,
          kycDocs: {
            aadhaarFileName: previews.aadhaar?.name,
            panFileName: previews.pan?.name,
            addressProofFileName: previews.addressProof?.name,
            photoFileName: previews.photo?.name,
            signatureFileName: previews.signature?.name,
          },
          nominee: {
            fullName: form.nomineeName.trim(),
            relationship: form.nomineeRelationship,
            dob: form.nomineeDob,
            gender: form.nomineeGender,
            mobile: form.nomineeMobile.trim(),
            address:
              form.nomineeAddress.trim() ||
              `${form.houseNo}, ${form.street}, ${form.city}, ${form.state} - ${form.pinCode}`,
          },
          membershipType: form.membershipType,
          memberCategory: form.memberCategory,
          joiningDate: form.joiningDate,
          status: form.status,
          assignedStaffId: form.assignedStaffId || undefined,
          assignedStaffName: form.assignedStaffId
            ? db.staff.find((s) => s.id === form.assignedStaffId)?.fullName
            : undefined,
        },
        form.password
      );

      if (!res.ok || !res.member) {
        notify(res.error || 'Could not register member.', 'error');
        return;
      }

      const member = res.member;

      const uploadEntries = (Object.entries(previews) as [KycDocKey, PreviewEntry | undefined][]).filter(
        (entry): entry is [KycDocKey, PreviewEntry] => Boolean(entry[1])
      );

      let uploadedCount = 0;
      const failedDocs: string[] = [];
      for (const [docKey, entry] of uploadEntries) {
        try {
          await saveKycDocToFirestore(member.id, docKey, entry.file);
          uploadedCount += 1;
        } catch (err) {
          failedDocs.push(
            `${docKey} (${err instanceof Error ? err.message : 'upload failed'})`
          );
        }
      }

      setCreatedPassword(form.password);
      setCreatedMember(member);
      if (failedDocs.length > 0) {
        notify(
          `Member ${member.id} saved to Auth & Realtime DB, but some KYC files failed in Firestore: ${failedDocs.join(', ')}`,
          'error'
        );
      } else if (uploadedCount > 0) {
        notify(
          `Member ${member.id} created in Firebase Auth & Realtime DB (${uploadedCount} KYC file(s) in Firestore).`
        );
      } else {
        notify(`Member ${member.id} created in Firebase Auth & Realtime DB.`);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (createdMember) {
    return (
      <div className="max-w-2xl mx-auto bg-white border border-[#E2DAC6] rounded-md p-8 text-center animate-fade-in">
        <div className="w-14 h-14 mx-auto rounded-md bg-[#F8F6EF] border border-[#B99A55] flex items-center justify-center text-[#166534] mb-4">
          <CheckCircle2 className="w-7 h-7" />
        </div>
        <h2 className="font-serif-heading text-2xl font-semibold text-[#172E47]">
          Member Registration Complete
        </h2>
        <p className="text-sm text-[#5C6B7C] mt-1.5">
          Member profile and Mobile Banking login credentials have been created.
        </p>

        <div className="mt-6 text-left bg-[#F8F6EF] border border-[#E2DAC6] rounded p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <p className="text-[#5C6B7C]">Member ID</p>
            <p className="font-mono text-sm font-semibold text-[#172E47]">{createdMember.id}</p>
          </div>
          <div>
            <p className="text-[#5C6B7C]">Full Name</p>
            <p className="text-sm font-semibold text-[#172E47]">{createdMember.fullName}</p>
          </div>
          <div>
            <p className="text-[#5C6B7C]">Login Email</p>
            <p className="font-mono text-sm font-semibold text-[#172E47] break-all">
              {createdMember.email}
            </p>
          </div>
          <div>
            <p className="text-[#5C6B7C]">Mobile Banking Password</p>
            <p className="font-mono text-sm font-semibold text-[#8C6D2E]">{createdPassword}</p>
          </div>
          <div className="sm:col-span-2">
            <p className="text-[#5C6B7C]">Membership Type & KYC</p>
            <p className="text-sm text-[#172E47]">
              {createdMember.membershipType} · {createdMember.kycStatus}
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => onOpenSavings(createdMember.id)}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#172E47] hover:bg-[#1E3A5A] rounded"
          >
            <Wallet className="w-4 h-4" />
            Open Savings Account Now
          </button>
          <button
            type="button"
            onClick={onComplete}
            className="px-5 py-2.5 text-sm font-medium text-[#172E47] bg-white border border-[#DED8C9] hover:bg-[#F8F6EF] rounded"
          >
            View All Members
          </button>
        </div>
      </div>
    );
  }

  const inputCls = (err?: string) =>
    `w-full px-3 py-2 text-xs bg-white border rounded text-[#172E47] focus:outline-none focus:border-[#172E47] ${
      err ? 'border-[#DC2626]' : 'border-[#D8D1C0]'
    }`;

  const uploadCards: { key: keyof PreviewMap; label: string; accept: string }[] = [
    { key: 'aadhaar', label: 'Aadhaar Document', accept: 'image/*,.pdf' },
    { key: 'pan', label: 'PAN Document', accept: 'image/*,.pdf' },
    { key: 'addressProof', label: 'Address Proof', accept: 'image/*,.pdf' },
    { key: 'photo', label: 'Member Photograph', accept: 'image/*' },
    { key: 'signature', label: 'Signature', accept: 'image/*' },
  ];

  return (
    <form onSubmit={handleSubmit} className="space-y-5 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onComplete}
            className="p-2 text-[#172E47] bg-white border border-[#E2DAC6] rounded hover:bg-[#F8F6EF]"
            aria-label="Back to members"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h2 className="font-serif-heading text-xl font-semibold text-[#172E47]">
              New Member Registration
            </h2>
            <p className="text-xs text-[#5C6B7C]">
              Auto-assigned Member ID:{' '}
              <span className="font-mono font-semibold text-[#8C6D2E]">{previewMemberId}</span>
            </p>
          </div>
        </div>
      </div>

      {/* Cloud Storage Notice */}
      <div className="flex items-start gap-2.5 px-4 py-3 bg-[#EFE7D3]/50 border border-[#B99A55]/40 rounded text-xs text-[#172E47]">
        <ShieldAlert className="w-4 h-4 text-[#8C6D2E] shrink-0 mt-0.5" />
        <span>
          <strong>Firebase Connected:</strong> Submitting creates the member login in{' '}
          <strong>Firebase Authentication</strong>, saves profile records to{' '}
          <strong>Realtime Database</strong>, and compresses/uploads KYC images (Aadhaar, PAN,
          photo, address proof, signature) to <strong>Cloud Firestore</strong>.
        </span>
      </div>

      {/* A. Personal Details */}
      <section className="bg-white border border-[#E2DAC6] rounded-md p-5">
        <h3 className="font-serif-heading text-base font-semibold text-[#172E47] pb-3 mb-4 border-b border-[#EFECE4]">
          A. Personal Details
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          <div>
            <label className="block font-medium text-[#172E47] mb-1">Full Name *</label>
            <input
              type="text"
              value={form.fullName}
              onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
              placeholder="e.g. Suresh Narayan Joshi"
              className={inputCls(errors.fullName)}
            />
            {errors.fullName && <p className="text-[11px] text-[#DC2626] mt-1">{errors.fullName}</p>}
          </div>
          <div>
            <label className="block font-medium text-[#172E47] mb-1">
              Father's / Spouse Name{reqFields.fatherOrSpouseName ? ' *' : ''}
            </label>
            <input
              type="text"
              value={form.fatherOrSpouseName}
              onChange={(e) => setForm((p) => ({ ...p, fatherOrSpouseName: e.target.value }))}
              className={inputCls(errors.fatherOrSpouseName)}
            />
            {errors.fatherOrSpouseName && (
              <p className="text-[11px] text-[#DC2626] mt-1">{errors.fatherOrSpouseName}</p>
            )}
          </div>
          <div>
            <label className="block font-medium text-[#172E47] mb-1">Date of Birth</label>
            <input
              type="date"
              value={form.dob}
              onChange={(e) => setForm((p) => ({ ...p, dob: e.target.value }))}
              className={inputCls()}
            />
          </div>
          <div>
            <label className="block font-medium text-[#172E47] mb-1">Gender</label>
            <select
              value={form.gender}
              onChange={(e) =>
                setForm((p) => ({ ...p, gender: e.target.value as 'Male' | 'Female' | 'Other' }))
              }
              className={inputCls()}
            >
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other</option>
            </select>
          </div>
          <div>
            <label className="block font-medium text-[#172E47] mb-1">Marital Status</label>
            <select
              value={form.maritalStatus}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  maritalStatus: e.target.value as 'Single' | 'Married' | 'Widowed' | 'Divorced',
                }))
              }
              className={inputCls()}
            >
              <option value="Single">Single</option>
              <option value="Married">Married</option>
              <option value="Widowed">Widowed</option>
              <option value="Divorced">Divorced</option>
            </select>
          </div>
          <div>
            <label className="block font-medium text-[#172E47] mb-1">Occupation</label>
            <input
              type="text"
              value={form.occupation}
              onChange={(e) => setForm((p) => ({ ...p, occupation: e.target.value }))}
              placeholder="Merchant, Teacher, etc."
              className={inputCls()}
            />
          </div>
          <div>
            <label className="block font-medium text-[#172E47] mb-1">Annual Income (INR)</label>
            <input
              type="number"
              min={0}
              value={form.annualIncome}
              onChange={(e) => setForm((p) => ({ ...p, annualIncome: e.target.value }))}
              className={`${inputCls()} font-mono tabular-nums`}
            />
          </div>
        </div>
      </section>

      {/* B. Contact Details */}
      <section className="bg-white border border-[#E2DAC6] rounded-md p-5">
        <h3 className="font-serif-heading text-base font-semibold text-[#172E47] pb-3 mb-4 border-b border-[#EFECE4]">
          B. Contact Details
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          <div>
            <label className="block font-medium text-[#172E47] mb-1">
              Mobile Number{reqFields.mobile ? ' *' : ''}
            </label>
            <input
              type="tel"
              maxLength={10}
              value={form.mobile}
              onChange={(e) => setForm((p) => ({ ...p, mobile: e.target.value }))}
              placeholder="9829000000"
              className={`${inputCls(errors.mobile)} font-mono`}
            />
            {errors.mobile && <p className="text-[11px] text-[#DC2626] mt-1">{errors.mobile}</p>}
          </div>
          <div>
            <label className="block font-medium text-[#172E47] mb-1">Alternate Mobile</label>
            <input
              type="tel"
              maxLength={10}
              value={form.altMobile}
              onChange={(e) => setForm((p) => ({ ...p, altMobile: e.target.value }))}
              className={`${inputCls()} font-mono`}
            />
          </div>
          <div>
            <label className="block font-medium text-[#172E47] mb-1">
              Email (used for Member Login) *
            </label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
              placeholder="member@example.com"
              className={inputCls(errors.email)}
            />
            {errors.email && <p className="text-[11px] text-[#DC2626] mt-1">{errors.email}</p>}
          </div>
          <div>
            <label className="block font-medium text-[#172E47] mb-1">
              Address Line 1{reqFields.address ? ' *' : ''}
            </label>
            <input
              type="text"
              value={form.houseNo}
              onChange={(e) => setForm((p) => ({ ...p, houseNo: e.target.value }))}
              placeholder="House / Flat No., Building"
              className={inputCls(errors.address)}
            />
          </div>
          <div>
            <label className="block font-medium text-[#172E47] mb-1">Address Line 2</label>
            <input
              type="text"
              value={form.street}
              onChange={(e) => setForm((p) => ({ ...p, street: e.target.value }))}
              placeholder="Street / Road / Colony"
              className={inputCls()}
            />
          </div>
          <div>
            <label className="block font-medium text-[#172E47] mb-1">Address Line 3</label>
            <input
              type="text"
              value={form.area}
              onChange={(e) => setForm((p) => ({ ...p, area: e.target.value }))}
              placeholder="Area / Locality / Landmark"
              className={inputCls()}
            />
          </div>
          <div>
            <label className="block font-medium text-[#172E47] mb-1">
              City{reqFields.address ? ' *' : ''}
            </label>
            <input
              type="text"
              value={form.city}
              onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
              className={inputCls(errors.address)}
            />
          </div>
          <div>
            <label className="block font-medium text-[#172E47] mb-1">State</label>
            <input
              type="text"
              value={form.state}
              onChange={(e) => setForm((p) => ({ ...p, state: e.target.value }))}
              className={inputCls()}
            />
          </div>
          <div>
            <label className="block font-medium text-[#172E47] mb-1">
              PIN Code{reqFields.pinCode ? ' *' : ''}
            </label>
            <input
              type="text"
              maxLength={6}
              value={form.pinCode}
              onChange={(e) => setForm((p) => ({ ...p, pinCode: e.target.value }))}
              placeholder="302001"
              className={`${inputCls(errors.pinCode)} font-mono`}
            />
            {errors.pinCode && <p className="text-[11px] text-[#DC2626] mt-1">{errors.pinCode}</p>}
          </div>
        </div>
      </section>

      {/* C. KYC Details */}
      <section className="bg-white border border-[#E2DAC6] rounded-md p-5">
        <h3 className="font-serif-heading text-base font-semibold text-[#172E47] pb-3 mb-4 border-b border-[#EFECE4]">
          C. KYC Details
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs mb-4">
          <div>
            <label className="block font-medium text-[#172E47] mb-1">
              Aadhaar Number{reqFields.aadhaarNumber ? ' *' : ''}
            </label>
            <input
              type="text"
              maxLength={12}
              value={form.aadhaarNumber}
              onChange={(e) => setForm((p) => ({ ...p, aadhaarNumber: e.target.value }))}
              placeholder="12-digit Aadhaar"
              className={`${inputCls(errors.aadhaarNumber)} font-mono`}
            />
            {errors.aadhaarNumber && (
              <p className="text-[11px] text-[#DC2626] mt-1">{errors.aadhaarNumber}</p>
            )}
          </div>
          <div>
            <label className="block font-medium text-[#172E47] mb-1">
              PAN Number{reqFields.panNumber ? ' *' : ''}
            </label>
            <input
              type="text"
              maxLength={10}
              value={form.panNumber}
              onChange={(e) => setForm((p) => ({ ...p, panNumber: e.target.value.toUpperCase() }))}
              placeholder="ABCDE1234F"
              className={`${inputCls(errors.panNumber)} font-mono uppercase`}
            />
            {errors.panNumber && (
              <p className="text-[11px] text-[#DC2626] mt-1">{errors.panNumber}</p>
            )}
          </div>
          <div>
            <label className="block font-medium text-[#172E47] mb-1">Initial KYC Status</label>
            <select
              value={form.kycStatus}
              onChange={(e) => setForm((p) => ({ ...p, kycStatus: e.target.value as KycStatus }))}
              className={inputCls()}
            >
              <option value={KycStatus.Verified}>Verified</option>
              <option value={KycStatus.Pending}>Pending</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {uploadCards.map((card) => {
            const p = previews[card.key];
            return (
              <label
                key={card.key}
                className="flex flex-col items-center justify-center p-3 border border-dashed border-[#C9C1AD] hover:border-[#B99A55] bg-[#F8F6EF]/60 rounded cursor-pointer text-center min-h-[112px] transition-colors"
              >
                <input
                  type="file"
                  accept={card.accept}
                  className="hidden"
                  onChange={(e) => handleFile(card.key, e.target.files?.[0] ?? null)}
                />
                {p ? (
                  p.isImage ? (
                    <img
                      src={p.url}
                      alt={card.label}
                      className="w-14 h-14 object-cover rounded border border-[#E2DAC6] mb-1.5"
                    />
                  ) : (
                    <FileText className="w-7 h-7 text-[#172E47] mb-1.5" />
                  )
                ) : (
                  <Upload className="w-5 h-5 text-[#B99A55] mb-1.5" />
                )}
                <span className="text-[11px] font-medium text-[#172E47] leading-tight">
                  {card.label}
                </span>
                <span className="text-[10px] text-[#5C6B7C] truncate max-w-full mt-0.5">
                  {p ? p.name : 'Upload to Firestore'}
                </span>
                {errors[card.key] && (
                  <span className="text-[10px] text-[#DC2626] mt-0.5">{errors[card.key]}</span>
                )}
              </label>
            );
          })}
        </div>
      </section>

      {/* D. Nominee Details */}
      <section className="bg-white border border-[#E2DAC6] rounded-md p-5">
        <h3 className="font-serif-heading text-base font-semibold text-[#172E47] pb-3 mb-4 border-b border-[#EFECE4]">
          D. Nominee Details
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          <div>
            <label className="block font-medium text-[#172E47] mb-1">
              Nominee Full Name{reqFields.nomineeName ? ' *' : ''}
            </label>
            <input
              type="text"
              value={form.nomineeName}
              onChange={(e) => setForm((p) => ({ ...p, nomineeName: e.target.value }))}
              className={inputCls(errors.nomineeName)}
            />
            {errors.nomineeName && (
              <p className="text-[11px] text-[#DC2626] mt-1">{errors.nomineeName}</p>
            )}
          </div>
          <div>
            <label className="block font-medium text-[#172E47] mb-1">Relationship</label>
            <select
              value={form.nomineeRelationship}
              onChange={(e) => setForm((p) => ({ ...p, nomineeRelationship: e.target.value }))}
              className={inputCls()}
            >
              <option value="Spouse">Spouse</option>
              <option value="Son">Son</option>
              <option value="Daughter">Daughter</option>
              <option value="Father">Father</option>
              <option value="Mother">Mother</option>
              <option value="Brother">Brother</option>
              <option value="Sister">Sister</option>
            </select>
          </div>
          <div>
            <label className="block font-medium text-[#172E47] mb-1">Date of Birth</label>
            <input
              type="date"
              value={form.nomineeDob}
              onChange={(e) => setForm((p) => ({ ...p, nomineeDob: e.target.value }))}
              className={inputCls()}
            />
          </div>
          <div>
            <label className="block font-medium text-[#172E47] mb-1">Gender</label>
            <select
              value={form.nomineeGender}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  nomineeGender: e.target.value as 'Male' | 'Female' | 'Other',
                }))
              }
              className={inputCls()}
            >
              <option value="Female">Female</option>
              <option value="Male">Male</option>
              <option value="Other">Other</option>
            </select>
          </div>
          <div>
            <label className="block font-medium text-[#172E47] mb-1">
              Nominee Mobile{reqFields.nomineeMobile ? ' *' : ''}
            </label>
            <input
              type="tel"
              maxLength={10}
              value={form.nomineeMobile}
              onChange={(e) => setForm((p) => ({ ...p, nomineeMobile: e.target.value }))}
              className={`${inputCls(errors.nomineeMobile)} font-mono`}
            />
            {errors.nomineeMobile && (
              <p className="text-[11px] text-[#DC2626] mt-1">{errors.nomineeMobile}</p>
            )}
          </div>
          <div>
            <label className="block font-medium text-[#172E47] mb-1">Nominee Address</label>
            <input
              type="text"
              value={form.nomineeAddress}
              onChange={(e) => setForm((p) => ({ ...p, nomineeAddress: e.target.value }))}
              placeholder="Leave blank to copy member address"
              className={inputCls()}
            />
          </div>
        </div>
      </section>

      {/* E & F. Membership + Login Details */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-white border border-[#E2DAC6] rounded-md p-5">
          <h3 className="font-serif-heading text-base font-semibold text-[#172E47] pb-3 mb-4 border-b border-[#EFECE4]">
            E. Membership Details
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Auto-generated ID</label>
              <input
                type="text"
                readOnly
                value={previewMemberId}
                className="w-full px-3 py-2 bg-[#F8F6EF] border border-[#E2DAC6] rounded font-mono font-semibold text-[#8C6D2E]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Membership Type</label>
              <select
                value={form.membershipType}
                onChange={(e) =>
                  setForm((p) => ({ ...p, membershipType: e.target.value as MembershipType }))
                }
                className={inputCls()}
              >
                <option value={MembershipType.Individual}>Individual</option>
                <option value={MembershipType.Joint}>Joint</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Member Category</label>
              <select
                value={form.memberCategory}
                onChange={(e) =>
                  setForm((p) => ({ ...p, memberCategory: e.target.value as MemberCategory }))
                }
                className={inputCls()}
              >
                <option value={MemberCategory.General}>General</option>
                <option value={MemberCategory.SeniorCitizen}>Senior Citizen</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Joining Date</label>
              <input
                type="date"
                value={form.joiningDate}
                onChange={(e) => setForm((p) => ({ ...p, joiningDate: e.target.value }))}
                className={inputCls()}
              />
            </div>
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm((p) => ({ ...p, status: e.target.value as MemberStatus }))}
                className={inputCls()}
              >
                <option value={MemberStatus.Active}>Active</option>
                <option value={MemberStatus.Inactive}>Inactive</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium text-[#172E47] mb-1">
                Assign to Staff / Agent
              </label>
              <select
                value={form.assignedStaffId}
                disabled={session?.role === UserRole.Staff}
                onChange={(e) => setForm((p) => ({ ...p, assignedStaffId: e.target.value }))}
                className={`${inputCls()} disabled:bg-[#F8F6EF] disabled:text-[#5C6B7C]`}
              >
                {session?.role === UserRole.Staff ? (
                  <option value={session.userId}>
                    {session.name} ({session.userId})
                  </option>
                ) : (
                  <>
                    <option value="">Unassigned / Admin Direct</option>
                    {db.staff
                      .filter((s) => s.status === StaffStatus.Active)
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.fullName} ({s.id}){s.assignedArea ? ` · ${s.assignedArea}` : ''}
                        </option>
                      ))}
                  </>
                )}
              </select>
              <p className="text-[11px] text-[#5C6B7C] mt-1">
                Assigned staff agents can view and manage only the members assigned to them.
              </p>
            </div>
          </div>
        </section>

        <section className="bg-white border border-[#E2DAC6] rounded-md p-5">
          <h3 className="font-serif-heading text-base font-semibold text-[#172E47] pb-3 mb-4 border-b border-[#EFECE4]">
            F. Member Mobile Banking Login
          </h3>
          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-medium text-[#172E47] mb-1">Login Email</label>
              <input
                type="email"
                readOnly
                value={form.email.trim().toLowerCase()}
                placeholder="Enter email in Section B above"
                className="w-full px-3 py-2 bg-[#F8F6EF] border border-[#E2DAC6] rounded font-mono text-[#172E47]"
              />
              <p className="text-[11px] text-[#5C6B7C] mt-1">
                Members sign in to Mobile Banking using this email address and password.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-[#172E47] mb-1">Initial Password *</label>
                <input
                  type="password"
                  value={form.password}
                  onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                  placeholder="Min 6 characters"
                  className={inputCls(errors.password)}
                />
                {errors.password && (
                  <p className="text-[11px] text-[#DC2626] mt-1">{errors.password}</p>
                )}
              </div>
              <div>
                <label className="block font-medium text-[#172E47] mb-1">Confirm Password *</label>
                <input
                  type="password"
                  value={form.confirmPassword}
                  onChange={(e) => setForm((p) => ({ ...p, confirmPassword: e.target.value }))}
                  className={inputCls(errors.confirmPassword)}
                />
                {errors.confirmPassword && (
                  <p className="text-[11px] text-[#DC2626] mt-1">{errors.confirmPassword}</p>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>

      <div className="flex items-center justify-end gap-3 pt-2">
        <button
          type="button"
          onClick={onComplete}
          className="px-5 py-2.5 text-sm font-medium text-[#172E47] bg-white border border-[#DED8C9] hover:bg-[#F8F6EF] rounded"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="px-6 py-2.5 text-sm font-semibold text-white bg-[#172E47] hover:bg-[#1E3A5A] rounded disabled:opacity-60"
        >
          {submitting ? 'Saving & Uploading KYC…' : 'Register Member'}
        </button>
      </div>
    </form>
  );
};
