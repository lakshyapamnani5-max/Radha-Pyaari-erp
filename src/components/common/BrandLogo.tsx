import React, { useState } from 'react';

interface BrandLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showBg?: boolean;
}

const SIZE_MAP = {
  sm: 'w-9 h-9',
  md: 'w-11 h-11',
  lg: 'w-16 h-16',
  xl: 'w-28 h-28',
};

export const BrandLogo: React.FC<BrandLogoProps> = ({
  className = '',
  size = 'md',
  showBg = true,
}) => {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className={`${SIZE_MAP[size]} ${
        showBg ? 'bg-[#FFFFFF] border border-[#E2DAC6]' : ''
      } rounded-md overflow-hidden flex items-center justify-center shrink-0 ${className}`}
    >
      {!failed ? (
        <img
          src="/assets/aistudio/IMG-20261213-WA0004_6e7cb0c8.jpg"
          alt="Radha Pyaari Urban Co-operative Credit Society logo"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-contain p-0.5"
        />
      ) : (
        <div className="w-full h-full bg-[#172E47] flex items-center justify-center text-[#B99A55] font-serif-heading font-semibold text-base">
          RP
        </div>
      )}
    </div>
  );
};
