'use client';

import { BlogPostDto } from '@sunbun/shared';
import { useQuery } from '@tanstack/react-query';
import DOMPurify from 'dompurify';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { apiRequest } from '@/lib/api-client';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { GlassCard } from '@/components/ui/GlassCard';

export default function BlogArticlePage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;

  const { data: post, isLoading } = useQuery<BlogPostDto>({
    queryKey: ['blog-post', slug],
    queryFn: () => apiRequest<BlogPostDto>(`/blog/${encodeURIComponent(slug)}`),
    enabled: Boolean(slug),
  });

  if (isLoading) {
    return <div className="mx-auto max-w-3xl px-4 py-16 text-sm">Loading article...</div>;
  }

  if (!post) {
    return (
      <div className="px-4 py-16">
        <EmptyState
          title="Article not found"
          description="Return to the Sun Safety journal to read our latest UV guides."
          actionLabel="Back to Journal"
          actionHref="/sun-safety"
        />
      </div>
    );
  }

  const safeHtml =
    typeof window !== 'undefined' ? DOMPurify.sanitize(post.contentHtml) : '';

  return (
    <article className="mx-auto max-w-3xl px-4 py-14 sm:px-6 lg:px-8">
      <Link href="/sun-safety" className="text-xs font-semibold text-[#2B82C9] hover:underline">
        &larr; Back to Sun Safety Blog
      </Link>

      <GlassCard className="mt-6 p-8">
        <div className="flex flex-wrap gap-2">
          {post.tags.map((tag) => (
            <Badge key={tag} tone="blue">
              {tag}
            </Badge>
          ))}
        </div>

        <h1 className="mt-4 text-3xl font-bold text-[var(--text-primary)]">{post.title}</h1>
        <p className="mt-2 text-xs text-[var(--text-muted)]">
          By {post.authorName} · {post.readTimeMinutes} min read
        </p>

        <div
          className="prose prose-slate mt-6 max-w-none space-y-4 text-sm leading-relaxed text-[var(--text-primary)]"
          dangerouslySetInnerHTML={{ __html: safeHtml }}
        />
      </GlassCard>
    </article>
  );
}
