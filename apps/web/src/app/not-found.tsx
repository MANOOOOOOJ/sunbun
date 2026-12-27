import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import { GlassCard } from '@/components/ui/GlassCard';

export default function NotFoundPage() {
  return (
    <div className="mx-auto max-w-lg px-4 py-20">
      <GlassCard className="p-10 text-center">
        <Badge tone="pink">404 Not Found</Badge>
        <h1 className="mt-4 text-3xl font-bold text-[var(--text-primary)]">
          This page slipped behind a cloud
        </h1>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          The Sunbun page you requested could not be found.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link
            href="/"
            className="sunbun-cta-gradient rounded-full px-6 py-2.5 text-sm font-semibold"
          >
            Go Home
          </Link>
          <Link href="/shop" className="sunbun-glass rounded-full px-6 py-2.5 text-sm font-semibold">
            Shop SPF
          </Link>
        </div>
      </GlassCard>
    </div>
  );
}
