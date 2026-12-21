import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  children: React.ReactNode;
  footer?: React.ReactNode;
}

const WIDTH_MAP = {
  sm: 'max-w-md',
  md: 'max-w-xl',
  lg: 'max-w-3xl',
  xl: 'max-w-5xl',
};

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  size = 'md',
  children,
  footer,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#102236]/55 backdrop-blur-[1px] no-print"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${WIDTH_MAP[size]} bg-white border border-[#E2DAC6] rounded-md shadow-xl flex flex-col max-h-[90vh] animate-fade-in`}
      >
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[#E2DAC6] shrink-0">
          <div className="min-w-0">
            <h2 className="font-serif-heading text-lg font-semibold text-[#172E47] leading-snug truncate">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-[#5C6B7C] mt-0.5 truncate">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[#5C6B7C] hover:text-[#172E47] hover:bg-[#F8F6EF] rounded transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto flex-1">{children}</div>
        {footer && (
          <div className="px-5 py-3.5 border-t border-[#E2DAC6] bg-[#F8F6EF]/60 flex items-center justify-end gap-2.5 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  destructive = false,
}) => (
  <Modal
    open={open}
    onClose={onClose}
    title={title}
    size="sm"
    footer={
      <>
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 text-sm font-medium text-[#172E47] bg-white border border-[#DED8C9] rounded hover:bg-[#F8F6EF] transition-colors whitespace-nowrap shrink-0"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => {
            onConfirm();
            onClose();
          }}
          className={`px-4 py-2 text-sm font-medium text-white rounded transition-colors whitespace-nowrap shrink-0 ${
            destructive
              ? 'bg-[#991B1B] hover:bg-[#7F1D1D]'
              : 'bg-[#172E47] hover:bg-[#1E3A5A]'
          }`}
        >
          {confirmLabel}
        </button>
      </>
    }
  >
    <p className="text-sm text-[#3F4E5F] leading-relaxed">{description}</p>
  </Modal>
);

interface PasswordConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (password: string) => Promise<{ ok: boolean; error?: string }>;
  title: string;
  description: string;
  confirmLabel?: string;
}

export const PasswordConfirmDialog: React.FC<PasswordConfirmDialogProps> = ({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Delete',
}) => {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      setPassword('');
      setError('');
      setSubmitting(false);
    }
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!password) {
      setError('Enter Admin password to confirm.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const res = await onConfirm(password);
      if (!res.ok) {
        setError(res.error || 'Incorrect password.');
        return;
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={title} size="sm">
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <p className="text-sm text-[#3F4E5F] leading-relaxed">{description}</p>
        <div>
          <label className="block font-medium text-[#172E47] mb-1">
            Admin Password *
          </label>
          <input
            type="password"
            autoFocus
            required
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (error) setError('');
            }}
            placeholder="Enter Admin password"
            className="w-full px-3 py-2 border border-[#D8D1C0] rounded text-[#172E47] focus:outline-none focus:border-[#172E47]"
          />
          {error && <p className="text-[11px] text-[#DC2626] mt-1">{error}</p>}
        </div>
        <div className="flex justify-end gap-2 pt-2 border-t border-[#EFECE4]">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-4 py-2 text-xs font-medium text-[#172E47] bg-white border border-[#DED8C9] rounded hover:bg-[#F8F6EF] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-xs font-medium text-white bg-[#991B1B] hover:bg-[#7F1D1D] rounded disabled:opacity-50"
          >
            {submitting ? 'Verifying…' : confirmLabel}
          </button>
        </div>
      </form>
    </Modal>
  );
};
