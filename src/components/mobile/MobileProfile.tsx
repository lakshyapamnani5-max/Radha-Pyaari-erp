import React from 'react';
import { ChevronLeft, LogOut, ShieldCheck, UserRound } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Member } from '../../types';
import { useApp } from '../../context/AppContext';
import { formatAddress, formatDate, maskAadhaar, maskPAN } from '../../services/format';
import { StatusText } from '../common/StatusText';

interface MobileProfileProps {
  member: Member;
  onBack: () => void;
}

export const MobileProfile: React.FC<MobileProfileProps> = ({ member, onBack }) => {
  const { logout, notify } = useApp();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    notify('You have been logged out.', 'info');
    navigate('/login', { replace: true });
  };

  return (
    <div className="px-4 pt-3 pb-4 space-y-4">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="w-10 h-10 flex items-center justify-center rounded-xl text-[#112C48] hover:bg-[#F2EAD8]"
        >
          <ChevronLeft className="w-6 h-6" strokeWidth={2} />
        </button>
        <h1 className="font-serif-heading text-[20px] font-bold text-[#112C48]">My Profile</h1>
        <div className="w-10" />
      </div>

      {/* Member Identity Card */}
      <div className="bg-white border border-[#EAE2D0] rounded-2xl p-5 flex items-center gap-3.5 shadow-[0_2px_8px_rgba(17,44,72,0.04)]">
        <div className="w-14 h-14 rounded-full bg-[#F3E9D2] border border-[#E4D5B3] flex items-center justify-center shrink-0">
          <UserRound className="w-7 h-7 text-[#9C7A32]" strokeWidth={1.7} />
        </div>
        <div className="min-w-0">
          <h2 className="font-serif-heading text-[18px] font-bold text-[#112C48] truncate">
            {member.fullName}
          </h2>
          <p className="font-mono text-xs text-[#A88235] mt-0.5">{member.id}</p>
          <p className="text-[11px] text-[#5C6B7C] mt-0.5">
            {member.membershipType} · Joined {formatDate(member.joiningDate)}
          </p>
        </div>
      </div>

      {/* Personal & Contact */}
      <div className="bg-white border border-[#EAE2D0] rounded-2xl p-4 space-y-2.5 text-xs">
        <h3 className="font-serif-heading text-[15px] font-bold text-[#112C48] pb-2 border-b border-[#F0E9DA]">
          Personal & Contact
        </h3>
        <div className="flex justify-between gap-2">
          <span className="text-[#5C6B7C]">Mobile</span>
          <span className="font-mono text-[#112C48] font-medium">{member.mobile}</span>
        </div>
        {member.email && (
          <div className="flex justify-between gap-2">
            <span className="text-[#5C6B7C]">Email</span>
            <span className="text-[#112C48] truncate">{member.email}</span>
          </div>
        )}
        <div className="flex justify-between gap-2">
          <span className="text-[#5C6B7C]">DOB</span>
          <span className="text-[#112C48]">{formatDate(member.dob)}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-[#5C6B7C]">Occupation</span>
          <span className="text-[#112C48]">{member.occupation}</span>
        </div>
        <div className="pt-1">
          <span className="text-[#5C6B7C] block mb-0.5">Address</span>
          <span className="text-[#112C48] leading-relaxed">{formatAddress(member)}</span>
        </div>
      </div>

      {/* KYC & Nominee */}
      <div className="bg-white border border-[#EAE2D0] rounded-2xl p-4 space-y-2.5 text-xs">
        <h3 className="font-serif-heading text-[15px] font-bold text-[#112C48] pb-2 border-b border-[#F0E9DA] flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#B58E3C]" />
          KYC & Nominee (Masked)
        </h3>
        <div className="flex justify-between">
          <span className="text-[#5C6B7C]">Aadhaar</span>
          <span className="font-mono text-[#112C48]">{maskAadhaar(member.aadhaarNumber)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-[#5C6B7C]">PAN</span>
          <span className="font-mono text-[#112C48]">{maskPAN(member.panNumber)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-[#5C6B7C]">KYC Status</span>
          <StatusText status={member.kycStatus} />
        </div>
        <div className="flex justify-between pt-2 border-t border-[#F0E9DA]">
          <span className="text-[#5C6B7C]">Nominee</span>
          <span className="text-[#112C48] font-medium">
            {member.nominee.fullName} ({member.nominee.relationship})
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={handleLogout}
        className="w-full py-3.5 inline-flex items-center justify-center gap-2 text-[14px] font-semibold text-white bg-gradient-to-b from-[#1A3E63] to-[#0E2640] rounded-xl shadow-[0_6px_14px_rgba(17,44,72,0.18)]"
      >
        <LogOut className="w-4 h-4" />
        Logout
      </button>

      <div className="pt-2 pb-1 text-center text-[11px] text-[#5C6B7C]">
        <p>
          App by{' '}
          <a
            href="https://dronatech.in"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[#112C48] hover:text-[#9C7A32]"
          >
            dronatech.in
          </a>{' '}
          · Instagram:{' '}
          <a
            href="https://instagram.com/_.drona._"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[#112C48] hover:text-[#9C7A32]"
          >
            _.drona._
          </a>
        </p>
      </div>
    </div>
  );
};
