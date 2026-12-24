import React, { useRef, useState } from 'react';
import { Printer, X, Download, FileDown } from 'lucide-react';
import html2pdf from 'html2pdf.js';
import { BrandLogo } from './BrandLogo';
import { useApp } from '../../context/AppContext';
import { formatDateTime } from '../../services/format';

export interface PrintDocumentRow {
  label: string;
  value: string;
  mono?: boolean;
  emphasis?: boolean;
}

export interface PrintTableData {
  headers: string[];
  rows: { cells: string[]; rightAlign?: number[] }[];
}

export interface PrintPayload {
  title: string;
  referenceNo?: string;
  subtitle?: string;
  issuedAt?: string;
  rows?: PrintDocumentRow[];
  table?: PrintTableData;
  amountHighlight?: { label: string; value: string };
  footerNote?: string;
  fileName?: string;
  onExportCSV?: () => void;
}

export async function downloadElementAsPDF(
  element: HTMLElement,
  filename = 'document.pdf'
): Promise<void> {
  const safeName = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
  await html2pdf()
    .set({
      margin: 8,
      filename: safeName,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true, logging: false },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
    })
    .from(element)
    .save();
}

export const PrintableLetterhead = React.forwardRef<HTMLDivElement, { doc: PrintPayload }>(
  ({ doc }, ref) => {
    const { db } = useApp();
    return (
      <div ref={ref} className="p-6 md:p-8 bg-white text-[#172E47]">
        <div className="border-b-2 border-[#172E47] pb-4 mb-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <BrandLogo size="lg" />
            <div>
              <h1 className="font-serif-heading text-xl font-semibold text-[#172E47] leading-tight">
                {db.settings.societyName}
              </h1>
              <p className="text-xs text-[#5C6B7C] mt-0.5">{db.settings.branchAddress}</p>
              <p className="text-xs text-[#5C6B7C] tabular-nums">
                Reg: {db.settings.registrationNo} · {db.settings.contactPhone} ·{' '}
                {db.settings.contactEmail}
              </p>
            </div>
          </div>
          <div className="text-right shrink-0">
            <p className="font-serif-heading text-base font-semibold text-[#172E47]">
              {doc.title}
            </p>
            {doc.referenceNo && (
              <p className="font-mono text-xs text-[#8C6D2E] mt-0.5">{doc.referenceNo}</p>
            )}
            <p className="text-[11px] text-[#5C6B7C] mt-0.5">
              {formatDateTime(doc.issuedAt ?? new Date().toISOString())}
            </p>
          </div>
        </div>

        {doc.subtitle && <p className="text-xs text-[#5C6B7C] mb-4">{doc.subtitle}</p>}

        {doc.amountHighlight && (
          <div className="mb-5 p-4 bg-[#F8F6EF] border border-[#E2DAC6] rounded flex items-center justify-between">
            <span className="text-xs font-medium text-[#5C6B7C]">
              {doc.amountHighlight.label}
            </span>
            <span className="font-serif-heading text-2xl font-semibold text-[#172E47] tabular-nums">
              {doc.amountHighlight.value}
            </span>
          </div>
        )}

        {doc.rows && doc.rows.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2.5 mb-6 border border-[#E2DAC6] rounded p-4">
            {doc.rows.map((row, idx) => (
              <div
                key={idx}
                className="flex items-baseline justify-between gap-3 py-1 border-b border-[#EFECE4] last:border-b-0"
              >
                <span className="text-xs text-[#5C6B7C]">{row.label}</span>
                <span
                  className={`text-xs text-right ${
                    row.mono ? 'font-mono tabular-nums' : ''
                  } ${row.emphasis ? 'font-semibold text-[#172E47]' : 'text-[#172E47]'}`}
                >
                  {row.value}
                </span>
              </div>
            ))}
          </div>
        )}

        {doc.table && (
          <div className="overflow-x-auto mb-6 border border-[#E2DAC6] rounded">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8F6EF] border-b border-[#E2DAC6]">
                  {doc.table.headers.map((h, i) => (
                    <th
                      key={i}
                      className="px-3 py-2 text-[11px] font-semibold text-[#172E47] whitespace-nowrap"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4]">
                {doc.table.rows.map((r, rIdx) => (
                  <tr key={rIdx}>
                    {r.cells.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        className={`px-3 py-2 text-xs text-[#172E47] tabular-nums ${
                          r.rightAlign?.includes(cIdx) ? 'text-right font-mono' : ''
                        }`}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-8 pt-4 border-t border-[#E2DAC6] flex items-end justify-between gap-4">
          <p className="text-[11px] text-[#5C6B7C] max-w-md leading-relaxed">
            {doc.footerNote ??
              'This is a computer-generated receipt/statement issued by the society. Retain for your records.'}
          </p>
          <div className="text-center shrink-0">
            <div className="w-40 border-b border-[#172E47] mb-1 h-7" />
            <p className="text-[11px] font-medium text-[#172E47]">Authorized Signatory</p>
            <p className="text-[10px] text-[#5C6B7C]">{db.settings.societyShortName}</p>
          </div>
        </div>
      </div>
    );
  }
);

interface PrintModalProps {
  doc: PrintPayload | null;
  onClose: () => void;
}

export const PrintModal: React.FC<PrintModalProps> = ({ doc, onClose }) => {
  const printRef = useRef<HTMLDivElement>(null);
  const [downloading, setDownloading] = useState(false);
  if (!doc) return null;

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPDF = async () => {
    if (!printRef.current || downloading) return;
    setDownloading(true);
    try {
      const defaultName =
        doc.fileName ||
        `${doc.title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${doc.referenceNo ?? 'doc'}.pdf`;
      await downloadElementAsPDF(printRef.current, defaultName);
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
        {/* Controls (hidden on print) */}
        <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-[#E2DAC6] bg-[#F8F6EF] no-print shrink-0">
          <span className="text-xs font-medium text-[#5C6B7C]">
            Print preview · Download PDF or print
          </span>
          <div className="flex items-center gap-2 shrink-0">
            {doc.onExportCSV && (
              <button
                type="button"
                onClick={doc.onExportCSV}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#172E47] bg-white border border-[#DED8C9] rounded hover:bg-[#F8F6EF] whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
            )}
            <button
              type="button"
              disabled={downloading}
              onClick={handleDownloadPDF}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-[#172E47] bg-white border border-[#172E47] rounded hover:bg-[#F8F6EF] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <FileDown className="w-3.5 h-3.5" />
              {downloading ? 'Generating…' : 'Download PDF'}
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#172E47] rounded hover:bg-[#1E3A5A] whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              Print
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close print preview"
              className="p-1.5 text-[#5C6B7C] hover:text-[#172E47] rounded"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Letterhead Document */}
        <div className="overflow-y-auto flex-1 bg-white">
          <PrintableLetterhead ref={printRef} doc={doc} />
        </div>
      </div>
    </div>
  );
};
