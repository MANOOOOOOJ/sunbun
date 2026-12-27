import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AdminAnalyticsDto,
  AdminAuditLogDto,
  AdminAuditQueryDto,
  adminAuditQuerySchema,
  AdminBlogPostDto,
  AdminCouponDto,
  AdminCreateBlogPostDto,
  adminCreateBlogPostSchema,
  AdminCreateCouponDto,
  adminCreateCouponSchema,
  AdminCreateProductDto,
  adminCreateProductSchema,
  AdminCreateVariantDto,
  adminCreateVariantSchema,
  AdminReviewDto,
  AdminUpdateBlogPostDto,
  adminUpdateBlogPostSchema,
  AdminUpdateCouponDto,
  adminUpdateCouponSchema,
  AdminUpdateOrderStatusDto,
  adminUpdateOrderStatusSchema,
  AdminUpdateProductDto,
  adminUpdateProductSchema,
  AdminUpdateReviewDto,
  adminUpdateReviewSchema,
  AdminUpdateUserDto,
  adminUpdateUserSchema,
  AdminUpdateVariantInventoryDto,
  adminUpdateVariantInventorySchema,
  AdminUserSummaryDto,
  ApiSuccessResponse,
  OrderDto,
  PaginatedResponse,
  PaginationQueryDto,
  paginationQuerySchema,
  ProductDetailDto,
  uuidSchema,
} from '@sunbun/shared';
import { Request } from 'express';
import {
  AuthenticatedPrincipal,
  CurrentUser,
  RateLimit,
  RequireTwoFactor,
  Roles,
} from '../../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { extractClientIp, extractUserAgent } from '../../common/utils/request-ip.util';
import { RetentionCleanupReport, RetentionService } from '../security/retention.service';
import { AdminRequestMeta, AdminService } from './admin.service';

@ApiTags('Admin')
@ApiBearerAuth()
@Roles('ADMIN')
@RequireTwoFactor()
@RateLimit({ keyPrefix: 'admin', limit: 120, windowSeconds: 60 })
@Controller('admin')
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly retentionService: RetentionService,
  ) {}

  private buildMeta(actor: AuthenticatedPrincipal, req: Request): AdminRequestMeta {
    return {
      actor,
      ipAddress: extractClientIp(req),
      userAgent: extractUserAgent(req),
    };
  }

  @Get('analytics')
  @ApiOperation({ summary: 'Sales analytics, order breakdown, low-stock & top products' })
  async getAnalytics(): Promise<ApiSuccessResponse<AdminAnalyticsDto>> {
    const data = await this.adminService.getAnalytics();
    return { success: true, data };
  }

  @Get('products')
  @ApiOperation({ summary: 'List products with variants & stock for admin' })
  async listProducts(
    @Query(new ZodValidationPipe(paginationQuerySchema)) query: PaginationQueryDto,
  ): Promise<ApiSuccessResponse<PaginatedResponse<ProductDetailDto>>> {
    const data = await this.adminService.listProducts(query);
    return { success: true, data };
  }

  @Post('products')
  @ApiOperation({ summary: 'Create a new Sunbun sunscreen and initial variants' })
  async createProduct(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body(new ZodValidationPipe(adminCreateProductSchema)) dto: AdminCreateProductDto,
    @Req() req: Request,
  ): Promise<ApiSuccessResponse<ProductDetailDto>> {
    const data = await this.adminService.createProduct(dto, this.buildMeta(user, req));
    return { success: true, data };
  }

  @Patch('products/:id')
  @ApiOperation({ summary: 'Update a Sunbun product' })
  async updateProduct(
    @Param('id', new ZodValidationPipe(uuidSchema)) id: string,
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body(new ZodValidationPipe(adminUpdateProductSchema)) dto: AdminUpdateProductDto,
    @Req() req: Request,
  ): Promise<ApiSuccessResponse<ProductDetailDto>> {
    const data = await this.adminService.updateProduct(id, dto, this.buildMeta(user, req));
    return { success: true, data };
  }

  @Delete('products/:id')
  @ApiOperation({ summary: 'Soft-delete a product and its variants' })
  async deleteProduct(
    @Param('id', new ZodValidationPipe(uuidSchema)) id: string,
    @CurrentUser() user: AuthenticatedPrincipal,
    @Req() req: Request,
  ): Promise<ApiSuccessResponse<{ deleted: true }>> {
    const data = await this.adminService.deleteProduct(id, this.buildMeta(user, req));
    return { success: true, data };
  }

  @Post('products/:id/variants')
  @ApiOperation({ summary: 'Add a size variant to an existing product' })
  async createVariant(
    @Param('id', new ZodValidationPipe(uuidSchema)) id: string,
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body(new ZodValidationPipe(adminCreateVariantSchema)) dto: AdminCreateVariantDto,
    @Req() req: Request,
  ) {
    const data = await this.adminService.createVariant(id, dto, this.buildMeta(user, req));
    return { success: true, data };
  }

  @Patch('variants/:id/inventory')
  @ApiOperation({ summary: 'Update variant stock & price' })
  async updateInventory(
    @Param('id', new ZodValidationPipe(uuidSchema)) id: string,
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body(new ZodValidationPipe(adminUpdateVariantInventorySchema))
    dto: AdminUpdateVariantInventoryDto,
    @Req() req: Request,
  ) {
    const data = await this.adminService.updateVariantInventory(id, dto, this.buildMeta(user, req));
    return { success: true, data };
  }

  @Get('orders')
  @ApiOperation({ summary: 'List all customer orders' })
  async listOrders(
    @Query(new ZodValidationPipe(paginationQuerySchema)) query: PaginationQueryDto,
  ): Promise<ApiSuccessResponse<PaginatedResponse<OrderDto>>> {
    const data = await this.adminService.listOrders(query);
    return { success: true, data };
  }

  @Patch('orders/:id/status')
  @ApiOperation({ summary: 'Update order status (triggers Stripe refund if refunded)' })
  async updateOrderStatus(
    @Param('id', new ZodValidationPipe(uuidSchema)) id: string,
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body(new ZodValidationPipe(adminUpdateOrderStatusSchema)) dto: AdminUpdateOrderStatusDto,
    @Req() req: Request,
  ) {
    const data = await this.adminService.updateOrderStatus(id, dto, this.buildMeta(user, req));
    return { success: true, data };
  }

  @Get('users')
  @ApiOperation({ summary: 'List customer & admin accounts' })
  async listUsers(
    @Query(new ZodValidationPipe(paginationQuerySchema)) query: PaginationQueryDto,
  ): Promise<ApiSuccessResponse<PaginatedResponse<AdminUserSummaryDto>>> {
    const data = await this.adminService.listUsers(query);
    return { success: true, data };
  }

  @Patch('users/:id')
  @ApiOperation({ summary: 'Update user role or account lock state' })
  async updateUser(
    @Param('id', new ZodValidationPipe(uuidSchema)) id: string,
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body(new ZodValidationPipe(adminUpdateUserSchema)) dto: AdminUpdateUserDto,
    @Req() req: Request,
  ): Promise<ApiSuccessResponse<AdminUserSummaryDto>> {
    const data = await this.adminService.updateUser(id, dto, this.buildMeta(user, req));
    return { success: true, data };
  }

  @Get('coupons')
  @ApiOperation({ summary: 'List coupons' })
  async listCoupons(): Promise<ApiSuccessResponse<AdminCouponDto[]>> {
    const data = await this.adminService.listCoupons();
    return { success: true, data };
  }

  @Post('coupons')
  @ApiOperation({ summary: 'Create a coupon with global & per-user abuse limits' })
  async createCoupon(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body(new ZodValidationPipe(adminCreateCouponSchema)) dto: AdminCreateCouponDto,
    @Req() req: Request,
  ): Promise<ApiSuccessResponse<AdminCouponDto>> {
    const data = await this.adminService.createCoupon(dto, this.buildMeta(user, req));
    return { success: true, data };
  }

  @Patch('coupons/:id')
  @ApiOperation({ summary: 'Update coupon limits or active status' })
  async updateCoupon(
    @Param('id', new ZodValidationPipe(uuidSchema)) id: string,
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body(new ZodValidationPipe(adminUpdateCouponSchema)) dto: AdminUpdateCouponDto,
    @Req() req: Request,
  ): Promise<ApiSuccessResponse<AdminCouponDto>> {
    const data = await this.adminService.updateCoupon(id, dto, this.buildMeta(user, req));
    return { success: true, data };
  }

  @Delete('coupons/:id')
  @ApiOperation({ summary: 'Soft-delete a coupon' })
  async deleteCoupon(
    @Param('id', new ZodValidationPipe(uuidSchema)) id: string,
    @CurrentUser() user: AuthenticatedPrincipal,
    @Req() req: Request,
  ): Promise<ApiSuccessResponse<{ deleted: true }>> {
    const data = await this.adminService.deleteCoupon(id, this.buildMeta(user, req));
    return { success: true, data };
  }

  @Get('reviews')
  @ApiOperation({ summary: 'List reviews for moderation' })
  async listReviews(
    @Query(new ZodValidationPipe(paginationQuerySchema)) query: PaginationQueryDto,
  ): Promise<ApiSuccessResponse<PaginatedResponse<AdminReviewDto>>> {
    const data = await this.adminService.listReviews(query);
    return { success: true, data };
  }

  @Patch('reviews/:id')
  @ApiOperation({ summary: 'Approve or hide a customer review' })
  async updateReview(
    @Param('id', new ZodValidationPipe(uuidSchema)) id: string,
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body(new ZodValidationPipe(adminUpdateReviewSchema)) dto: AdminUpdateReviewDto,
    @Req() req: Request,
  ) {
    const data = await this.adminService.updateReviewApproval(id, dto, this.buildMeta(user, req));
    return { success: true, data };
  }

  @Get('blog')
  @ApiOperation({ summary: 'List all blog posts (draft & published)' })
  async listBlogPosts(
    @Query(new ZodValidationPipe(paginationQuerySchema)) query: PaginationQueryDto,
  ): Promise<ApiSuccessResponse<PaginatedResponse<AdminBlogPostDto>>> {
    const data = await this.adminService.listBlogPosts(query);
    return { success: true, data };
  }

  @Post('blog')
  @ApiOperation({ summary: 'Create a Sun Safety blog article (DOMPurify-sanitized)' })
  async createBlogPost(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body(new ZodValidationPipe(adminCreateBlogPostSchema)) dto: AdminCreateBlogPostDto,
    @Req() req: Request,
  ): Promise<ApiSuccessResponse<AdminBlogPostDto>> {
    const data = await this.adminService.createBlogPost(dto, this.buildMeta(user, req));
    return { success: true, data };
  }

  @Patch('blog/:id')
  @ApiOperation({ summary: 'Update a blog article' })
  async updateBlogPost(
    @Param('id', new ZodValidationPipe(uuidSchema)) id: string,
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body(new ZodValidationPipe(adminUpdateBlogPostSchema)) dto: AdminUpdateBlogPostDto,
    @Req() req: Request,
  ): Promise<ApiSuccessResponse<AdminBlogPostDto>> {
    const data = await this.adminService.updateBlogPost(id, dto, this.buildMeta(user, req));
    return { success: true, data };
  }

  @Delete('blog/:id')
  @ApiOperation({ summary: 'Soft-delete a blog article' })
  async deleteBlogPost(
    @Param('id', new ZodValidationPipe(uuidSchema)) id: string,
    @CurrentUser() user: AuthenticatedPrincipal,
    @Req() req: Request,
  ): Promise<ApiSuccessResponse<{ deleted: true }>> {
    const data = await this.adminService.deleteBlogPost(id, this.buildMeta(user, req));
    return { success: true, data };
  }

  @Get('audit-logs')
  @ApiOperation({ summary: 'Query immutable admin and security audit logs' })
  async listAuditLogs(
    @Query(new ZodValidationPipe(adminAuditQuerySchema)) query: AdminAuditQueryDto,
  ): Promise<ApiSuccessResponse<PaginatedResponse<AdminAuditLogDto>>> {
    const data = await this.adminService.listAuditLogs(query);
    return { success: true, data };
  }

  @Post('maintenance/retention-cleanup')
  @ApiOperation({ summary: 'Run GDPR/DPDP retention purge for expired sessions & guest carts' })
  async runRetentionCleanup(
    @CurrentUser() user: AuthenticatedPrincipal,
  ): Promise<ApiSuccessResponse<RetentionCleanupReport>> {
    const data = await this.retentionService.runRetentionCleanup({
      id: user.id,
      email: user.email,
    });
    return { success: true, data };
  }
}
