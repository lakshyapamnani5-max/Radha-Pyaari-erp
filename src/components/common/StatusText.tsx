import React from 'react';

interface StatusTextProps {
  status: string;
}

export const StatusText: React.FC<StatusTextProps> = ({ status }) => {
  const s = status.toLowerCase();
  let color = 'text-[#5C6B7C]';
  if (['active', 'verified', 'completed', 'paid'].includes(s)) {
    color = 'text-[#166534]';
  } else if (['pending', 'closure requested', 'due'].includes(s)) {
    color = 'text-[#92400E]';
  } else if (['frozen', 'inactive', 'rejected', 'missed', 'reversed', 'closed'].includes(s)) {
    color = 'text-[#991B1B]';
  }

  return <span className={`text-xs font-medium ${color} whitespace-nowrap`}>{status}</span>;
};

interface MemberAvatarProps {
  name: string;
  color?: string;
  size?: 'sm' | 'md' | 'lg';
}

export const MemberAvatar: React.FC<MemberAvatarProps> = ({
  name,
  color = '#172E47',
  size = 'sm',
}) => {
  const initials = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  const sizeClass =
    size === 'lg'
      ? 'w-14 h-14 text-lg'
      : size === 'md'
      ? 'w-10 h-10 text-sm'
      : 'w-8 h-8 text-xs';

  return (
    <div
      className={`${sizeClass} rounded-md flex items-center justify-center font-medium text-[#F8F6EF] shrink-0 select-none`}
      style={{ backgroundColor: color }}
      aria-label={name}
    >
      {initials || 'RP'}
    </div>
  );
};
