import type { Metadata } from 'next';
import { ApiSuccessResponse, ProductDetailDto, SUNBUN_BRAND } from '@sunbun/shared';
import { publicEnv } from '@/lib/env';
import { ProductDetailClient } from './ProductDetailClient';

function resolveServerApiBaseUrl(): string {
  const configured = publicEnv.NEXT_PUBLIC_API_BASE_URL.replace(/\/+$/, '');
  if (!configured.startsWith('/')) {
    return configured;
  }
  const explicitOrigin = process.env.API_INTERNAL_URL?.trim() || process.env.API_URL?.trim();
  if (explicitOrigin) {
    return `${explicitOrigin.replace(/\/+$/, '')}${configured}`;
  }
  const vercelHost =
    process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim() || process.env.VERCEL_URL?.trim();
  if (vercelHost) {
    const origin = vercelHost.startsWith('http') ? vercelHost : `https://${vercelHost}`;
    return `${origin.replace(/\/+$/, '')}${configured}`;
  }
  return `http://127.0.0.1:4100${configured}`;
}

async function fetchProductServer(slug: string): Promise<ProductDetailDto | null> {
  try {
    const res = await fetch(
      `${resolveServerApiBaseUrl()}/products/${encodeURIComponent(slug)}`,
      { next: { revalidate: 60 } },
    );
    if (!res.ok) return null;
    const json = (await res.json()) as ApiSuccessResponse<ProductDetailDto>;
    return json.data;
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = await fetchProductServer(slug);
  if (!product) {
    return { title: 'Sunscreen Formula' };
  }
  return {
    title: product.name,
    description: product.subtitle ?? product.description.slice(0, 155),
    openGraph: {
      title: `${product.name} | ${SUNBUN_BRAND.name}`,
      description: product.subtitle ?? product.description.slice(0, 155),
      images: product.imageUrls.length ? product.imageUrls : undefined,
    },
  };
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const product = await fetchProductServer(slug);

  const jsonLd = product
    ? {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: product.name,
        description: product.description,
        image: product.imageUrls.map((url) =>
          url.startsWith('http') ? url : `${publicEnv.NEXT_PUBLIC_APP_URL}${url}`,
        ),
        brand: {
          '@type': 'Brand',
          name: SUNBUN_BRAND.name,
        },
        offers: {
          '@type': 'Offer',
          priceCurrency: publicEnv.NEXT_PUBLIC_CURRENCY.toUpperCase(),
          price: (product.minPriceCents / 100).toFixed(2),
          availability: product.inStock
            ? 'https://schema.org/InStock'
            : 'https://schema.org/OutOfStock',
        },
        ...(product.reviewCount > 0
          ? {
              aggregateRating: {
                '@type': 'AggregateRating',
                ratingValue: product.averageRating,
                reviewCount: product.reviewCount,
              },
            }
          : {}),
      }
    : null;

  return (
    <>
      {jsonLd ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c'),
          }}
        />
      ) : null}
      <ProductDetailClient slug={slug} initialProduct={product} />
    </>
  );
}
