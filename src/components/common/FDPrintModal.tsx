import React, { useRef, useState } from 'react';
import { Printer, X, FileDown } from 'lucide-react';
import html2pdf from 'html2pdf.js';
import { FDAccount, Member } from '../../types';
import { formatAddress, formatDateDDMMYYYY, numberToIndianWords } from '../../services/format';

export interface FDReceiptData {
  fd: FDAccount;
  member?: Member;
  receiptNo: string;
}

interface FDPrintModalProps {
  data: FDReceiptData | null;
  onClose: () => void;
}

export const FDPrintModal: React.FC<FDPrintModalProps> = ({ data, onClose }) => {
  const sheetRef = useRef<HTMLDivElement>(null);
  const [downloading, setDownloading] = useState(false);

  if (!data) return null;

  const { fd, member, receiptNo } = data;
  const memberFullName = (member?.fullName || fd.memberId).toUpperCase();
  const spouseOrFather = member?.fatherOrSpouseName
    ? ` (${member.fatherOrSpouseName.toUpperCase()})`
    : '';
  const address = member ? formatAddress(member).toUpperCase() : '';
  const nomineeName = member?.nominee?.fullName ? member.nominee.fullName.toUpperCase() : '—';
  const amountWords = `RUPEES ${numberToIndianWords(fd.principalAmount)} ONLY`;
  const periodLabel =
    fd.tenureMonths % 12 === 0
      ? `${fd.tenureMonths / 12} ${fd.tenureMonths / 12 === 1 ? 'Year' : 'Years'}`
      : `${fd.tenureMonths} Months`;

  const handleDownloadA5PDF = async () => {
    if (!sheetRef.current || downloading) return;
    setDownloading(true);
    try {
      await html2pdf()
        .set({
          margin: 8,
          filename: `FD_${fd.accountNumber}_A5.pdf`,
          image: { type: 'jpeg', quality: 0.98 },
          html2canvas: { scale: 2, useCORS: true, logging: false },
          jsPDF: { unit: 'mm', format: 'a5', orientation: 'portrait' },
        })
        .from(sheetRef.current)
        .save();
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[#102236]/60 backdrop-blur-[1px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl bg-white border border-[#E2DAC6] rounded-md shadow-2xl flex flex-col max-h-[92vh] print-surface">
        {/* Controls */}
        <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-[#E2DAC6] bg-[#F8F6EF] no-print shrink-0">
          <span className="text-xs font-medium text-[#5C6B7C]">
            A5 Fixed Deposit Receipt · Pre-printed / A5 PDF format
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={downloading}
              onClick={handleDownloadA5PDF}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-[#172E47] bg-white border border-[#172E47] rounded hover:bg-[#F8F6EF] disabled:opacity-50"
            >
              <FileDown className="w-3.5 h-3.5" />
              {downloading ? 'Generating A5 PDF…' : 'Download A5 PDF'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#172E47] rounded hover:bg-[#1E3A5A]"
            >
              <Printer className="w-3.5 h-3.5" />
              Print A5
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="p-1.5 text-[#5C6B7C] hover:text-[#172E47] rounded"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Exact A5 FD Certificate Format */}
        <div className="overflow-y-auto flex-1 bg-white p-6 md:p-8">
          <div
            ref={sheetRef}
            className="bg-white text-black font-serif text-[12px] leading-snug pt-6 pb-4 px-4"
          >
            {/* Top rule + Receipt No / FD A/C No / Date */}
            <div className="border-t border-black pt-1.5 pb-3 flex items-center justify-between gap-4 italic font-bold">
              <div>Receipt No. :&nbsp;&nbsp;{receiptNo}</div>
              <div>F.D. A/C No. : {fd.accountNumber}</div>
              <div>Date : {formatDateDDMMYYYY(fd.openingDate)}</div>
            </div>

            {/* Received From */}
            <div className="grid grid-cols-[110px_1fr] gap-y-1 mb-4">
              <div className="font-bold">Received From</div>
              <div className="font-bold">
                {memberFullName}
                {spouseOrFather}
              </div>
              <div />
              <div className="font-bold">{address || '—'}</div>
            </div>

            {/* Amount in Words & Nominees */}
            <div className="grid grid-cols-[110px_1fr] gap-y-1.5 mb-4">
              <div className="font-bold">Amount in Words</div>
              <div className="font-bold">{amountWords}</div>
              <div className="font-bold">Nominees</div>
              <div className="font-bold">{nomineeName}</div>
            </div>

            {/* 6-Column Bordered Table */}
            <table className="w-full border-collapse border border-black text-center mb-2">
              <thead>
                <tr>
                  <th className="border border-black px-2 py-1.5 font-bold">Effective Date</th>
                  <th className="border border-black px-2 py-1.5 font-bold">Rate %</th>
                  <th className="border border-black px-2 py-1.5 font-bold">Period</th>
                  <th className="border border-black px-2 py-1.5 font-bold">Deposit Amount</th>
                  <th className="border border-black px-2 py-1.5 font-bold">Maturity Value</th>
                  <th className="border border-black px-2 py-1.5 font-bold">Maturity Date</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border border-black px-2 py-1.5 font-bold">
                    {formatDateDDMMYYYY(fd.openingDate)}
                  </td>
                  <td className="border border-black px-2 py-1.5 font-bold">{fd.interestRate}</td>
                  <td className="border border-black px-2 py-1.5 font-bold">{periodLabel}</td>
                  <td className="border border-black px-2 py-1.5 font-bold">
                    {fd.principalAmount}/-
                  </td>
                  <td className="border border-black px-2 py-1.5 font-bold">
                    {fd.maturityAmount}/-
                  </td>
                  <td className="border border-black px-2 py-1.5 font-bold">
                    {formatDateDDMMYYYY(fd.maturityDate)}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* PAN & AADHAR */}
            <div className="space-y-1.5 font-bold mt-2 mb-12">
              <div>PAN NO. : {(member?.panNumber || '—').toUpperCase()}</div>
              <div>AADHAR &nbsp;{member?.aadhaarNumber || '—'}</div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between font-bold pt-4">
              <div>NOT TRANSFERABLE</div>
              <div>Chairman</div>
              <div>Secretary/Cashier</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
