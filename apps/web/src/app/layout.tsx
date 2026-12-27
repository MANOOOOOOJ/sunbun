import type { Metadata, Viewport } from 'next';
import { Poppins } from 'next/font/google';
import type { ReactNode } from 'react';
import { SUNBUN_BRAND } from '@sunbun/shared';
import { AdminPortalGuard } from '@/components/layout/AdminPortalGuard';
import { CartDrawer } from '@/components/layout/CartDrawer';
import { CookieConsentBanner } from '@/components/layout/CookieConsentBanner';
import { Footer } from '@/components/layout/Footer';
import { Navbar } from '@/components/layout/Navbar';
import { ScrollProgressBar } from '@/components/ui/ScrollProgressBar';
import { CartAnimationProvider } from '@/components/motion';
import { AuthProvider } from '@/providers/auth-provider';
import { CartDrawerProvider } from '@/providers/cart-drawer-provider';
import { QueryProvider } from '@/providers/query-provider';
import { ThemeProvider } from '@/providers/theme-provider';
import { ToastProvider } from '@/providers/toast-provider';
import { publicEnv } from '@/lib/env';
import './globals.css';

const poppins = Poppins({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-poppins',
  display: 'swap',
});

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.NEXT_PUBLIC_APP_URL),
  title: {
    default: `${SUNBUN_BRAND.name} — ${SUNBUN_BRAND.tagline}`,
    template: `%s | ${SUNBUN_BRAND.name}`,
  },
  description:
    'Airy, weightless daily sun care crafted in soft light pink and sky blue serenity to protect your glow.',
  openGraph: {
    type: 'website',
    siteName: SUNBUN_BRAND.name,
    title: `${SUNBUN_BRAND.name} — ${SUNBUN_BRAND.tagline}`,
    description:
      'Broad-spectrum SPF 15–50+ mineral, hybrid, and invisible gel sunscreens crafted by Nisha.',
  },
  twitter: {
    card: 'summary_large_image',
    title: `${SUNBUN_BRAND.name} — ${SUNBUN_BRAND.tagline}`,
    description:
      'Broad-spectrum SPF 15–50+ sunscreens in airy light pink & sky blue care.',
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={poppins.variable}
      suppressHydrationWarning
    >
      <body
        suppressHydrationWarning
        className="min-h-screen antialiased selection:bg-[#FFD1DC] selection:text-[#1E293B]"
      >
        <ThemeProvider>
          <QueryProvider>
            <ToastProvider>
              <AuthProvider>
                <CartDrawerProvider>
                  <CartAnimationProvider>
                    <div className="sunbun-sky-gradient flex min-h-screen flex-col">
                      <ScrollProgressBar />
                      <Navbar />
                      <main className="flex-1 pb-20 md:pb-0">
                        <AdminPortalGuard>{children}</AdminPortalGuard>
                      </main>
                      <Footer />
                    </div>
                    <CartDrawer />
                    <CookieConsentBanner />
                  </CartAnimationProvider>
                </CartDrawerProvider>
              </AuthProvider>
            </ToastProvider>
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
