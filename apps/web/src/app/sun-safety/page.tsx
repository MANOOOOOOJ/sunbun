'use client';

import { BlogPostDto, PaginatedResponse } from '@sunbun/shared';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, Clock, Droplets, RefreshCw, ShieldAlert, SunMedium } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { apiRequest } from '@/lib/api-client';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { GlassCard } from '@/components/ui/GlassCard';
import { SkeletonCard } from '@/components/ui/SkeletonCard';

const CORE_SUN_EDUCATION = [
  {
    icon: SunMedium,
    tag: 'UV Spectrum',
    title: 'UVA vs. UVB & PA++++ Ratings',
    points: [
      'UVB (290-320 nm) burns skin surface: SPF 15 filters ~93%, SPF 30 ~97%, SPF 50 ~98%.',
      'UVA (320-400 nm) penetrates clouds and window glass, driving collagen loss and hyperpigmentation.',
      'Look for PA+++ or PA++++ alongside SPF 30-50+ for balanced broad-spectrum daily defense.',
    ],
  },
  {
    icon: Droplets,
    tag: 'Dosage',
    title: 'The Two-Finger Rule (2 mg/cm2)',
    points: [
      'Dispense two full index-and-middle-finger strips (~1/4 tsp) for face, ears, and neck.',
      'For body exposure, use ~30 ml (1 shot glass) evenly across uncovered arms, legs, and shoulders.',
      'Apply 15-20 minutes before going outdoors so UV filters settle into a uniform film.',
    ],
  },
  {
    icon: RefreshCw,
    tag: 'Reapplication',
    title: 'Every 2 Hours or After Water',
    points: [
      'Reapply every 2 hours during daylight hours—even under overcast skies or indoor window light.',
      'Water-resistant sunscreens hold protection for 40 or 80 minutes; always reapply after towel drying.',
      'Use a sheer stick like Breeze Matte SPF 50 to touch up smoothly over makeup.',
    ],
  },
  {
    icon: ShieldAlert,
    tag: 'Safety & Storage',
    title: 'Shelf Life, Babies & Reef Care',
    points: [
      'Store bottles below 30 C away from hot cars; replace within 12M PAO or if texture separates.',
      'Infants under 6 months: prioritize UPF clothing, hats, and shade; consult a pediatrician first.',
      'All Sunbun formulas are Oxybenzone-free, Octinoxate-free, Octocrylene-free, and cruelty-free.',
    ],
  },
];

export default function SunSafetyBlogPage() {
  const [search, setSearch] = useState('');

  const { data, isLoading } = useQuery<PaginatedResponse<BlogPostDto>>({
    queryKey: ['blog', search],
    queryFn: () => {
      const qs = search.trim() ? `?q=${encodeURIComponent(search.trim())}` : '';
      return apiRequest<PaginatedResponse<BlogPostDto>>(`/blog${qs}`);
    },
  });

  const posts = data?.items ?? [];

  return (
    <div className="mx-auto max-w-6xl space-y-12 px-4 py-14 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
        <div>
          <Badge tone="blue">Sun Safety Science &amp; Journal</Badge>
          <h1 className="mt-3 text-3xl font-bold text-[var(--text-primary)] sm:text-4xl">
            Sun Safety &amp; UV Education
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[var(--text-muted)]">
            Evidence-backed dermatologist guidance on UVA/UVB filtration, the Two-Finger Rule,
            reapplication, filter chemistry, and safe sun habits.
          </p>
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search sun safety articles..."
          aria-label="Search blog posts"
          className="w-full max-w-xs rounded-full border border-[var(--border-pastel)] bg-white/85 px-4 py-2 text-sm text-[#1E293B]"
        />
      </div>

      {/* Essential UV & Sunscreen Reference */}
      <section aria-label="Essential sunscreen guidance">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {CORE_SUN_EDUCATION.map((card) => {
            const Icon = card.icon;
            return (
              <GlassCard key={card.title} className="p-6">
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="pink">{card.tag}</Badge>
                  <Icon className="h-5 w-5 text-[#2B82C9]" aria-hidden="true" />
                </div>
                <h2 className="mt-3 text-lg font-bold text-[var(--text-primary)]">{card.title}</h2>
                <ul className="mt-3 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-[var(--text-muted)]">
                  {card.points.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              </GlassCard>
            );
          })}
        </div>
      </section>

      {/* Dynamic Editorial Articles */}
      <section aria-label="Sun Safety Editorial Articles">
        <h2 className="mb-5 text-xl font-bold text-[var(--text-primary)]">
          Featured Sun Care Guides
        </h2>
        {isLoading ? (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : posts.length === 0 ? (
          <EmptyState
            title="Full Editorial Library Syncs With Database"
            description="Run PostgreSQL and `npm.cmd run prisma:seed` to load Sunbun's published long-form guides alongside the UV Reference cards above."
            actionLabel="Explore Sunscreens"
            actionHref="/shop"
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {posts.map((post) => (
              <Link key={post.id} href={`/sun-safety/${post.slug}`}>
                <GlassCard className="flex h-full flex-col justify-between p-6 transition hover:-translate-y-1">
                  <div>
                    <div className="flex flex-wrap gap-2">
                      {post.tags.map((tag) => (
                        <Badge key={tag} tone="pink">
                          {tag}
                        </Badge>
                      ))}
                    </div>
                    <h3 className="mt-4 text-xl font-bold text-[var(--text-primary)]">
                      {post.title}
                    </h3>
                    <p className="mt-2 text-sm text-[var(--text-muted)]">{post.excerpt}</p>
                  </div>
                  <div className="mt-5 flex items-center justify-between border-t border-[var(--border-pastel)] pt-3 text-xs text-[var(--text-muted)]">
                    <span className="inline-flex items-center gap-1">
                      <BookOpen className="h-3.5 w-3.5" /> By {post.authorName}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" /> {post.readTimeMinutes} min read
                    </span>
                  </div>
                </GlassCard>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
