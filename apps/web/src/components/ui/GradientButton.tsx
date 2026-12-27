'use client';

import { Loader2 } from 'lucide-react';
import { ButtonHTMLAttributes, ReactNode } from 'react';

interface GradientButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  isLoading?: boolean;
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
}

export function GradientButton({
  children,
  isLoading = false,
  variant = 'primary',
  size = 'md',
  className = '',
  disabled,
  ...rest
}: GradientButtonProps) {
  const sizeClasses =
    size === 'sm'
      ? 'px-4 py-2 text-xs'
      : size === 'lg'
        ? 'px-7 py-3.5 text-base'
        : 'px-5 py-2.5 text-sm';

  const variantClasses =
    variant === 'primary'
      ? 'sunbun-cta-gradient font-semibold shadow-sm'
      : variant === 'secondary'
        ? 'border border-[#93D5FF]/60 bg-white/80 text-[#1E293B] font-semibold hover:bg-[#E0F2FE]/80 dark:bg-slate-800/80 dark:text-slate-100'
        : 'bg-transparent text-[var(--text-primary)] font-medium hover:bg-[#FFD1DC]/30';

  return (
    <button
      disabled={disabled || isLoading}
      className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-full transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B9AE1] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0 ${sizeClasses} ${variantClasses} ${className}`}
      {...rest}
    >
      {isLoading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}
