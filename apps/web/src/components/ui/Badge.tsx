import { ReactNode } from 'react';

interface BadgeProps {
  children: ReactNode;
  tone?: 'pink' | 'blue' | 'blend' | 'neutral';
  className?: string;
}

export function Badge({ children, tone = 'blend', className = '' }: BadgeProps) {
  const toneStyles =
    tone === 'pink'
      ? 'bg-[#FFD1DC]/80 text-[#1E293B] border-[#FFB6C8]/60'
      : tone === 'blue'
        ? 'bg-[#BAE6FD]/80 text-[#1E293B] border-[#93D5FF]/70'
        : tone === 'neutral'
          ? 'bg-white/80 text-[#334155] border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700'
          : 'bg-gradient-to-r from-[#FFD1DC]/90 to-[#BAE6FD]/90 text-[#1E293B] border-white/60';

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-3 py-0.5 text-xs font-semibold ${toneStyles} ${className}`}
    >
      {children}
    </span>
  );
}
