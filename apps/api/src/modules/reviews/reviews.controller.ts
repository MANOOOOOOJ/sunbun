import { Body, Controller, Delete, Get, Param, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ApiSuccessResponse,
  CreateReviewDto,
  createReviewSchema,
  PaginatedResponse,
  PaginationQueryDto,
  paginationQuerySchema,
  ReviewDto,
  uuidSchema,
} from '@sunbun/shared';
import { Request } from 'express';
import {
  AuthenticatedPrincipal,
  CurrentUser,
  Public,
  RateLimit,
} from '../../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { extractClientIp } from '../../common/utils/request-ip.util';
import { ReviewsService } from './reviews.service';

@ApiTags('Reviews')
@Controller()
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Public()
  @Get('products/:productId/reviews')
  @ApiOperation({ summary: 'List approved reviews for a Sunbun sunscreen' })
  async listReviews(
    @Param('productId', new ZodValidationPipe(uuidSchema)) productId: string,
    @Query(new ZodValidationPipe(paginationQuerySchema)) query: PaginationQueryDto,
  ): Promise<ApiSuccessResponse<PaginatedResponse<ReviewDto>>> {
    const data = await this.reviewsService.listProductReviews(productId, query);
    return { success: true, data };
  }

  @Post('products/:productId/reviews')
  @ApiBearerAuth()
  @RateLimit({ keyPrefix: 'reviews:create', limit: 10, windowSeconds: 3600 })
  @ApiOperation({ summary: 'Submit a DOMPurify-sanitized product review' })
  async createReview(
    @Param('productId', new ZodValidationPipe(uuidSchema)) productId: string,
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body(new ZodValidationPipe(createReviewSchema)) dto: CreateReviewDto,
    @Req() req: Request,
  ): Promise<ApiSuccessResponse<ReviewDto>> {
    const data = await this.reviewsService.createReview(
      productId,
      user.id,
      dto,
      extractClientIp(req),
    );
    return { success: true, data };
  }

  @Delete('reviews/:id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Soft-delete own review (or admin moderation)' })
  async deleteReview(
    @Param('id', new ZodValidationPipe(uuidSchema)) reviewId: string,
    @CurrentUser() user: AuthenticatedPrincipal,
  ): Promise<ApiSuccessResponse<{ deleted: true }>> {
    const data = await this.reviewsService.deleteReview(reviewId, user);
    return { success: true, data };
  }
}
