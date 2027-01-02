import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface AttendanceQRCodeProps {
  staffId: string;
  staffName: string;
  staffRole?: string;
  size?: number;
}

export const AttendanceQRCode: React.FC<AttendanceQRCodeProps> = ({
  staffId,
  staffName,
  staffRole,
  size = 220,
}) => {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(`RP-ATTENDANCE:${staffId}`, {
      width: size,
      margin: 2,
      color: {
        dark: '#172E47',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [staffId, size]);

  return (
    <div className="flex flex-col items-center p-4 bg-white border border-[#E2DAC6] rounded-lg">
      {dataUrl ? (
        <img
          src={dataUrl}
          alt={`Attendance QR for ${staffName}`}
          width={size}
          height={size}
          className="rounded"
        />
      ) : (
        <div
          style={{ width: size, height: size }}
          className="flex items-center justify-center bg-[#F8F6EF] text-xs text-[#5C6B7C] rounded"
        >
          Generating QR...
        </div>
      )}
      <p className="mt-2 font-semibold text-sm text-[#172E47]">{staffName}</p>
      <p className="font-mono text-xs text-[#8C6D2E]">
        {staffId} · {staffRole ?? 'Staff'}
      </p>
    </div>
  );
};
