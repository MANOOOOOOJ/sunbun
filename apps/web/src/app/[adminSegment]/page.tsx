import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { publicEnv } from '@/lib/env';
import { AdminDashboardClient } from './AdminDashboardClient';

export const metadata: Metadata = {
  title: 'Operations Console',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function HiddenAdminPage({
  params,
}: {
  params: Promise<{ adminSegment: string }>;
}) {
  const { adminSegment } = await params;
  const expectedSegment = publicEnv.NEXT_PUBLIC_ADMIN_ROUTE_PREFIX.replace(/^\/+/, '');

  if (adminSegment !== expectedSegment) {
    notFound();
  }

  return <AdminDashboardClient />;
}
