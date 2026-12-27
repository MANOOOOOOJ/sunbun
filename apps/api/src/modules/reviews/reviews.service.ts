import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateReviewDto, PaginatedResponse, PaginationQueryDto, ReviewDto } from '@sunbun/shared';
import { OrderStatus } from '@prisma/client';
import { AuthenticatedPrincipal } from '../../common/decorators/auth.decorators';
import { sanitizePlainText } from '../../common/security/sanitize.util';
import { TurnstileService } from '../../common/security/turnstile.service';
import { PrismaService } from '../../prisma/prisma.service';
import { ProductsService } from '../products/products.service';

const VERIFIED_ORDER_STATUSES: OrderStatus[] = [
  OrderStatus.PAID,
  OrderStatus.PROCESSING,
  OrderStatus.SHIPPED,
  OrderStatus.DELIVERED,
];

function formatReviewerName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return 'Sunbun Customer';
  }
  if (parts.length === 1) {
    return parts[0] ?? 'Sunbun Customer';
  }
  const lastInitial = parts[parts.length - 1]?.[0]?.toUpperCase();
  return lastInitial ? `${parts[0]} ${lastInitial}.` : (parts[0] ?? 'Sunbun Customer');
}

@Injectable()
export class ReviewsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly turnstile: TurnstileService,
    private readonly productsService: ProductsService,
  ) {}

  async listProductReviews(
    productId: string,
    query: PaginationQueryDto,
  ): Promise<PaginatedResponse<ReviewDto>> {
    const product = await this.prisma.product.findFirst({
      where: { id: productId, deletedAt: null },
      select: { id: true },
    });
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    const where = {
      productId,
      isApproved: true,
      deletedAt: null,
    };

    const skip = (query.page - 1) * query.limit;
    const [total, reviews] = await Promise.all([
      this.prisma.review.count({ where }),
      this.prisma.review.findMany({
        where,
        include: {
          user: { select: { fullName: true } },
        },
        orderBy: [{ isVerifiedPurchase: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: query.limit,
      }),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / query.limit));
    return {
      items: reviews.map((r) => ({
        id: r.id,
        productId: r.productId,
        authorName: formatReviewerName(r.user.fullName),
        rating: r.rating,
        title: r.title,
        comment: r.commentSanitized,
        isVerifiedPurchase: r.isVerifiedPurchase,
        createdAt: r.createdAt.toISOString(),
      })),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages,
        hasNextPage: query.page < totalPages,
        hasPreviousPage: query.page > 1,
      },
    };
  }

  async createReview(
    productId: string,
    userId: string,
    dto: CreateReviewDto,
    ipAddress: string,
  ): Promise<ReviewDto> {
    await this.turnstile.verifyToken(dto.turnstileToken, ipAddress);

    const product = await this.prisma.product.findFirst({
      where: { id: productId, deletedAt: null },
      select: { id: true },
    });
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    const existing = await this.prisma.review.findUnique({
      where: { productId_userId: { productId, userId } },
      select: { id: true, deletedAt: true },
    });
    if (existing && existing.deletedAt === null) {
      throw new ConflictException({
        code: 'REVIEW_ALREADY_EXISTS',
        message: 'You have already reviewed this sunscreen.',
      });
    }

    const verifiedPurchase = await this.prisma.orderItem.findFirst({
      where: {
        productId,
        order: {
          userId,
          deletedAt: null,
          status: { in: VERIFIED_ORDER_STATUSES },
        },
      },
      select: { id: true },
    });

    const cleanTitle = sanitizePlainText(dto.title);
    const cleanComment = sanitizePlainText(dto.comment);

    const saved = await this.prisma.$transaction(async (tx) => {
      const review = existing
        ? await tx.review.update({
            where: { id: existing.id },
            data: {
              rating: dto.rating,
              title: cleanTitle,
              commentSanitized: cleanComment,
              isVerifiedPurchase: Boolean(verifiedPurchase),
              isApproved: true,
              deletedAt: null,
            },
            include: { user: { select: { fullName: true } } },
          })
        : await tx.review.create({
            data: {
              productId,
              userId,
              rating: dto.rating,
              title: cleanTitle,
              commentSanitized: cleanComment,
              isVerifiedPurchase: Boolean(verifiedPurchase),
              isApproved: true,
            },
            include: { user: { select: { fullName: true } } },
          });

      const stats = await tx.review.aggregate({
        where: { productId, isApproved: true, deletedAt: null },
        _avg: { rating: true },
        _count: { id: true },
      });

      await tx.product.update({
        where: { id: productId },
        data: {
          averageRating: Number((stats._avg.rating ?? 0).toFixed(2)),
          reviewCount: stats._count.id,
        },
      });

      return review;
    });

    await this.productsService.invalidateCatalogCache();

    return {
      id: saved.id,
      productId: saved.productId,
      authorName: formatReviewerName(saved.user.fullName),
      rating: saved.rating,
      title: saved.title,
      comment: saved.commentSanitized,
      isVerifiedPurchase: saved.isVerifiedPurchase,
      createdAt: saved.createdAt.toISOString(),
    };
  }

  async deleteReview(
    reviewId: string,
    principal: AuthenticatedPrincipal,
  ): Promise<{ deleted: true }> {
    const review = await this.prisma.review.findFirst({
      where: { id: reviewId, deletedAt: null },
      select: { id: true, productId: true, userId: true },
    });

    if (!review) {
      throw new NotFoundException('Review not found');
    }

    if (review.userId !== principal.id && principal.role !== 'ADMIN') {
      throw new ForbiddenException('You can only delete your own review');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.review.update({
        where: { id: review.id },
        data: { deletedAt: new Date() },
      });

      const stats = await tx.review.aggregate({
        where: { productId: review.productId, isApproved: true, deletedAt: null },
        _avg: { rating: true },
        _count: { id: true },
      });

      await tx.product.update({
        where: { id: review.productId },
        data: {
          averageRating: Number((stats._avg.rating ?? 0).toFixed(2)),
          reviewCount: stats._count.id,
        },
      });
    });

    await this.productsService.invalidateCatalogCache();
    return { deleted: true };
  }
}
