import React, { useState } from 'react';
import { Download, WifiOff, Share } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../../hooks/usePWAInstall';
import { Modal } from './Modal';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'full';
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'compact',
  className = '',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center justify-center gap-1.5 font-semibold text-white bg-[#172E47] hover:bg-[#1E3A5A] rounded-xl transition-colors whitespace-nowrap shrink-0 ${
          variant === 'full' ? 'w-full py-3 px-4 text-sm' : 'py-1.5 px-3 text-xs'
        } ${className}`}
      >
        <Download className="w-3.5 h-3.5 text-[#E2C278]" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-1.5 font-medium text-[#172E47] bg-[#F4EBD7] border border-[#DFC99B] hover:bg-[#EDE0C4] rounded-xl transition-colors whitespace-nowrap shrink-0 ${
            variant === 'full' ? 'w-full py-3 px-4 text-sm' : 'py-1.5 px-3 text-xs'
          } ${className}`}
        >
          <Download className="w-3.5 h-3.5 text-[#A88235]" />
          <span>Install App</span>
        </button>

        <Modal
          open={showIOSGuide}
          onClose={() => setShowIOSGuide(false)}
          title="Install Radha Pyaari App"
          subtitle="Add to your iPhone or iPad Home Screen"
          size="sm"
        >
          <div className="space-y-3 text-sm text-[#3F4E5F] leading-relaxed">
            <p className="flex items-start gap-2.5">
              <Share className="w-4 h-4 text-[#B58E3C] shrink-0 mt-1" />
              <span>
                1. Tap the <strong>Share</strong> button in your Safari toolbar.
              </span>
            </p>
            <p className="pl-6">
              2. Scroll down and tap <strong>Add to Home Screen</strong>.
            </p>
            <p className="pl-6">
              3. Tap <strong>Add</strong> to launch Radha Pyaari like a native app.
            </p>
          </div>
        </Modal>
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed top-3 left-1/2 -translate-x-1/2 z-[80] inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#172E47] text-[#F8F6EF] text-xs font-medium shadow-lg border border-[#B99A55]/60 no-print"
    >
      <WifiOff className="w-3.5 h-3.5 text-[#E2C278]" />
      <span>Offline Mode — Working from cached app data</span>
    </div>
  );
};
