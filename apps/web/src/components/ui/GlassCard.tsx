import { HTMLAttributes, ReactNode } from 'react';

interface GlassCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  strong?: boolean;
}

export function GlassCard({ children, className = '', strong = false, ...rest }: GlassCardProps) {
  return (
    <div
      className={`${strong ? 'sunbun-glass-strong' : 'sunbun-glass'} rounded-3xl transition-shadow duration-300 ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}
