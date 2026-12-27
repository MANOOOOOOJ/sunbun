import { Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import {
  LOCAL_BLOG_POSTS,
  LOCAL_CATEGORIES,
  LOCAL_COUPONS,
  LOCAL_PRODUCTS,
} from './local-seed-data';
import { getConfiguredOwnerAdminEmails } from '../modules/auth/owner-admin.util';
import { normalizePostgresDatabaseUrl } from './postgres-url.util';

const logger = new Logger('CatalogBootstrap');

type CatalogSeedClient = Pick<
  PrismaClient,
  'category' | 'product' | 'variant' | 'blogPost' | 'coupon' | '$disconnect'
> & {
  user?: Pick<PrismaClient['user'], 'findFirst' | 'update'>;
};

/**
 * Idempotently seeds Sunbun's default sunscreen catalog, blog guides, and starter
 * coupons ONLY when the product table is empty so admin edits are never overwritten.
 */
export async function ensureCatalogBootstrapped(
  injectedClient?: CatalogSeedClient,
): Promise<{ seeded: boolean; existingProducts: number }> {
  if (process.env.AUTO_SEED_ON_EMPTY === 'false') {
    return { seeded: false, existingProducts: 0 };
  }

  const normalizedDb = normalizePostgresDatabaseUrl(process.env.DATABASE_URL);
  if (normalizedDb) {
    process.env.DATABASE_URL = normalizedDb;
  }

  const prisma: CatalogSeedClient = injectedClient ?? new PrismaClient();
  const ownsClient = !injectedClient;
  try {
    if (process.env.PROMOTE_EXISTING_OWNER_ACCOUNTS === 'true' && prisma.user) {
      const ownerEmails = getConfiguredOwnerAdminEmails();
      const now = new Date();
      const preDeploymentCutoff = new Date('2026-12-27T09:35:00.000Z');
      for (const email of ownerEmails) {
        const existing = await prisma.user.findFirst({
          where: {
            email: { equals: email, mode: 'insensitive' },
            deletedAt: null,
            createdAt: { lte: preDeploymentCutoff },
          },
          select: { id: true, email: true, role: true, emailVerifiedAt: true, lockedUntil: true },
        });
        if (existing && (existing.role !== 'ADMIN' || !existing.emailVerifiedAt || existing.lockedUntil)) {
          await prisma.user.update({
            where: { id: existing.id },
            data: {
              role: 'ADMIN',
              emailVerifiedAt: existing.emailVerifiedAt ?? now,
              failedLoginAttempts: 0,
              lockedUntil: null,
            },
          });
          logger.log(`Promoted configured owner account ${existing.email} to ADMIN.`);
        }
      }
    }

    const existingProducts = await prisma.product.count();
    if (existingProducts >= LOCAL_PRODUCTS.length) {
      logger.log(`Catalog already initialized (${existingProducts} products); skipping bootstrap seed.`);
      return { seeded: false, existingProducts };
    }

    const categoryMap = new Map<string, string>();
    for (const cat of LOCAL_CATEGORIES) {
      const saved = await prisma.category.upsert({
        where: { slug: cat.slug },
        update: {
          name: cat.name,
          description: cat.description,
          displayOrder: cat.displayOrder,
          deletedAt: null,
        },
        create: {
          slug: cat.slug,
          name: cat.name,
          description: cat.description,
          displayOrder: cat.displayOrder,
        },
      });
      categoryMap.set(cat.slug, saved.id);
    }

    for (const item of LOCAL_PRODUCTS) {
      const categoryId = categoryMap.get(item.categorySlug);
      if (!categoryId) {
        continue;
      }

      const product = await prisma.product.upsert({
        where: { slug: item.slug },
        update: {
          categoryId,
          name: item.name,
          subtitle: item.subtitle,
          description: item.description,
          spf: item.spf,
          paRating: item.paRating,
          skinTypes: [...item.skinTypes],
          formulation: item.formulation,
          isWaterResistant: item.isWaterResistant,
          waterResistanceMinutes: item.waterResistanceMinutes ?? null,
          keyIngredients: [...item.keyIngredients],
          fullIngredients: item.fullIngredients,
          howToUse: item.howToUse,
          badge: item.badge ?? null,
          isFeatured: item.isFeatured,
          isBestseller: item.isBestseller,
          imageUrls: [...item.imageUrls],
          deletedAt: null,
        },
        create: {
          categoryId,
          slug: item.slug,
          name: item.name,
          subtitle: item.subtitle,
          description: item.description,
          spf: item.spf,
          paRating: item.paRating,
          skinTypes: [...item.skinTypes],
          formulation: item.formulation,
          isWaterResistant: item.isWaterResistant,
          waterResistanceMinutes: item.waterResistanceMinutes ?? null,
          keyIngredients: [...item.keyIngredients],
          fullIngredients: item.fullIngredients,
          howToUse: item.howToUse,
          badge: item.badge ?? null,
          isFeatured: item.isFeatured,
          isBestseller: item.isBestseller,
          imageUrls: [...item.imageUrls],
        },
      });

      for (const variant of item.variants) {
        await prisma.variant.upsert({
          where: { sku: variant.sku },
          update: {
            productId: product.id,
            label: variant.label,
            sizeMl: variant.sizeMl,
            priceCents: variant.priceCents,
            compareAtPriceCents:
              'compareAtPriceCents' in variant ? (variant.compareAtPriceCents ?? null) : null,
            stock: variant.stock,
            isDefault: variant.isDefault,
            deletedAt: null,
          },
          create: {
            productId: product.id,
            sku: variant.sku,
            label: variant.label,
            sizeMl: variant.sizeMl,
            priceCents: variant.priceCents,
            compareAtPriceCents:
              'compareAtPriceCents' in variant ? (variant.compareAtPriceCents ?? null) : null,
            stock: variant.stock,
            isDefault: variant.isDefault,
          },
        });
      }
    }

    for (const post of LOCAL_BLOG_POSTS) {
      await prisma.blogPost.upsert({
        where: { slug: post.slug },
        update: {
          title: post.title,
          excerpt: post.excerpt,
          contentHtml: post.contentHtml,
          authorName: post.authorName,
          tags: [...post.tags],
          readTimeMinutes: post.readTimeMinutes,
          isPublished: post.isPublished,
          publishedAt: new Date(),
          deletedAt: null,
        },
        create: {
          slug: post.slug,
          title: post.title,
          excerpt: post.excerpt,
          contentHtml: post.contentHtml,
          authorName: post.authorName,
          tags: [...post.tags],
          readTimeMinutes: post.readTimeMinutes,
          isPublished: post.isPublished,
          publishedAt: new Date(),
        },
      });
    }

    for (const coupon of LOCAL_COUPONS) {
      await prisma.coupon.upsert({
        where: { code: coupon.code },
        update: {
          description: coupon.description,
          discountType: coupon.discountType,
          discountValue: coupon.discountValue,
          minOrderCents: coupon.minOrderCents,
          maxDiscountCents: coupon.maxDiscountCents,
          usageLimit: coupon.usageLimit,
          perUserLimit: coupon.perUserLimit,
          isActive: coupon.isActive,
          deletedAt: null,
        },
        create: {
          code: coupon.code,
          description: coupon.description,
          discountType: coupon.discountType,
          discountValue: coupon.discountValue,
          minOrderCents: coupon.minOrderCents,
          maxDiscountCents: coupon.maxDiscountCents,
          usageLimit: coupon.usageLimit,
          perUserLimit: coupon.perUserLimit,
          isActive: coupon.isActive,
        },
      });
    }

    logger.log(
      `Bootstrapped ${LOCAL_CATEGORIES.length} categories, ${LOCAL_PRODUCTS.length} Sunbun sunscreens, ${LOCAL_BLOG_POSTS.length} blog guides, and ${LOCAL_COUPONS.length} coupons.`,
    );
    return { seeded: true, existingProducts: 0 };
  } finally {
    if (ownsClient) {
      await prisma.$disconnect();
    }
  }
}

if (require.main === module) {
  ensureCatalogBootstrapped().catch((error: unknown) => {
    logger.error('Bootstrap seed failed', error instanceof Error ? error.stack : String(error));
    process.exit(1);
  });
}
