import React from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useApp();
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-20 md:bottom-5 right-4 z-[70] flex flex-col gap-2 max-w-sm w-full pointer-events-none no-print"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto flex items-start gap-2.5 px-4 py-3 rounded-md border shadow-lg text-sm bg-white animate-fade-in ${
            t.type === 'error'
              ? 'border-[#DC2626]/30 text-[#991B1B]'
              : t.type === 'info'
              ? 'border-[#B99A55]/50 text-[#172E47]'
              : 'border-[#16A34A]/30 text-[#166534]'
          }`}
        >
          {t.type === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#DC2626]" />
          ) : t.type === 'info' ? (
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#B99A55]" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#16A34A]" />
          )}
          <span className="flex-1 text-[#172E47] leading-snug">{t.message}</span>
          <button
            type="button"
            onClick={() => dismissToast(t.id)}
            aria-label="Dismiss notification"
            className="text-[#5C6B7C] hover:text-[#172E47] shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
