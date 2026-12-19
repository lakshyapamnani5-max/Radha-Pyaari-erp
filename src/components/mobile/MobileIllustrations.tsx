import React from 'react';

/** Subtle gold piggy-bank line illustration for the Navy Savings Hero Card */
export const PiggyBankGoldIcon: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <svg viewBox="0 0 80 70" fill="none" className={className} aria-hidden="true">
    {/* Coin dropping in */}
    <circle cx="42" cy="12" r="7" stroke="#D4AF63" strokeWidth="2.4" fill="#B99A55" fillOpacity="0.18" />
    <path d="M42 8.8v6.4M39.8 10.2h3.4M39.8 12.2h3.4" stroke="#E5C77E" strokeWidth="1.2" strokeLinecap="round" />
    {/* Body */}
    <path
      d="M22 36c0-9.8 9.2-17 21.5-17 11.4 0 20 6.3 21.4 15.2h3.2c2.2 0 3.9 1.7 3.9 3.9v2.2c0 2.2-1.7 3.9-3.9 3.9h-3.6c-1.8 4.2-5 7.4-9.2 9.4V60c0 1.7-1.3 3-3 3h-3.4c-1.5 0-2.8-1.1-3-2.6l-.6-4.2c-1.2.1-2.5.2-3.8.2-1.4 0-2.8-.1-4.1-.3l-.6 4.3c-.2 1.5-1.5 2.6-3 2.6H30c-1.7 0-3-1.3-3-3v-6.6C23.9 49.4 22 43 22 36Z"
      stroke="#D4AF63"
      strokeWidth="2.4"
      strokeLinejoin="round"
    />
    {/* Ear */}
    <path
      d="M52 20.5c1.5-3.2 4.6-4.5 7.5-3.3-.4 3.5-2 6-4.5 7.3"
      stroke="#D4AF63"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Tail curl */}
    <path
      d="M22 35.5c-4-.5-6.8-2.8-7.4-6-.5-2.6 1.2-4.6 3.2-3.8 1.7.7 1.9 3-.2 4.2"
      stroke="#D4AF63"
      strokeWidth="2"
      strokeLinecap="round"
    />
    {/* Slot */}
    <path d="M36 25h11" stroke="#E5C77E" strokeWidth="2.2" strokeLinecap="round" />
    {/* Eye */}
    <circle cx="57" cy="34" r="1.9" fill="#E5C77E" />
  </svg>
);

/** Faint lotus watermark for the bottom-right corner of the Navy Savings Card */
export const CardLotusWatermark: React.FC<{ className?: string }> = ({
  className = 'w-28 h-24',
}) => (
  <svg viewBox="0 0 120 90" fill="none" className={className} aria-hidden="true">
    <g stroke="#D4AF63" strokeWidth="1.2" opacity="0.28">
      <path d="M72 86c-6-18-5-38 8-54 13 16 14 36 8 54" />
      <path d="M72 86c-18-10-28-27-26-47 16 8 28 24 26 47Z" />
      <path d="M88 86c18-10 28-27 26-47-16 8-28 24-26 47Z" />
      <path d="M64 86c-22-3-38-14-44-32 18 2 35 13 44 32Z" />
      <path d="M96 86c22-3 38-14 44-32-18 2-35 13-44 32Z" />
      <path d="M40 86h80" strokeLinecap="round" />
    </g>
  </svg>
);

/** Stacked gold coins illustration for FD banner */
export const GoldCoinsBannerIcon: React.FC<{ className?: string }> = ({
  className = 'w-14 h-14',
}) => (
  <svg viewBox="0 0 72 64" fill="none" className={className} aria-hidden="true">
    {/* Back stack */}
    <ellipse cx="26" cy="20" rx="14" ry="5.5" fill="#E9CFA0" stroke="#A67E2E" strokeWidth="1.8" />
    <path d="M12 20v8c0 3 6.3 5.5 14 5.5s14-2.5 14-5.5v-8" fill="#D4B064" stroke="#A67E2E" strokeWidth="1.8" />
    <path d="M12 28v8c0 3 6.3 5.5 14 5.5s14-2.5 14-5.5v-8" fill="#C9A24E" stroke="#A67E2E" strokeWidth="1.8" />
    <path d="M12 36v8c0 3 6.3 5.5 14 5.5s14-2.5 14-5.5v-8" fill="#BC9440" stroke="#A67E2E" strokeWidth="1.8" />
    {/* Front shorter stack */}
    <ellipse cx="46" cy="36" rx="13" ry="5" fill="#F0D8A8" stroke="#A67E2E" strokeWidth="1.8" />
    <path d="M33 36v7c0 2.8 5.8 5 13 5s13-2.2 13-5v-7" fill="#D4B064" stroke="#A67E2E" strokeWidth="1.8" />
    <path d="M33 43v7c0 2.8 5.8 5 13 5s13-2.2 13-5v-7" fill="#BC9440" stroke="#A67E2E" strokeWidth="1.8" />
    {/* Rupee symbol */}
    <path d="M22 18h8M22 20.5h8M24.5 18c2 0 3.2 1 3.2 2.4 0 1.4-1.2 2.3-3.2 2.3H22l5 3" stroke="#8C6720" strokeWidth="1.3" strokeLinecap="round" />
  </svg>
);

/** Gold hand holding a rupee coin illustration for Loans banner */
export const HandRupeeBannerIcon: React.FC<{ className?: string }> = ({
  className = 'w-14 h-14',
}) => (
  <svg viewBox="0 0 72 64" fill="none" className={className} aria-hidden="true">
    {/* Coin */}
    <circle cx="40" cy="21" r="14" fill="#D4B064" stroke="#9D7628" strokeWidth="1.8" />
    <circle cx="40" cy="21" r="10.5" stroke="#F6E5B8" strokeWidth="1" />
    <text
      x="40"
      y="27"
      textAnchor="middle"
      fill="#FFFFFF"
      fontSize="16"
      fontWeight="700"
      fontFamily="Playfair Display, serif"
    >
      ₹
    </text>
    {/* Hand */}
    <path
      d="M12 46c4-3 10-5 15-4l12 3c3 .7 6-.2 9-2l6-4c2.2-1.4 5-.2 4.6 2.2-.3 1.7-1.6 3-3.2 4l-11 7c-2.6 1.6-5.8 2.2-8.8 1.6L16 50"
      fill="#B8913D"
      stroke="#8C6720"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path d="M9 44l7 2v12l-7-1V44Z" fill="#9D7628" />
  </svg>
);

/** Ornamental gold divider line under RADHA PYAARI wordmark */
export const GoldOrnamentDivider: React.FC<{ className?: string }> = ({
  className = 'w-32 h-4',
}) => (
  <svg viewBox="0 0 160 20" fill="none" className={className} aria-hidden="true">
    <path d="M8 10h54M98 10h54" stroke="#C4A053" strokeWidth="1.4" strokeLinecap="round" />
    <path d="M68 10l6-5 6 5-6 5-6-5Z" fill="#C4A053" />
    <path d="M80 10l6-5 6 5-6 5-6-5Z" fill="#C4A053" opacity="0.55" />
    <circle cx="80" cy="10" r="2.2" fill="#8C6720" />
  </svg>
);

/** Bottom sweeping navy & gold wave with lotus outline for Splash Screen */
export const SplashBottomWave: React.FC = () => (
  <div className="relative w-full overflow-hidden pointer-events-none select-none">
    {/* Lotus Line Art */}
    <svg
      viewBox="0 0 220 140"
      fill="none"
      className="w-44 h-28 absolute left-3 bottom-6 opacity-80"
      aria-hidden="true"
    >
      <g stroke="#C8A24E" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
        {/* Big lotus */}
        <path d="M76 92c-10-20-8-42 6-58 14 16 16 38 6 58Z" fill="#F6EED9" />
        <path d="M76 92c-22-12-34-30-30-52 18 10 30 28 30 52Z" fill="#F6EED9" />
        <path d="M88 92c22-12 34-30 30-52-18 10-30 28-30 52Z" fill="#F6EED9" />
        <path d="M68 92c-26-4-44-16-50-36 20 3 38 15 50 36Z" fill="#FBF8F1" />
        <path d="M96 92c26-4 44-16 50-36-20 3-38 15-50 36Z" fill="#FBF8F1" />
        <path d="M82 92v32" />
        {/* Smaller lotus right */}
        <path d="M158 118c-6-12-5-24 4-34 9 10 10 22 4 34Z" fill="#F6EED9" />
        <path d="M158 118c-14-7-20-18-18-30 10 6 18 16 18 30Z" fill="#F6EED9" />
        <path d="M166 118c14-7 20-18 18-30-10 6-18 16-18 30Z" fill="#F6EED9" />
        <path d="M162 118v18" />
      </g>
    </svg>
    <svg viewBox="0 0 400 135" className="w-full h-[125px] block" preserveAspectRatio="none">
      <path d="M0 78 C95 142, 225 45, 400 6 L400 135 L0 135 Z" fill="#C9A24E" opacity="0.28" />
      <path d="M0 95 C110 155, 240 62, 400 18 L400 135 L0 135 Z" fill="#C49A3E" />
      <path d="M0 112 C125 162, 260 72, 400 28 L400 135 L0 135 Z" fill="#102944" />
    </svg>
  </div>
);

/** Subtle heritage society building skyline SVG for the Login screen footer */
export const LoginBuildingWatermark: React.FC = () => (
  <svg
    viewBox="0 0 400 84"
    className="w-full h-20 block pointer-events-none select-none"
    preserveAspectRatio="xMidYMax slice"
    aria-hidden="true"
  >
    <path d="M0 18 C110 62, 250 72, 400 32 L400 84 L0 84 Z" fill="#EFE4C9" opacity="0.65" />
    <path d="M0 40 C120 75, 260 78, 400 46 L400 84 L0 84 Z" fill="#E3D2AC" opacity="0.7" />
    {/* Classic Heritage Building Outline Right */}
    <g stroke="#C6A45C" strokeWidth="1.2" fill="#F6EEDB" opacity="0.8">
      <rect x="260" y="34" width="112" height="50" />
      <path d="M250 34 L316 12 L382 34 Z" />
      <rect x="272" y="42" width="8" height="42" />
      <rect x="292" y="42" width="8" height="42" />
      <rect x="312" y="42" width="8" height="42" />
      <rect x="332" y="42" width="8" height="42" />
      <rect x="352" y="42" width="8" height="42" />
      {/* Small dome left */}
      <path d="M196 58 Q214 38 232 58 Z" />
      <rect x="198" y="58" width="32" height="26" />
    </g>
  </svg>
);
