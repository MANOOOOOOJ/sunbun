import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ApiSuccessResponse,
  CancelOrderDto,
  cancelOrderSchema,
  CreateOrderDto,
  createOrderSchema,
  OrderDto,
  PaginatedResponse,
  PaginationQueryDto,
  paginationQuerySchema,
  uuidSchema,
} from '@sunbun/shared';
import { Request } from 'express';
import { AuthenticatedPrincipal, CurrentUser, RateLimit } from '../../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { extractClientIp, extractUserAgent } from '../../common/utils/request-ip.util';
import { OrdersService } from './orders.service';

@ApiTags('Orders')
@ApiBearerAuth()
@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post()
  @RateLimit({ keyPrefix: 'orders:create', limit: 15, windowSeconds: 300 })
  @ApiOperation({
    summary: 'Create an order from authenticated cart with server-side pricing & atomic stock checks',
  })
  async createOrder(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body(new ZodValidationPipe(createOrderSchema)) dto: CreateOrderDto,
    @Req() req: Request,
  ): Promise<ApiSuccessResponse<OrderDto>> {
    const data = await this.ordersService.createOrder(
      user.id,
      dto,
      extractClientIp(req),
      extractUserAgent(req),
    );
    return { success: true, data };
  }

  @Get()
  @ApiOperation({ summary: 'List order history for authenticated customer' })
  async listOrders(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Query(new ZodValidationPipe(paginationQuerySchema)) query: PaginationQueryDto,
  ): Promise<ApiSuccessResponse<PaginatedResponse<OrderDto>>> {
    const data = await this.ordersService.listOrders(user.id, query);
    return { success: true, data };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get order details by ID (IDOR-protected)' })
  async getOrder(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('id', new ZodValidationPipe(uuidSchema)) orderId: string,
  ): Promise<ApiSuccessResponse<OrderDto>> {
    const data = await this.ordersService.getOrderById(user.id, orderId);
    return { success: true, data };
  }

  @Post(':id/cancel')
  @ApiOperation({ summary: 'Cancel a pending/paid order, restore stock, and refund via Stripe if paid' })
  async cancelOrder(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('id', new ZodValidationPipe(uuidSchema)) orderId: string,
    @Body(new ZodValidationPipe(cancelOrderSchema)) dto: CancelOrderDto,
    @Req() req: Request,
  ): Promise<ApiSuccessResponse<OrderDto>> {
    const data = await this.ordersService.cancelOrder(
      user.id,
      orderId,
      dto,
      extractClientIp(req),
      extractUserAgent(req),
    );
    return { success: true, data };
  }
}
