import { Sparkles } from 'lucide-react';
import Link from 'next/link';
import { ReactNode } from 'react';
import { GlassCard } from './GlassCard';

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
  icon?: ReactNode;
}

export function EmptyState({
  title,
  description,
  actionLabel,
  actionHref,
  onAction,
  icon,
}: EmptyStateProps) {
  return (
    <GlassCard className="mx-auto flex max-w-lg flex-col items-center px-6 py-12 text-center">
      <div className="sunbun-product-halo flex h-16 w-16 items-center justify-center rounded-full text-[#1E293B]">
        {icon ?? <Sparkles className="h-7 w-7" />}
      </div>
      <h3 className="mt-4 text-lg font-semibold text-[var(--text-primary)]">{title}</h3>
      <p className="mt-2 text-sm text-[var(--text-muted)]">{description}</p>
      {actionLabel && actionHref ? (
        <Link
          href={actionHref}
          className="sunbun-cta-gradient mt-6 inline-flex items-center rounded-full px-6 py-2.5 text-sm font-semibold"
        >
          {actionLabel}
        </Link>
      ) : null}
      {actionLabel && onAction && !actionHref ? (
        <button
          type="button"
          onClick={onAction}
          className="sunbun-cta-gradient mt-6 inline-flex cursor-pointer items-center rounded-full px-6 py-2.5 text-sm font-semibold"
        >
          {actionLabel}
        </button>
      ) : null}
    </GlassCard>
  );
}
