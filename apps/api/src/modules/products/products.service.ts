import { Injectable, NotFoundException } from '@nestjs/common';
import {
  CategoryDto,
  PaginatedResponse,
  ProductDetailDto,
  ProductQueryDto,
  ProductSummaryDto,
  ProductVariantDto,
  uuidSchema,
} from '@sunbun/shared';
import { PaRating, Prisma, Product, Variant } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../redis/redis.service';

type ProductWithRelations = Product & {
  category: { id: string; name: string; slug: string };
  variants: Variant[];
};

const PA_DISPLAY_MAP: Record<PaRating, string> = {
  PA_PLUS_2: 'PA++',
  PA_PLUS_3: 'PA+++',
  PA_PLUS_4: 'PA++++',
};

const CATALOG_CACHE_TTL_SECONDS = 60;

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  private toVariantDto(v: Variant): ProductVariantDto {
    return {
      id: v.id,
      sku: v.sku,
      label: v.label,
      sizeMl: v.sizeMl,
      priceCents: v.priceCents,
      compareAtPriceCents: v.compareAtPriceCents,
      stock: v.stock,
      inStock: v.stock > 0,
      isDefault: v.isDefault,
    };
  }

  private toSummaryDto(product: ProductWithRelations): ProductSummaryDto {
    const activeVariants = product.variants
      .filter((v) => v.deletedAt === null)
      .sort((a, b) => a.priceCents - b.priceCents);
    const minPriceCents = activeVariants[0]?.priceCents ?? 0;
    const inStock = activeVariants.some((v) => v.stock > 0);

    return {
      id: product.id,
      name: product.name,
      slug: product.slug,
      subtitle: product.subtitle,
      spf: product.spf,
      paRating: PA_DISPLAY_MAP[product.paRating] ?? product.paRating,
      skinTypes: product.skinTypes,
      formulation: product.formulation,
      isWaterResistant: product.isWaterResistant,
      waterResistanceMinutes: product.waterResistanceMinutes,
      badge: product.badge,
      isFeatured: product.isFeatured,
      isBestseller: product.isBestseller,
      averageRating: Number(product.averageRating),
      reviewCount: product.reviewCount,
      imageUrls: product.imageUrls,
      category: product.category,
      minPriceCents,
      inStock,
      variants: activeVariants.map((v) => this.toVariantDto(v)),
    };
  }

  private toDetailDto(product: ProductWithRelations): ProductDetailDto {
    return {
      ...this.toSummaryDto(product),
      description: product.description,
      keyIngredients: product.keyIngredients,
      fullIngredients: product.fullIngredients,
      howToUse: product.howToUse,
    };
  }

  async listCategories(): Promise<CategoryDto[]> {
    const cacheKey = 'catalog:categories:v1';
    const cached = await this.redis.get(cacheKey);
    if (cached) {
      return JSON.parse(cached) as CategoryDto[];
    }

    const categories = await this.prisma.category.findMany({
      where: { deletedAt: null },
      orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
      include: {
        _count: {
          select: {
            products: { where: { deletedAt: null } },
          },
        },
      },
    });

    const result: CategoryDto[] = categories.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      description: c.description,
      imageUrl: c.imageUrl,
      displayOrder: c.displayOrder,
      productCount: c._count.products,
    }));

    await this.redis.set(cacheKey, JSON.stringify(result), CATALOG_CACHE_TTL_SECONDS);
    return result;
  }

  async listProducts(query: ProductQueryDto): Promise<PaginatedResponse<ProductSummaryDto>> {
    const cacheKey = `catalog:products:v1:${JSON.stringify(query)}`;
    const cached = await this.redis.get(cacheKey);
    if (cached) {
      return JSON.parse(cached) as PaginatedResponse<ProductSummaryDto>;
    }

    const variantFilter: Prisma.VariantWhereInput = { deletedAt: null };
    if (query.minPriceCents !== undefined || query.maxPriceCents !== undefined) {
      variantFilter.priceCents = {
        ...(query.minPriceCents !== undefined ? { gte: query.minPriceCents } : {}),
        ...(query.maxPriceCents !== undefined ? { lte: query.maxPriceCents } : {}),
      };
    }
    if (query.inStock) {
      variantFilter.stock = { gt: 0 };
    }

    const where: Prisma.ProductWhereInput = {
      deletedAt: null,
      category: { deletedAt: null, ...(query.category ? { slug: query.category } : {}) },
      ...(query.spf !== undefined
        ? { spf: query.spf === 50 ? { gte: 50 } : query.spf }
        : {}),
      ...(query.skinType ? { skinTypes: { has: query.skinType } } : {}),
      ...(query.formulation ? { formulation: query.formulation } : {}),
      ...(query.waterResistant !== undefined ? { isWaterResistant: query.waterResistant } : {}),
      ...(query.featured !== undefined ? { isFeatured: query.featured } : {}),
      ...(query.bestseller !== undefined ? { isBestseller: query.bestseller } : {}),
      ...(query.minPriceCents !== undefined ||
      query.maxPriceCents !== undefined ||
      query.inStock
        ? { variants: { some: variantFilter } }
        : {}),
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q, mode: 'insensitive' } },
              { subtitle: { contains: query.q, mode: 'insensitive' } },
              { description: { contains: query.q, mode: 'insensitive' } },
              { fullIngredients: { contains: query.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const isPriceSort = query.sort === 'price_asc' || query.sort === 'price_desc';
    const skip = (query.page - 1) * query.limit;

    const orderBy: Prisma.ProductOrderByWithRelationInput[] = (() => {
      switch (query.sort) {
        case 'bestsellers':
          return [{ isBestseller: 'desc' }, { reviewCount: 'desc' }, { createdAt: 'desc' }];
        case 'rating_desc':
          return [{ averageRating: 'desc' }, { reviewCount: 'desc' }];
        case 'newest':
          return [{ createdAt: 'desc' }];
        case 'featured':
        default:
          return [{ isFeatured: 'desc' }, { isBestseller: 'desc' }, { createdAt: 'desc' }];
      }
    })();

    const [total, rawItems] = await Promise.all([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where,
        include: {
          category: { select: { id: true, name: true, slug: true } },
          variants: { where: { deletedAt: null }, orderBy: { priceCents: 'asc' } },
        },
        ...(isPriceSort ? {} : { orderBy, skip, take: query.limit }),
      }),
    ]);

    let summaries = rawItems.map((item) => this.toSummaryDto(item));

    if (isPriceSort) {
      summaries.sort((a, b) =>
        query.sort === 'price_asc'
          ? a.minPriceCents - b.minPriceCents
          : b.minPriceCents - a.minPriceCents,
      );
      summaries = summaries.slice(skip, skip + query.limit);
    }

    const totalPages = Math.max(1, Math.ceil(total / query.limit));
    const response: PaginatedResponse<ProductSummaryDto> = {
      items: summaries,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages,
        hasNextPage: query.page < totalPages,
        hasPreviousPage: query.page > 1,
      },
    };

    await this.redis.set(cacheKey, JSON.stringify(response), CATALOG_CACHE_TTL_SECONDS);
    return response;
  }

  async getProductBySlugOrId(slugOrId: string): Promise<ProductDetailDto> {
    const isUuid = uuidSchema.safeParse(slugOrId).success;
    const product = await this.prisma.product.findFirst({
      where: {
        ...(isUuid ? { id: slugOrId } : { slug: slugOrId }),
        deletedAt: null,
        category: { deletedAt: null },
      },
      include: {
        category: { select: { id: true, name: true, slug: true } },
        variants: { where: { deletedAt: null }, orderBy: { sizeMl: 'asc' } },
      },
    });

    if (!product) {
      throw new NotFoundException('Sunbun product not found');
    }

    return this.toDetailDto(product);
  }

  async invalidateCatalogCache(): Promise<void> {
    await this.redis.deleteByPrefix('catalog:');
  }
}
