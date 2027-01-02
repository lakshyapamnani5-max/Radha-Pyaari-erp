import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { QrCode, Camera, CameraOff, CheckCircle2, AlertTriangle, ArrowLeft, Clock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { StaffAttendanceRecord } from '../types';
import { formatDateTime, todayISO } from '../services/format';

export const AttendanceScannerPage: React.FC = () => {
  const { db, markStaffAttendance } = useApp();
  const navigate = useNavigate();

  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [manualId, setManualId] = useState('');
  const [lastResult, setLastResult] = useState<{
    ok: boolean;
    message: string;
    record?: StaffAttendanceRecord;
    alreadyMarked?: boolean;
  } | null>(null);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastScanRef = useRef<{ text: string; time: number }>({ text: '', time: 0 });

  const todayAttendance = useMemo(
    () => (db.attendance ?? []).filter((a) => a.date === todayISO()),
    [db.attendance]
  );

  const handleScanText = (decodedText: string) => {
    const now = Date.now();
    if (
      lastScanRef.current.text === decodedText &&
      now - lastScanRef.current.time < 3000
    ) {
      return;
    }
    lastScanRef.current = { text: decodedText, time: now };

    const res = markStaffAttendance(decodedText);
    if (!res.ok) {
      setLastResult({ ok: false, message: res.error || 'Scan failed.' });
      return;
    }
    setLastResult({
      ok: true,
      alreadyMarked: res.alreadyMarked,
      record: res.record,
      message: res.alreadyMarked
        ? `${res.record?.staffName} is already checked in today.`
        : `Checked in ${res.record?.staffName}!`,
    });
  };

  const startScanner = async () => {
    setCameraError('');
    try {
      const scanner = new Html5Qrcode('attendance-qr-reader');
      scannerRef.current = scanner;
      setScanning(true);
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (decodedText) => {
          handleScanText(decodedText);
        },
        () => {
          // Ignore per-frame decode misses
        }
      );
    } catch (err) {
      setScanning(false);
      setCameraError(
        err instanceof Error
          ? err.message
          : 'Could not access camera. Please allow camera permission or use manual ID below.'
      );
    }
  };

  const stopScanner = async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        scannerRef.current.clear();
      } catch {
        // ignore
      }
      scannerRef.current = null;
    }
    setScanning(false);
  };

  useEffect(() => {
    return () => {
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, []);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualId.trim()) return;
    handleScanText(manualId.trim());
    setManualId('');
  };

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#172E47]">
      <header className="bg-[#172E47] text-white px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <QrCode className="w-5 h-5 text-[#D4AF37]" />
          <div>
            <h1 className="text-sm font-semibold">Attendance QR Scanner</h1>
            <p className="text-[11px] text-white/75">
              {db.settings.societyName} · {todayISO()}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs bg-white/10 hover:bg-white/20 rounded"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back
        </button>
      </header>

      <main className="max-w-xl mx-auto p-4 space-y-4">
        <div className="bg-white border border-[#E2DAC6] rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#172E47]">Scan Staff / Agent QR</h2>
            {!scanning ? (
              <button
                type="button"
                onClick={startScanner}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#172E47] hover:bg-[#1E3A5A] text-white rounded"
              >
                <Camera className="w-3.5 h-3.5" />
                Start Camera
              </button>
            ) : (
              <button
                type="button"
                onClick={stopScanner}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#991B1B] hover:bg-[#7F1D1D] text-white rounded"
              >
                <CameraOff className="w-3.5 h-3.5" />
                Stop Camera
              </button>
            )}
          </div>

          <div
            id="attendance-qr-reader"
            className="w-full min-h-[240px] bg-[#F8F6EF] border border-dashed border-[#D8D1C0] rounded overflow-hidden flex items-center justify-center text-xs text-[#5C6B7C]"
          >
            {!scanning && 'Tap "Start Camera" to scan Staff/Agent Attendance QR'}
          </div>

          {cameraError && (
            <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded px-3 py-2">
              {cameraError}
            </p>
          )}

          <form onSubmit={handleManualSubmit} className="flex gap-2 pt-1">
            <input
              type="text"
              value={manualId}
              onChange={(e) => setManualId(e.target.value)}
              placeholder="Or enter Staff ID (e.g. RP-STF-101)"
              className="flex-1 px-3 py-2 text-xs font-mono border border-[#D8D1C0] rounded"
            />
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium bg-[#8C6D2E] hover:bg-[#755A24] text-white rounded"
            >
              Mark
            </button>
          </form>
        </div>

        {lastResult && (
          <div
            className={`p-4 rounded-lg border ${
              lastResult.ok
                ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
                : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {lastResult.ok ? (
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1 text-xs">
                <p className="font-semibold text-sm">{lastResult.message}</p>
                {lastResult.record && (
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1 pt-1 text-[#172E47]">
                    <div>
                      <span className="text-[#5C6B7C]">Name:</span>{' '}
                      <strong>{lastResult.record.staffName}</strong>
                    </div>
                    <div>
                      <span className="text-[#5C6B7C]">Status:</span>{' '}
                      <strong className="text-[#166534]">{lastResult.record.status}</strong>
                    </div>
                    <div className="col-span-2">
                      <span className="text-[#5C6B7C]">Check-in Time:</span>{' '}
                      <strong className="font-mono">
                        {formatDateTime(lastResult.record.checkInTime)}
                      </strong>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="bg-white border border-[#E2DAC6] rounded-lg p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold text-[#172E47] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#8C6D2E]" />
              Today&apos;s Checked-In Staff ({todayAttendance.length})
            </h3>
          </div>
          {todayAttendance.length === 0 ? (
            <p className="text-xs text-[#5C6B7C] text-center py-4">
              No attendance scanned yet today.
            </p>
          ) : (
            <div className="divide-y divide-[#EFECE4] text-xs">
              {todayAttendance.map((att) => (
                <div key={att.id} className="py-2 flex items-center justify-between">
                  <div>
                    <p className="font-medium text-[#172E47]">{att.staffName}</p>
                    <p className="font-mono text-[11px] text-[#5C6B7C]">
                      {att.staffId} · {att.staffRole ?? 'Staff'}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="inline-block px-2 py-0.5 text-[10px] font-semibold bg-[#F0FDF4] text-[#166534] border border-[#BBF7D0] rounded">
                      {att.status}
                    </span>
                    <p className="font-mono text-[11px] text-[#5C6B7C] mt-0.5">
                      {formatDateTime(att.checkInTime)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
