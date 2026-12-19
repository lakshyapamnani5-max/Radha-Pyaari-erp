import React from 'react';
import { Inbox } from 'lucide-react';

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  actionLabel,
  onAction,
}) => (
  <div className="flex flex-col items-center justify-center text-center py-12 px-6 bg-white border border-[#E2DAC6] rounded-md">
    <div className="w-11 h-11 rounded-md bg-[#F8F6EF] border border-[#E2DAC6] flex items-center justify-center text-[#B99A55] mb-3">
      <Inbox className="w-5 h-5" />
    </div>
    <h3 className="font-serif-heading text-base font-semibold text-[#172E47]">{title}</h3>
    <p className="text-sm text-[#5C6B7C] mt-1 max-w-sm">{description}</p>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="mt-4 px-4 py-2 text-sm font-medium text-white bg-[#172E47] rounded hover:bg-[#1E3A5A] transition-colors whitespace-nowrap shrink-0"
      >
        {actionLabel}
      </button>
    )}
  </div>
);
