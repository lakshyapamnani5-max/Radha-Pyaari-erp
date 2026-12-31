export function formatINR(amount: number, showDecimals = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(safe);
}

export function formatINRCompact(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(2)} Cr`;
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(2)} L`;
  return formatINR(amount);
}

export function formatDate(dateStr?: string): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(dateStr?: string): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function todayISO(): string {
  return new Date().toISOString().split('T')[0];
}

export function localDateISO(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatTimeExact(dateStr?: string): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

export function formatShiftTime12h(hhmm?: string): string {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return hhmm || '—';
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${mStr} ${suffix}`;
}

export function formatDurationBetween(startIso?: string, endIso?: string): string {
  if (!startIso || !endIso) return '—';
  const s = new Date(startIso).getTime();
  const e = new Date(endIso).getTime();
  if (Number.isNaN(s) || Number.isNaN(e) || e <= s) return '—';
  const totalMins = Math.round((e - s) / 60000);
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
}

export function addMonthsISO(startDate: string, months: number): string {
  const d = new Date(startDate);
  if (Number.isNaN(d.getTime())) return startDate;
  d.setMonth(d.getMonth() + months);
  return d.toISOString().split('T')[0];
}

export function addDaysISO(startDate: string, days: number): string {
  const d = new Date(startDate);
  if (Number.isNaN(d.getTime())) return startDate;
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

export function calculateLienEndDate(
  startDate: string,
  tenureValue: number,
  tenureUnit: 'Days' | 'Weeks' | 'Months' | 'Years'
): string {
  const val = Math.max(1, Math.round(Number(tenureValue) || 1));
  if (tenureUnit === 'Days') return addDaysISO(startDate, val);
  if (tenureUnit === 'Weeks') return addDaysISO(startDate, val * 7);
  if (tenureUnit === 'Years') return addMonthsISO(startDate, val * 12);
  return addMonthsISO(startDate, val);
}

export function calculateLienTenureInterest(
  amount: number,
  monthlyRatePct: number,
  tenureValue: number = 1,
  tenureUnit: 'Days' | 'Weeks' | 'Months' | 'Years' = 'Months'
): number {
  const val = Math.max(1, Number(tenureValue) || 1);
  const monthsFactor =
    tenureUnit === 'Days'
      ? val / 30
      : tenureUnit === 'Weeks'
      ? (val * 7) / 30
      : tenureUnit === 'Years'
      ? val * 12
      : val;
  return Math.round(((amount * monthlyRatePct) / 100) * monthsFactor * 100) / 100;
}

export function formatLienTenure(
  tenureValue?: number,
  tenureUnit?: 'Days' | 'Weeks' | 'Months' | 'Years'
): string {
  if (!tenureValue || !tenureUnit) return '';
  const unitLabel =
    tenureValue === 1
      ? tenureUnit.slice(0, -1)
      : tenureUnit;
  return `${tenureValue} ${unitLabel}`;
}

export function maskAadhaar(aadhaar: string): string {
  const clean = aadhaar.replace(/\D/g, '');
  if (clean.length < 4) return 'XXXX XXXX XXXX';
  return `XXXX XXXX ${clean.slice(-4)}`;
}

export function maskPAN(pan: string): string {
  const clean = pan.toUpperCase().trim();
  if (clean.length < 4) return 'XXXXX0000X';
  return `${clean.slice(0, 2)}XXX${clean.slice(5, 9)}X`;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'RP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function exportToCSV(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function formatAddress(m: {
  houseNo: string;
  street: string;
  area: string;
  city: string;
  state: string;
  pinCode: string;
}): string {
  return [m.houseNo, m.street, m.area, `${m.city}, ${m.state} - ${m.pinCode}`]
    .filter(Boolean)
    .join(', ');
}

export function formatDateDDMMYYYY(dateStr?: string): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function numberToIndianWords(num: number): string {
  const n = Math.floor(Math.abs(Number(num) || 0));
  if (n === 0) return 'ZERO';
  const ones = [
    '',
    'ONE',
    'TWO',
    'THREE',
    'FOUR',
    'FIVE',
    'SIX',
    'SEVEN',
    'EIGHT',
    'NINE',
    'TEN',
    'ELEVEN',
    'TWELVE',
    'THIRTEEN',
    'FOURTEEN',
    'FIFTEEN',
    'SIXTEEN',
    'SEVENTEEN',
    'EIGHTEEN',
    'NINETEEN',
  ];
  const tens = ['', '', 'TWENTY', 'THIRTY', 'FORTY', 'FIFTY', 'SIXTY', 'SEVENTY', 'EIGHTY', 'NINETY'];
  const twoDigits = (val: number): string => {
    if (val < 20) return ones[val];
    return `${tens[Math.floor(val / 10)]}${val % 10 ? ' ' + ones[val % 10] : ''}`;
  };
  const threeDigits = (val: number): string => {
    const h = Math.floor(val / 100);
    const rem = val % 100;
    return `${h ? ones[h] + ' HUNDRED' : ''}${h && rem ? ' ' : ''}${rem ? twoDigits(rem) : ''}`;
  };

  const parts: string[] = [];
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const rest = n % 1000;

  if (crore) parts.push(`${twoDigits(crore)} CRORE`);
  if (lakh) parts.push(`${twoDigits(lakh)} LAKH`);
  if (thousand) parts.push(`${twoDigits(thousand)} THOUSAND`);
  if (rest) parts.push(threeDigits(rest));

  return parts.join(' ');
}
