import {
  BadRequestException,
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ApiSuccessResponse,
  CheckoutSessionDto,
  CreateCheckoutSessionDto,
  createCheckoutSessionSchema,
} from '@sunbun/shared';
import { Request } from 'express';
import { AuthenticatedPrincipal, CurrentUser, Public, RateLimit } from '../../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { extractClientIp, extractUserAgent } from '../../common/utils/request-ip.util';
import { PaymentsService } from './payments.service';

@ApiTags('Payments')
@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post('checkout-session')
  @ApiBearerAuth()
  @RateLimit({ keyPrefix: 'payments:checkout', limit: 15, windowSeconds: 300 })
  @ApiOperation({ summary: 'Create a Stripe Hosted Checkout Session for a pending order (PCI-DSS SAQ-A)' })
  async createCheckoutSession(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body(new ZodValidationPipe(createCheckoutSessionSchema)) dto: CreateCheckoutSessionDto,
    @Req() req: Request,
  ): Promise<ApiSuccessResponse<CheckoutSessionDto>> {
    const data = await this.paymentsService.createCheckoutSessionForOrder({
      orderId: dto.orderId,
      userId: user.id,
      ipAddress: extractClientIp(req),
      userAgent: extractUserAgent(req),
    });
    return { success: true, data };
  }

  @Public()
  @Post('webhook')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Signature-verified, idempotent Stripe webhook endpoint' })
  async handleWebhook(
    @Req() req: Request & { rawBody?: Buffer },
    @Headers('stripe-signature') signature: string | undefined,
  ): Promise<{ received: true; duplicate?: boolean }> {
    try {
      return await this.paymentsService.handleStripeWebhook(req.rawBody, signature);
    } catch (error) {
      throw new BadRequestException({
        code: 'WEBHOOK_VERIFICATION_FAILED',
        message: error instanceof Error ? error.message : 'Invalid webhook payload or signature',
      });
    }
  }
}
